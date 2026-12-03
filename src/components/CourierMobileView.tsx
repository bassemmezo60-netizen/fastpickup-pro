import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Camera,
  Clock,
  LocateFixed,
  LogOut,
  MapPin,
  Navigation,
  Plus,
  ScanBarcode,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useLiveGps } from '../hooks/useLiveGps.ts';
import { apiRequest, buildGoogleMapsDirectionsUrl, formatCurrencyEGP, formatTimeArabic, getMissionTypeLabel } from '../lib/api.ts';
import { supabase } from '../lib/supabaseClient.ts';
import type {
  AuthUser,
  DeliveryShipment,
  DeliveryStatus,
  Driver,
  Mission,
  MissionStatus,
  ScannedWaybill,
  SystemSettings,
} from '../types.ts';
import {
  CameraCaptureModal,
  type AutoWaybillScanOutcome,
  type CameraCaptureResult,
} from './CameraCaptureModal.tsx';
import { CourierRouteMap } from './CourierRouteMap.tsx';
import { PWAInstallButton } from './PWAControls.tsx';
import { SignaturePad } from './SignaturePad.tsx';

export interface CourierProfileInfo {
  id: string;
  username: string;
  fullName: string;
  role?: string;
  phone?: string;
  zone?: string;
  driverName?: string;
  driverPhone?: string;
  vehiclePlate?: string;
  vehicleType?: string;
  lat?: number;
  lng?: number;
}

interface CourierMobileViewProps {
  token: string;
  user: AuthUser;
  drivers?: Driver[];
  missions: Mission[];
  deliveries?: DeliveryShipment[];
  settings?: SystemSettings;
  liveBanner: string | null;
  onDismissBanner: () => void;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
  embedded?: boolean;
  courierProfileOverride?: CourierProfileInfo | null;
}

interface DraftShipment {
  id: string;
  trackingNumber: string;
  customerName: string;
  address: string;
  codAmount: number;
  scannedByAi: boolean;
}

export const CourierMobileView: React.FC<CourierMobileViewProps> = ({
  token,
  user,
  drivers = [],
  missions,
  deliveries = [],
  settings,
  liveBanner,
  onDismissBanner,
  onRefresh,
  onLogout,
  embedded = false,
  courierProfileOverride = null,
}) => {
  const activeProfile: CourierProfileInfo = courierProfileOverride ?? user;
  const companyName = settings?.companyName || 'FastPickup';
  const companyLogo = settings?.companyLogoEmoji || '🚚';
  const companySubtitle = settings?.companySubtitle || 'منظومة سحب البيك أب ومتابعة المناديب لحظياً';
  const currency = settings?.currencyLabel || 'ج.م';
  const requireProductPhoto = settings?.requireProductPhoto ?? true;
  const requireSignature = settings?.requireSignature ?? true;
  const enableWhatsApp = settings?.enableWhatsAppShare ?? true;
  const allowQuickScan = settings?.allowCourierQuickScan ?? true;
  const allowAutoCamera = settings?.allowAutoWaybillCamera ?? true;
  const shipmentConditions = settings?.shipmentConditions?.length
    ? settings.shipmentConditions
    : [
        'سليمة ومغلّفة ✅',
        'تم الفحص والتطابق 📦',
        'يوجد تلف بالتغليف ⚠️',
        'مرتجع بحالة المصنع ↩️',
      ];
  const customReasons = settings?.customReasons ?? [
    'التاجر غير جاهز',
    'تأجيل بناءً على طلب التاجر',
    'كنسل / إلغاء من التاجر',
  ];

  const [mobileTab, setMobileTab] = useState<'pickups' | 'deliveries'>('pickups');
  const [inspectMission, setInspectMission] = useState<Mission | null>(null);
  const [receiptModalMission, setReceiptModalMission] = useState<Mission | null>(null);
  const [outcomeModalMission, setOutcomeModalMission] = useState<Mission | null>(null);
  const [outcomeStatus, setOutcomeStatus] = useState<'cancelled' | 'merchant_not_ready' | 'postponed'>('merchant_not_ready');
  const [outcomeReason, setOutcomeReason] = useState('');
  const [outcomeDate, setOutcomeDate] = useState('');
  const [toastMsg, setToastMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // "فحص واستلام الشحنات" Modal State
  const [draftShipments, setDraftShipments] = useState<DraftShipment[]>([]);
  const [trackingNumber, setTrackingNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [shipmentAddress, setShipmentAddress] = useState('');
  const [codAmount, setCodAmount] = useState('');
  const [wasScannedByAi, setWasScannedByAi] = useState(false);

  // Cloud Media: Waybill Photos (auto-scanned) + Product Condition Photos (manual) + Signature
  const [waybillPhotos, setWaybillPhotos] = useState<string[]>([]);
  const [productPhotos, setProductPhotos] = useState<Array<{ dataUrl: string; label: string }>>([]);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [completionNotes, setCompletionNotes] = useState('');
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const activeDrivers = useMemo(() => drivers.filter((d) => d.isActive), [drivers]);

  // Camera & AI Scanning State
  const [cameraMode, setCameraMode] = useState<'waybill_auto' | 'product_manual' | 'delivery' | null>(null);
  const [deliveryCameraId, setDeliveryCameraId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [punchLoading, setPunchLoading] = useState(false);
  const [activeNavTargetId, setActiveNavTargetId] = useState<string | null>(null);

  const seenTrackingRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    seenTrackingRef.current = new Set(draftShipments.map((s) => s.trackingNumber.trim().toUpperCase()));
  }, [draftShipments]);

  const {
    isTracking: isGpsTracking,
    position: liveGpsPos,
    gpsError,
    startTracking: startGpsTracking,
    stopTracking: stopGpsTracking,
  } = useLiveGps({
    token,
    canBroadcastServer: !embedded,
    targetCourierId: courierProfileOverride?.id,
    syncIntervalMs: (settings?.gpsPollIntervalSec || 4) * 1000,
  });

  const handleToggleGps = () => {
    if (isGpsTracking) {
      stopGpsTracking();
    } else {
      startGpsTracking();
    }
  };

  const focusStopNavigation = (stopId: string) => {
    setActiveNavTargetId(stopId);
    if (!isGpsTracking) {
      startGpsTracking();
    }
    document.getElementById('fp-courier-gps-map')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const pendingCount = useMemo(
    () => missions.filter((m) => m.status === 'pending' || m.status === 'assigned').length,
    [missions],
  );
  const progressCount = useMemo(
    () => missions.filter((m) => m.status === 'en_route' || m.status === 'arrived').length,
    [missions],
  );
  const doneCount = useMemo(
    () =>
      missions.filter((m) =>
        ['completed', 'delivered_to_hub', 'warehouse_stocked'].includes(m.status),
      ).length,
    [missions],
  );

  const openInspectModal = (mission: Mission) => {
    setInspectMission(mission);
    const seededShipments: DraftShipment[] = (mission.shipments || []).map((s) => ({
      id: s.id || crypto.randomUUID(),
      trackingNumber: s.trackingNumber,
      customerName: s.customerName,
      address: s.address || mission.address,
      codAmount: s.codAmount || 0,
      scannedByAi: Boolean(s.scannedByAi),
    }));
    setDraftShipments(seededShipments);
    setTrackingNumber('');
    setCustomerName('');
    setShipmentAddress('');
    setCodAmount('');
    setWasScannedByAi(false);
    setWaybillPhotos([]);
    setProductPhotos([]);
    setSignatureDataUrl(null);
    setCompletionNotes('');
    setSelectedDriverId(mission.driverId || '');
    setToastMsg(null);
    seenTrackingRef.current = new Set(seededShipments.map((s) => s.trackingNumber.trim().toUpperCase()));
  };

  const openOutcomeModal = (mission: Mission, initialStatus: 'cancelled' | 'merchant_not_ready' | 'postponed') => {
    setOutcomeModalMission(mission);
    setOutcomeStatus(initialStatus);
    setOutcomeReason(customReasons[0] || '');
    setOutcomeDate('');
    setToastMsg(null);
  };

  const handleAttendancePunch = async (action: 'check_in' | 'check_out') => {
    setPunchLoading(true);
    let gpsCoords: { lat?: number; lng?: number; locationUrl?: string } = {};
    if (liveGpsPos) {
      const lat = Number(liveGpsPos.lat.toFixed(6));
      const lng = Number(liveGpsPos.lng.toFixed(6));
      gpsCoords = {
        lat,
        lng,
        locationUrl: `https://www.google.com/maps?q=${lat},${lng}`,
      };
    } else if ('geolocation' in navigator) {
      gpsCoords = await new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const lat = Number(pos.coords.latitude.toFixed(6));
            const lng = Number(pos.coords.longitude.toFixed(6));
            resolve({
              lat,
              lng,
              locationUrl: `https://www.google.com/maps?q=${lat},${lng}`,
            });
          },
          () => resolve({}),
          { enableHighAccuracy: true, timeout: 4500 },
        );
      });
    }

    try {
      if (supabase) {
        await supabase.from('attendance').insert({
          id: crypto.randomUUID(),
          user_id: activeProfile.id,
          user_name: activeProfile.fullName,
          user_role: activeProfile.role || 'courier',
          action,
          timestamp: new Date().toISOString(),
          notes: activeProfile.zone ? `منطقة ${activeProfile.zone}` : '',
          vehicle_plate: activeProfile.vehiclePlate || null,
          lat: gpsCoords.lat ?? null,
          lng: gpsCoords.lng ?? null,
          location_url: gpsCoords.locationUrl ?? null,
        });
      }
      await onRefresh();
      setToastMsg({
        type: 'success',
        text: `${action === 'check_in' ? 'تم تسجيل حضورك بنجاح 🟢' : 'تم تسجيل انصرافك بنجاح 🔴'}${
          gpsCoords.locationUrl ? ' مع حفظ موقعك GPS 📍' : ''
        }`,
      });
    } catch (err) {
      setToastMsg({ type: 'error', text: err instanceof Error ? err.message : 'تعذر تسجيل الحضور.' });
    } finally {
      setPunchLoading(false);
    }
  };

  const handleStatusChange = async (
    missionId: string,
    status: MissionStatus,
    statusReason?: string,
    postponedTo?: string,
  ) => {
    setUpdatingStatusId(missionId);
    setToastMsg(null);
    try {
      await apiRequest(`/api/courier/missions/${missionId}/status`, {
        method: 'PATCH',
        token,
        body: { status, statusReason, postponedTo },
      });
      setOutcomeModalMission(null);
      await onRefresh();
    } catch (err) {
      setToastMsg({ type: 'error', text: err instanceof Error ? err.message : 'تعذر تحديث حالة المهمة.' });
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleDeliveryUpdate = async (deliveryId: string, status: DeliveryStatus, photoBase64?: string) => {
    setUpdatingStatusId(deliveryId);
    try {
      await apiRequest(`/api/deliveries/${deliveryId}`, {
        method: 'PATCH',
        token,
        body: { status, photoBase64 },
      });
      await onRefresh();
      setToastMsg({ type: 'success', text: 'تم تحديث حالة شحنة التسليم بنجاح ✅' });
    } catch (err) {
      setToastMsg({ type: 'error', text: err instanceof Error ? err.message : 'تعذر تحديث الشحنة.' });
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleCameraCaptured = async (result: CameraCaptureResult) => {
    const mode = cameraMode;

    if (mode === 'product_manual') {
      setProductPhotos((prev) => [
        ...prev,
        {
          dataUrl: result.dataUrl,
          label: result.conditionLabel || 'حالة الشحنة (تصوير يدوي)',
        },
      ]);
      return;
    }

    setCameraMode(null);

    if (mode === 'delivery' && deliveryCameraId) {
      const targetId = deliveryCameraId;
      setDeliveryCameraId(null);
      await handleDeliveryUpdate(targetId, 'delivered', result.dataUrl);
      return;
    }
  };

  const handleAutoWaybillFrame = useCallback(
    async (frame: {
      dataUrl: string;
      mimeType: string;
      detectedBarcode?: string;
    }): Promise<AutoWaybillScanOutcome> => {
      const preDetected = frame.detectedBarcode?.trim().toUpperCase();
      if (preDetected && seenTrackingRef.current.has(preDetected)) {
        return {
          added: false,
          duplicate: true,
          trackingNumber: preDetected,
        };
      }

      let scanned: ScannedWaybill | null = null;
      // Fast instant capture: when local barcode/QR engine decoded a tracking code,
      // add immediately without waiting 1-3s for Gemini OCR!
      if (!preDetected) {
        try {
          scanned = await apiRequest<ScannedWaybill>('/api/scan-waybill', {
            method: 'POST',
            token,
            body: {
              imageBase64: frame.dataUrl,
              mimeType: frame.mimeType,
            },
          });
        } catch {
          return {
            added: false,
            message: 'قرّب الكاميرا من البوليصة أو الباركود للقراءة التلقائية...',
          };
        }
      }

      const resolvedCode = (preDetected || scanned?.trackingNumber || '').trim().toUpperCase();
      if (!resolvedCode) {
        return {
          added: false,
          message: 'لم يتم رصد رقم بوليصة واضح — وجّه الإطار نحو الباركود',
        };
      }

      if (seenTrackingRef.current.has(resolvedCode)) {
        return {
          added: false,
          duplicate: true,
          trackingNumber: resolvedCode,
        };
      }

      seenTrackingRef.current.add(resolvedCode);
      const resolvedCustomer = scanned?.customerName?.trim() || inspectMission?.merchantName || 'عميل';
      const resolvedAddress = scanned?.address?.trim() || inspectMission?.address || 'غير محدد';
      const resolvedCod = Math.max(0, Number(scanned?.codAmount) || 0);

      setDraftShipments((prev) => {
        if (prev.some((s) => s.trackingNumber.trim().toUpperCase() === resolvedCode)) {
          return prev;
        }
        return [
          {
            id: crypto.randomUUID(),
            trackingNumber: resolvedCode,
            customerName: resolvedCustomer,
            address: resolvedAddress,
            codAmount: resolvedCod,
            scannedByAi: true,
          },
          ...prev,
        ];
      });
      setWaybillPhotos((prev) => [frame.dataUrl, ...prev]);
      setTrackingNumber(resolvedCode);
      setCustomerName(resolvedCustomer);
      setShipmentAddress(resolvedAddress);
      setCodAmount(String(resolvedCod));
      setWasScannedByAi(true);
      setToastMsg(null);

      return {
        added: true,
        trackingNumber: resolvedCode,
        message: `⚡ تم التقاط التراك ${resolvedCode} وإضافته فوراً ✅`,
      };
    },
    [token, inspectMission],
  );

  const handleAddShipmentToList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingNumber.trim() || !customerName.trim() || !shipmentAddress.trim()) {
      setToastMsg({ type: 'error', text: 'أدخل رقم البوليصة واسم العميل والعنوان أولاً.' });
      return;
    }
    setDraftShipments((prev) => [
      {
        id: crypto.randomUUID(),
        trackingNumber: trackingNumber.trim().toUpperCase(),
        customerName: customerName.trim(),
        address: shipmentAddress.trim(),
        codAmount: Math.max(0, Number(codAmount) || 0),
        scannedByAi: wasScannedByAi,
      },
      ...prev,
    ]);
    setTrackingNumber('');
    setCustomerName('');
    setShipmentAddress('');
    setCodAmount('');
    setWasScannedByAi(false);
    setToastMsg(null);
  };

  const handleQuickScanParcel = () => {
    if (!inspectMission) return;
    const code = `SHP-${Math.floor(100000 + Math.random() * 900000)}`;
    setDraftShipments((prev) => [
      {
        id: crypto.randomUUID(),
        trackingNumber: code,
        customerName: inspectMission.merchantName,
        address: inspectMission.address,
        codAmount: 0,
        scannedByAi: false,
      },
      ...prev,
    ]);
    setToastMsg(null);
  };

  const handleConfirmReceipt = async () => {
    if (!inspectMission) return;
    if (draftShipments.length === 0) {
      setToastMsg({ type: 'error', text: 'يجب إضافة شحنة واحدة على الأقل للقائمة.' });
      return;
    }
    if (requireProductPhoto && productPhotos.length === 0) {
      setToastMsg({
        type: 'error',
        text: 'تصوير المنتجات / المرتجعات إلزامي (صورة واحدة على الأقل) قبل تأكيد الاستلام.',
      });
      return;
    }
    if (requireSignature && !signatureDataUrl) {
      setToastMsg({ type: 'error', text: 'يرجى الحصول على توقيع التاجر باللمس قبل تأكيد الاستلام.' });
      return;
    }

    setIsSubmitting(true);
    setToastMsg(null);
    try {
      const res = await apiRequest<{ mission: Mission }>(
        `/api/courier/missions/${inspectMission.id}/complete`,
        {
          method: 'POST',
          token,
          body: {
            shipments: draftShipments,
            waybillPhotosBase64: waybillPhotos,
            productPhotosBase64: productPhotos,
            signatureBase64: signatureDataUrl,
            notes: completionNotes,
            driverId: selectedDriverId || null,
          },
        },
      );
      setInspectMission(null);
      setReceiptModalMission(res.mission);
      try {
        confetti({ particleCount: 60, spread: 60 });
      } catch {
        // ignore animation error
      }
      await onRefresh();
    } catch (err) {
      setToastMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر تأكيد الاستلام وإصدار الإيصال.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const draftCodTotal = useMemo(
    () => draftShipments.reduce((acc, s) => acc + s.codAmount, 0),
    [draftShipments],
  );

  const buildWhatsAppReceiptHref = (t: Mission) => {
    const cleanPhone = (t.merchantPhone || '').replace(/\D/g, '');
    const waTarget = cleanPhone.startsWith('0') ? `2${cleanPhone}` : cleanPhone;
    const header = settings?.receiptHeaderText || `إيصال استلام بيك أب ${companyName}`;
    const typeLabel = getMissionTypeLabel(t.missionType, settings);
    const codText = formatCurrencyEGP(t.totalCod, currency);
    const rawTpl =
      settings?.whatsappTemplate ||
      '*{receiptHeader}*\nالمتجر: {merchant}\nالنوع: {type}\nعدد الشحنات: {count} طرد\nإجمالي التحصيل: {cod}\nرقم الإيصال: {receipt}';
    const renderedBase = rawTpl
      .replace(/\{receiptHeader\}/g, header)
      .replace(/\{merchant\}/g, t.merchantName)
      .replace(/\{type\}/g, typeLabel)
      .replace(/\{count\}/g, String(t.shipments.length))
      .replace(/\{cod\}/g, codText)
      .replace(/\{receipt\}/g, t.receiptCode || t.missionCode);
    const courierLine = t.courierName ? `\nالمندوب: ${t.courierName}` : '';
    const driverLine = t.driverName
      ? `\nالسائق المرافق: ${t.driverName}${t.vehiclePlate ? ` (${t.vehiclePlate})` : ''}`
      : '';
    const timeLine = `\nالتاريخ والوقت: ${formatTimeArabic(t.completedAt || t.createdAt)}`;
    return `https://wa.me/${waTarget}?text=${encodeURIComponent(`${renderedBase}${courierLine}${driverLine}${timeLine}`)}`;
  };

  const formatWhatsAppHref = (phone: string) => {
    const clean = phone.replace(/\D/g, '');
    return `https://wa.me/${clean.startsWith('0') ? `2${clean}` : clean}`;
  };

  const phoneFrameContent = (
    <div className="w-full max-w-md bg-zinc-950 rounded-[32px] border-[6px] border-zinc-800 p-4 shadow-2xl space-y-4 text-right">
      {/* Mobile Profile Bar with Driver + Plate */}
      <div className="bg-black p-3.5 rounded-2xl border border-zinc-800 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-400 text-black font-black text-base flex items-center justify-center ring-2 ring-amber-400 shrink-0">
              {activeProfile.fullName.slice(0, 1)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm text-white truncate">{activeProfile.fullName}</span>
                <span className="text-[10px] font-mono bg-amber-500/10 px-1.5 py-0.5 rounded text-amber-400 border border-amber-500/30 shrink-0">
                  @{activeProfile.username}
                </span>
              </div>
              <span className="text-[11px] text-zinc-400 block truncate">
                {activeProfile.vehiclePlate
                  ? `${activeProfile.vehiclePlate}${activeProfile.zone ? ` (${activeProfile.zone})` : ''}`
                  : activeProfile.zone
                  ? `خط السير: ${activeProfile.zone}`
                  : 'مندوب شحن ميداني'}
              </span>
              {activeProfile.driverName && (
                <span className="text-[10px] text-amber-300/90 block truncate">
                  السائق المرافق: {activeProfile.driverName}
                </span>
              )}
            </div>
          </div>
          <span className="text-[11px] text-emerald-400 font-bold bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800 shrink-0">
            متصل 🟢
          </span>
        </div>

        {/* Attendance Punch Bar */}
        {!embedded && (
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-900">
            <button
              type="button"
              disabled={punchLoading}
              onClick={() => void handleAttendancePunch('check_in')}
              className="py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold hover:bg-emerald-500/25"
            >
              🟢 تسجيل حضور
            </button>
            <button
              type="button"
              disabled={punchLoading}
              onClick={() => void handleAttendancePunch('check_out')}
              className="py-1.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-[11px] font-bold hover:bg-red-500/25"
            >
              🔴 تسجيل انصراف
            </button>
          </div>
        )}
      </div>

      {toastMsg && (
        <div
          className={`rounded-xl px-3 py-2 text-xs font-bold border ${
            toastMsg.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-red-500/15 border-red-500/40 text-red-200'
          }`}
        >
          {toastMsg.text}
        </div>
      )}

      {/* Interactive Google Maps + Live GPS Navigation */}
      <div id="fp-courier-gps-map">
        <CourierRouteMap
          courierName={activeProfile.fullName}
          courierLat={activeProfile.lat}
          courierLng={activeProfile.lng}
          missions={missions}
          deliveries={deliveries}
          liveGps={liveGpsPos}
          isGpsTracking={isGpsTracking}
          gpsError={gpsError}
          onToggleGps={handleToggleGps}
          activeTargetId={activeNavTargetId}
          onSelectTarget={setActiveNavTargetId}
          heightClass="h-[250px]"
        />
      </div>

      {/* Mobile Tabs: Pickups vs Delivery Shipments */}
      <div className="grid grid-cols-2 gap-1.5 bg-black p-1 rounded-xl border border-zinc-800">
        <button
          type="button"
          onClick={() => setMobileTab('pickups')}
          className={`py-2 rounded-lg text-xs font-bold transition ${
            mobileTab === 'pickups'
              ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-black'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          📦 البيك أب والمرتجع ({missions.length})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('deliveries')}
          className={`py-2 rounded-lg text-xs font-bold transition ${
            mobileTab === 'deliveries'
              ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-black'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          🚚 شحنات التسليم ({deliveries.length})
        </button>
      </div>

      {mobileTab === 'pickups' ? (
        <div className="space-y-3">
          {missions.length === 0 ? (
            <div className="text-xs text-zinc-500 text-center py-8 bg-black rounded-2xl border border-zinc-800">
              لا توجد مهام بيك أب مسندة لك حالياً
            </div>
          ) : (
            <div className="space-y-3">
              {missions.map((t, idx) => {
                const isDone = ['completed', 'delivered_to_hub', 'warehouse_stocked'].includes(t.status);
                const isProblem = ['cancelled', 'merchant_not_ready', 'postponed'].includes(t.status);
                return (
                  <div
                    key={t.id}
                    className={`bg-black p-3.5 rounded-2xl border space-y-2.5 ${
                      t.status === 'en_route'
                        ? 'border-amber-500'
                        : t.status === 'arrived'
                        ? 'border-yellow-400'
                        : isProblem
                        ? 'border-red-500/40'
                        : 'border-zinc-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-amber-400">
                          #{idx + 1} {t.missionCode}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                            t.missionType === 'return'
                              ? 'bg-red-500/15 text-red-400 border-red-500/30'
                              : t.missionType === 'pull'
                              ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                              : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          }`}
                        >
                          {getMissionTypeLabel(t.missionType, settings)}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isDone
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : isProblem
                            ? 'bg-red-500/20 text-red-300'
                            : t.status === 'en_route'
                            ? 'bg-amber-500/20 text-amber-300 animate-pulse'
                            : t.status === 'arrived'
                            ? 'bg-yellow-500/20 text-yellow-300'
                            : 'bg-zinc-900 text-zinc-300 border border-zinc-700'
                        }`}
                      >
                        {t.status === 'completed'
                          ? 'تم الاستلام ✅'
                          : t.status === 'delivered_to_hub'
                          ? 'وُرّد للمخزن 🏬'
                          : t.status === 'warehouse_stocked'
                          ? 'تم التسكين بالمخزن 📦'
                          : t.status === 'en_route'
                          ? 'في الطريق 🚗'
                          : t.status === 'arrived'
                          ? 'وصلت لمقر التاجر 📍'
                          : t.status === 'cancelled'
                          ? 'ملغي / كنسل ❌'
                          : t.status === 'merchant_not_ready'
                          ? 'التاجر غير جاهز ⏳'
                          : t.status === 'postponed'
                          ? 'مؤجل 📅'
                          : 'مسند'}
                      </span>
                    </div>

                    <h4 className="font-bold text-sm text-white">{t.merchantName}</h4>
                    <p className="text-xs text-zinc-300 leading-relaxed">{t.address}</p>
                    <p className="text-[10px] font-mono text-zinc-500">
                      🕒 {formatTimeArabic(t.completedAt || t.createdAt)}
                    </p>

                    {buildGoogleMapsDirectionsUrl({
                      locationUrl: t.locationUrl,
                      lat: t.lat,
                      lng: t.lng,
                      address: t.address,
                    }) && (
                      <a
                        href={
                          buildGoogleMapsDirectionsUrl({
                            locationUrl: t.locationUrl,
                            lat: t.lat,
                            lng: t.lng,
                            address: t.address,
                          })!
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded-lg hover:bg-emerald-500/20"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>📍 فتح في خرائط جوجل (GPS)</span>
                      </a>
                    )}

                    {t.statusReason && (
                      <p className="text-[11px] text-red-300 bg-red-500/10 border border-red-500/25 rounded-lg px-2.5 py-1.5">
                        السبب: {t.statusReason} {t.postponedTo ? `(${t.postponedTo})` : ''}
                      </p>
                    )}

                    {t.driverName && (
                      <div className="text-[11px] text-sky-300 bg-sky-500/10 border border-sky-500/25 rounded-lg px-2.5 py-1">
                        🚐 السائق المرافق: <b>{t.driverName}</b>
                        {t.vehiclePlate ? ` (${t.vehiclePlate})` : ''}
                      </div>
                    )}

                    {t.notes && (
                      <p className="text-[11px] text-amber-300/80 bg-zinc-950 rounded-lg px-2.5 py-1.5 border border-zinc-800">
                        ملاحظة: {t.notes}
                      </p>
                    )}

                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => focusStopNavigation(t.id)}
                        className={`py-1.5 rounded-xl border text-center font-bold flex items-center justify-center gap-1 transition ${
                          activeNavTargetId === t.id
                            ? 'bg-amber-500 text-black border-amber-400'
                            : 'bg-zinc-900 border-amber-500/35 text-amber-300 hover:border-amber-400'
                        }`}
                      >
                        <Navigation className="h-3 w-3" />
                        <span>ملاحة GPS</span>
                      </button>
                      {t.merchantPhone ? (
                        <>
                          <a
                            href={`tel:${t.merchantPhone}`}
                            className="py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-amber-400 text-center font-bold hover:border-amber-500/40"
                          >
                            📞 اتصال
                          </a>
                          <a
                            href={formatWhatsAppHref(t.merchantPhone)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-emerald-400 text-center font-bold hover:border-emerald-500/40"
                          >
                            💬 واتساب
                          </a>
                        </>
                      ) : (
                        <div className="col-span-2 flex items-center justify-center text-[10px] text-zinc-500 bg-zinc-950 rounded-xl border border-zinc-900">
                          <LocateFixed className="h-3 w-3 ml-1 text-zinc-600" />
                          <span>وجهة مسجلة</span>
                        </div>
                      )}
                    </div>

                    <div className="pt-1 space-y-2">
                      {(t.status === 'pending' || t.status === 'assigned') && (
                        <button
                          type="button"
                          disabled={updatingStatusId === t.id}
                          onClick={() => void handleStatusChange(t.id, 'en_route')}
                          className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs transition min-h-[42px]"
                        >
                          🚗 بدء التحرك للتاجر
                        </button>
                      )}

                      {t.status === 'en_route' && (
                        <button
                          type="button"
                          disabled={updatingStatusId === t.id}
                          onClick={() => void handleStatusChange(t.id, 'arrived')}
                          className="w-full py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-black font-black text-xs transition min-h-[42px]"
                        >
                          📍 وصلت لمقر التاجر
                        </button>
                      )}

                      {t.status === 'arrived' && (
                        <button
                          type="button"
                          onClick={() => openInspectModal(t)}
                          className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-400 text-black font-black text-xs shadow-lg shadow-amber-500/20 min-h-[44px]"
                        >
                          📦 بدء فحص وعد الشحنات
                        </button>
                      )}

                      {/* Cancel / Merchant Not Ready / Postpone quick actions */}
                      {!isDone && !isProblem && (
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            onClick={() => openOutcomeModal(t, 'merchant_not_ready')}
                            className="py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-amber-300 text-[10px] font-bold hover:border-amber-500/40"
                          >
                            ⏳ غير جاهز
                          </button>
                          <button
                            type="button"
                            onClick={() => openOutcomeModal(t, 'postponed')}
                            className="py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-yellow-300 text-[10px] font-bold hover:border-yellow-500/40"
                          >
                            📅 تأجيل
                          </button>
                          <button
                            type="button"
                            onClick={() => openOutcomeModal(t, 'cancelled')}
                            className="py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-red-400 text-[10px] font-bold hover:border-red-500/40"
                          >
                            ❌ كنسل
                          </button>
                        </div>
                      )}

                      {isDone && (
                        <button
                          type="button"
                          onClick={() => setReceiptModalMission(t)}
                          className="w-full py-2 rounded-xl bg-amber-500/10 text-amber-300 font-bold text-xs border border-amber-500/30 min-h-[40px]"
                        >
                          عرض الإيصال 🧾
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Delivery Shipments inside Courier Mobile */
        <div className="space-y-3">
          {deliveries.length === 0 ? (
            <div className="text-xs text-zinc-500 text-center py-8 bg-black rounded-2xl border border-zinc-800">
              لا توجد شحنات تسليم مسندة لك حالياً
            </div>
          ) : (
            deliveries.map((d) => {
              const mapsHref = buildGoogleMapsDirectionsUrl({
                lat: d.lat,
                lng: d.lng,
                address: d.address,
              });
              return (
              <div key={d.id} className="bg-black p-3.5 rounded-2xl border border-zinc-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-amber-400">{d.trackingNumber}</span>
                  <span className="font-mono font-bold text-emerald-400">{formatCurrencyEGP(d.codAmount)}</span>
                </div>
                <h4 className="font-bold text-sm text-white">{d.customerName}</h4>
                <p className="text-xs text-zinc-400">{d.address}</p>
                <p className="text-[10px] font-mono text-zinc-500">🕒 {formatTimeArabic(d.createdAt)}</p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => focusStopNavigation(d.id)}
                    className={`py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                      activeNavTargetId === d.id
                        ? 'bg-amber-500 text-black border-amber-400'
                        : 'bg-zinc-900 border-amber-500/35 text-amber-300 hover:border-amber-400'
                    }`}
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    <span>🧭 الخريطة الحية</span>
                  </button>
                  {mapsHref && (
                    <a
                      href={mapsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-300 text-[11px] font-bold flex items-center justify-center gap-1 hover:bg-emerald-500/20"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>خرائط جوجل (GPS)</span>
                    </a>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-zinc-900 text-[11px]">
                  <button
                    type="button"
                    disabled={updatingStatusId === d.id}
                    onClick={() => {
                      setDeliveryCameraId(d.id);
                      setCameraMode('delivery');
                    }}
                    className="py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold"
                  >
                    📸 تسليم بصورة
                  </button>
                  <button
                    type="button"
                    disabled={updatingStatusId === d.id}
                    onClick={() => void handleDeliveryUpdate(d.id, 'postponed')}
                    className="py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-amber-300 font-bold"
                  >
                    📅 تأجيل
                  </button>
                  <button
                    type="button"
                    disabled={updatingStatusId === d.id}
                    onClick={() => void handleDeliveryUpdate(d.id, 'returned')}
                    className="py-2 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 font-bold"
                  >
                    ↩️ مرتجع
                  </button>
                </div>
              </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );

  const modals = (
    <>
      {/* Outcome Modal: Cancel / Merchant Not Ready / Postpone */}
      {outcomeModalMission && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-amber-500/30 w-full max-w-sm rounded-2xl p-5 space-y-4 text-right shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="font-bold text-sm text-white flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-amber-400" />
                <span>تحديث حالة السحب ({outcomeModalMission.missionCode})</span>
              </h3>
              <button type="button" onClick={() => setOutcomeModalMission(null)} className="text-zinc-400 hover:text-white">
                ✕
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setOutcomeStatus('merchant_not_ready')}
                className={`py-2 rounded-xl font-bold border ${
                  outcomeStatus === 'merchant_not_ready'
                    ? 'bg-amber-500 text-black border-amber-500'
                    : 'bg-black text-zinc-300 border-zinc-800'
                }`}
              >
                غير جاهز
              </button>
              <button
                type="button"
                onClick={() => setOutcomeStatus('postponed')}
                className={`py-2 rounded-xl font-bold border ${
                  outcomeStatus === 'postponed'
                    ? 'bg-yellow-400 text-black border-yellow-400'
                    : 'bg-black text-zinc-300 border-zinc-800'
                }`}
              >
                تأجيل
              </button>
              <button
                type="button"
                onClick={() => setOutcomeStatus('cancelled')}
                className={`py-2 rounded-xl font-bold border ${
                  outcomeStatus === 'cancelled'
                    ? 'bg-red-500 text-white border-red-500'
                    : 'bg-black text-zinc-300 border-zinc-800'
                }`}
              >
                كنسل
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-300">اختر أو اكتب السبب:</label>
              <select
                value={outcomeReason}
                onChange={(e) => setOutcomeReason(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
              >
                {customReasons.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
                <option value="">سبب آخر...</option>
              </select>
              <input
                type="text"
                value={outcomeReason}
                onChange={(e) => setOutcomeReason(e.target.value)}
                placeholder="تفاصيل السبب..."
                className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
              />
            </div>

            {outcomeStatus === 'postponed' && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-300">الموعد الجديد للتأجيل:</label>
                <input
                  type="text"
                  value={outcomeDate}
                  onChange={(e) => setOutcomeDate(e.target.value)}
                  placeholder="مثال: غداً الساعة 2 ظهراً"
                  className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
                />
              </div>
            )}

            <button
              type="button"
              disabled={updatingStatusId === outcomeModalMission.id}
              onClick={() => void handleStatusChange(outcomeModalMission.id, outcomeStatus, outcomeReason, outcomeDate)}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-black text-xs"
            >
              تأكيد وحفظ الحالة
            </button>
          </div>
        </div>
      )}

      {/* PICKUP EXECUTION MODAL */}
      {inspectMission && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-zinc-950 border border-amber-500/30 w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl p-5 space-y-4 text-right shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="font-bold text-sm text-white">
                فحص واستلام الشحنات · {inspectMission.merchantName} ({inspectMission.missionCode})
              </h3>
              <button
                type="button"
                onClick={() => setInspectMission(null)}
                className="text-zinc-400 hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            {toastMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-200">
                <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
                <span>{toastMsg.text}</span>
              </div>
            )}

            {/* Courier + Optional Accompanying Driver Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-black p-3 rounded-xl border border-zinc-800 text-xs">
              <div>
                <span className="text-[10px] text-zinc-400 block">المندوب المستلم:</span>
                <span className="font-bold text-amber-300">
                  {inspectMission.courierName || activeProfile.fullName}
                </span>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-sky-300 block">
                  السائق المرافق معه (اختياري):
                </label>
                <select
                  value={selectedDriverId}
                  onChange={(e) => setSelectedDriverId(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1.5 text-[11px] text-sky-300 outline-none focus:border-amber-500"
                >
                  <option value="">بدون سائق مرافق (اختياري)</option>
                  {activeDrivers.map((dr) => (
                    <option key={dr.id} value={dr.id}>
                      🚐 {dr.fullName}{dr.vehiclePlate ? ` (${dr.vehiclePlate})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Prominent Auto-Waybill Scanner CTA (continuous barcode/OCR pull) */}
            {allowAutoCamera && (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setCameraMode('waybill_auto')}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 via-amber-400 to-yellow-400 hover:brightness-105 text-black font-black text-xs shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 min-h-[46px]"
                >
                  <ScanBarcode className="h-4 w-4" />
                  <span>⚡ فتح كاميرا السحب التلقائي للتركات والبوالص</span>
                </button>
                <p className="text-[10px] text-zinc-400 text-center">
                  بمجرد توجيه الكاميرا نحو البوليصة أو الباركود يتم سحب التراك وإضافته للقائمة تلقائياً وحفظ الصورة بالسحابة.
                </p>
              </div>
            )}

            {/* 4-Field Shipment Form + Quick Scan (+1) */}
            <form onSubmit={handleAddShipmentToList} className="space-y-2.5 bg-black p-3 rounded-xl border border-zinc-800">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-zinc-300">أدخل أو امسح كود الشحنة والبيانات:</label>
                {wasScannedByAi && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-400">
                    <Sparkles className="h-3 w-3" />
                    <span>مقروءة بالذكاء الاصطناعي</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="رقم البوليصة (Barcode)"
                  className="bg-zinc-950 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white font-mono outline-none focus:border-amber-500"
                />
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="اسم العميل"
                  className="bg-zinc-950 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={shipmentAddress}
                  onChange={(e) => setShipmentAddress(e.target.value)}
                  placeholder="العنوان"
                  className="col-span-2 bg-zinc-950 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white outline-none focus:border-amber-500"
                />
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  dir="ltr"
                  value={codAmount}
                  onChange={(e) => setCodAmount(e.target.value)}
                  placeholder={`المبلغ (${currency})`}
                  className="bg-zinc-950 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white font-mono outline-none focus:border-amber-500"
                />
              </div>

              <div className={`grid ${allowQuickScan ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
                <button
                  type="submit"
                  className="py-2 bg-amber-500 hover:bg-amber-400 rounded-xl text-xs font-black text-black flex items-center justify-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>إضافة للقائمة</span>
                </button>
                {allowQuickScan && (
                  <button
                    type="button"
                    onClick={handleQuickScanParcel}
                    className="py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-amber-300 text-xs font-bold border border-zinc-700"
                  >
                    ⚡ مسح طرد سريع تلقائي (+1)
                  </button>
                )}
              </div>
            </form>

            {/* Scanned Shipments List */}
            <div className="bg-black p-3 rounded-xl border border-zinc-800 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>الشحنات الممسوحة ({draftShipments.length}):</span>
                <span className="font-mono text-amber-400 font-bold">{formatCurrencyEGP(draftCodTotal, currency)}</span>
              </div>
              {draftShipments.length === 0 ? (
                <div className="text-[11px] text-zinc-600 text-center py-1">لم يتم إضافة شحنات بعد</div>
              ) : (
                <div className="max-h-28 overflow-y-auto space-y-1.5">
                  {draftShipments.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 bg-zinc-950 border border-zinc-800 px-2.5 py-1.5 rounded-lg text-[11px]"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-amber-300">{s.trackingNumber}</span>
                        <span className="text-zinc-500"> · </span>
                        <span className="text-white">{s.customerName}</span>
                        <span className="text-zinc-500"> · </span>
                        <span className="font-mono text-emerald-400">{formatCurrencyEGP(s.codAmount)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDraftShipments((prev) => prev.filter((x) => x.id !== s.id))}
                        className="text-zinc-500 hover:text-red-400 shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Manual Shipment Condition Photos */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-300">
                  تصوير حالة الشحنة / المنتج يدوي {requireProductPhoto ? '(إلزامي)' : '(اختياري)'}:
                </span>
                <span className={productPhotos.length > 0 ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                  {productPhotos.length > 0
                    ? `${productPhotos.length} صورة`
                    : requireProductPhoto
                    ? 'مطلوب صورة واحدة على الأقل'
                    : '0 صور'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCameraMode('product_manual')}
                className="w-full py-2.5 rounded-xl bg-zinc-900 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center justify-center gap-2 hover:bg-zinc-800"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>📸 تصوير حالة الشحنة / التغليف (يدوي)</span>
              </button>
              {(productPhotos.length > 0 || waybillPhotos.length > 0) && (
                <div className="grid grid-cols-4 gap-2">
                  {waybillPhotos.map((src, idx) => (
                    <div key={`w-${idx}`} className="relative aspect-square rounded-lg overflow-hidden border border-emerald-500/40">
                      <img src={src} alt={`بوليصة ${idx + 1}`} className="h-full w-full object-cover" />
                      <span className="absolute bottom-0 inset-x-0 bg-black/80 text-[9px] text-emerald-300 text-center py-0.5 truncate px-0.5">
                        بوليصة (تلقائي)
                      </span>
                    </div>
                  ))}
                  {productPhotos.map((item, idx) => (
                    <div key={`p-${idx}`} className="relative aspect-square rounded-lg overflow-hidden border border-amber-500/40">
                      <img src={item.dataUrl} alt={item.label || `منتج ${idx + 1}`} className="h-full w-full object-cover" />
                      <span className="absolute bottom-0 inset-x-0 bg-black/80 text-[8px] text-amber-300 text-center py-0.5 truncate px-0.5">
                        {item.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => setProductPhotos((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-1 left-1 h-5 w-5 rounded-full bg-black/80 text-white flex items-center justify-center text-[10px]"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Signature Pad */}
            <SignaturePad onChange={setSignatureDataUrl} />

            <input
              type="text"
              value={completionNotes}
              onChange={(e) => setCompletionNotes(e.target.value)}
              placeholder="ملاحظات الاستلام (اختياري)..."
              className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
            />

            <div className="flex gap-2 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setInspectMission(null)}
                className="flex-1 py-2.5 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={
                  isSubmitting ||
                  draftShipments.length === 0 ||
                  (requireProductPhoto && productPhotos.length === 0) ||
                  (requireSignature && !signatureDataUrl)
                }
                onClick={() => void handleConfirmReceipt()}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-black text-xs shadow-md disabled:opacity-45"
              >
                {isSubmitting ? 'جاري الحفظ...' : 'تأكيد الاستلام وإصدار الإيصال ✅'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RECEIPT MODAL */}
      {receiptModalMission && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-amber-500/40 w-full max-w-sm rounded-2xl p-5 space-y-4 text-right shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
              <h3 className="font-bold text-sm text-white">
                {settings?.receiptHeaderText || 'إيصال استلام بيك أب رسمي 🧾'}
              </h3>
              <button
                type="button"
                onClick={() => setReceiptModalMission(null)}
                className="text-zinc-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            <div className="bg-black p-4 rounded-xl border border-zinc-800 space-y-2 text-xs">
              <div className="border-b border-zinc-800 pb-2 mb-2 flex justify-between items-center">
                <span className="font-bold text-white">{receiptModalMission.merchantName}</span>
                <span className="font-mono text-amber-400 font-bold">{receiptModalMission.receiptCode || 'REC'}</span>
              </div>
              <p className="text-zinc-300">
                كود البيك أب: <b className="text-white font-mono">{receiptModalMission.missionCode}</b>
              </p>
              <p className="text-zinc-300">
                الطرود المستلمة: <b className="text-emerald-400 text-sm">{receiptModalMission.shipments.length} طرد</b>
              </p>
              <p className="text-zinc-300">
                إجمالي المبلغ (COD): <b className="text-amber-300 font-mono">{formatCurrencyEGP(receiptModalMission.totalCod, currency)}</b>
              </p>
              <p className="text-zinc-400">المندوب: <b className="text-white">{receiptModalMission.courierName}</b></p>
              {receiptModalMission.driverName && (
                <p className="text-sky-300">
                  السائق المرافق: <b>{receiptModalMission.driverName}</b>
                  {receiptModalMission.vehiclePlate ? ` (${receiptModalMission.vehiclePlate})` : ''}
                </p>
              )}
              <p className="text-zinc-400">العنوان: {receiptModalMission.address}</p>
              <p className="text-zinc-400 font-mono">
                التاريخ والوقت الدقيق: <b className="text-zinc-200">{formatTimeArabic(receiptModalMission.completedAt || receiptModalMission.createdAt)}</b>
              </p>
              {settings?.receiptFooterText && (
                <p className="text-[10px] text-zinc-500 pt-2 border-t border-zinc-900">
                  {settings.receiptFooterText}
                </p>
              )}
            </div>
            <div className="flex gap-2">
              {enableWhatsApp && (
                <a
                  href={buildWhatsAppReceiptHref(receiptModalMission)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs flex items-center justify-center gap-1"
                >
                  مشاركة الإيصال بالواتساب 💬
                </a>
              )}
              <button
                type="button"
                onClick={() => setReceiptModalMission(null)}
                className="py-2.5 px-4 rounded-xl bg-zinc-800 text-zinc-300 text-xs"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rear Camera Capture Modal: Auto Waybill Scanner vs Manual Shipment Condition Photo */}
      <CameraCaptureModal
        isOpen={cameraMode !== null}
        mode={cameraMode === 'waybill_auto' ? 'auto_waybill' : 'manual'}
        allowMultiManual={cameraMode === 'product_manual'}
        conditionOptions={
          cameraMode === 'product_manual'
            ? shipmentConditions
            : cameraMode === 'delivery'
            ? ['تسليم كامل للعميل ✅', 'طرد سليم ومغلق 📦', 'ملاحظة على الطرد ⚠️']
            : undefined
        }
        onAutoWaybillFrame={cameraMode === 'waybill_auto' ? handleAutoWaybillFrame : undefined}
        title={
          cameraMode === 'waybill_auto'
            ? 'سحب التركات والبوالص تلقائياً'
            : cameraMode === 'delivery'
            ? 'تصوير حالة التسليم (يدوي)'
            : 'تصوير حالة الشحنة والمنتج (يدوي)'
        }
        subtitle={
          cameraMode === 'waybill_auto'
            ? 'وجّه الكاميرا نحو الباركود أو البوليصة ليتم السحب التلقائي وإضافة الشحنة للقائمة فوراً'
            : 'التقط صورة يدوية واضحة لحالة الشحنة والتغليف مع اختيار وصف الحالة المناسب'
        }
        onClose={() => {
          setCameraMode(null);
          setDeliveryCameraId(null);
        }}
        onCapture={(res) => void handleCameraCaptured(res)}
      />
    </>
  );

  if (embedded) {
    return (
      <div className="flex flex-col items-center justify-center">
        {phoneFrameContent}
        {modals}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-zinc-100 flex flex-col antialiased">
      <header className="sticky top-0 z-40 bg-zinc-950/95 backdrop-blur-md border-b border-amber-500/20 text-white shadow-xl">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 via-yellow-500 to-amber-400 flex items-center justify-center text-xl shadow-lg shadow-amber-500/20">
              {companyLogo}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 bg-clip-text text-transparent">
                  {companyName}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300">
                  📱 {settings?.courierAppTitle || 'موبايل المندوب'}
                </span>
              </div>
              <p className="text-xs text-zinc-400 hidden sm:block">{companySubtitle}</p>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-4 bg-zinc-900/90 px-3.5 py-1.5 rounded-xl border border-zinc-800 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              <span className="text-zinc-400">في الانتظار:</span>
              <span className="font-bold text-amber-300 font-mono tabular-nums">{pendingCount}</span>
            </div>
            <div className="w-px h-3.5 bg-zinc-800" />
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-yellow-300" />
              <span className="text-zinc-400">قيد السحب:</span>
              <span className="font-bold text-yellow-300 font-mono tabular-nums">{progressCount}</span>
            </div>
            <div className="w-px h-3.5 bg-zinc-800" />
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span className="text-zinc-400">تم الاستلام:</span>
              <span className="font-bold text-emerald-400 font-mono tabular-nums">{doneCount}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton companyName={companyName} token={token} userRole={user.role} />
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-300 hover:border-amber-500/40 hover:text-white min-h-[36px]"
            >
              <LogOut className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden sm:inline">خروج</span>
            </button>
          </div>
        </div>
      </header>

      {settings?.announcementBanner && (
        <div className="mx-auto w-full max-w-md px-4 pt-3">
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-200 text-center">
            📢 {settings.announcementBanner}
          </div>
        </div>
      )}

      {liveBanner && (
        <div className="mx-auto w-full max-w-md px-4 pt-3">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/50 bg-amber-500/15 px-3.5 py-2.5 text-xs font-bold text-amber-200">
            <span>🚀 {liveBanner}</span>
            <button type="button" onClick={onDismissBanner} className="text-amber-300 hover:text-white p-1">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 flex flex-col items-center justify-start">
        {phoneFrameContent}
      </main>

      {modals}
    </div>
  );
};
