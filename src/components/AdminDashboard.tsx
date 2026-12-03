import React, { useCallback, useMemo, useState } from 'react';
import {
  Activity,
  Archive,
  Camera,
  CheckCircle2,
  Clock,
  Cloud,
  ExternalLink,
  Eye,
  Link2,
  LocateFixed,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  Navigation,
  Package,
  PackageCheck,
  Plus,
  QrCode,
  Radio,
  RotateCcw,
  ScanBarcode,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Trash2,
  Truck,
  UserCheck,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import {
  apiRequest,
  buildGoogleMapsDirectionsUrl,
  formatCurrencyEGP,
  formatTimeArabic,
  getMissionTypeLabel,
  safeHttpUrl,
} from '../lib/api.ts';
import type {
  ActivityEntry,
  AttendanceEntry,
  AuthUser,
  Courier,
  DeliveryShipment,
  Driver,
  Employee,
  EmployeePermission,
  Merchant,
  Mission,
  MissionType,
  ScannedWaybill,
  SystemSettings,
} from '../types.ts';
import {
  ArchiveOpsPanel,
  AttendancePanel,
  CloudMediaArchivePanel,
  DeliveriesPanel,
  DiagnosticsPanel,
  FleetMerchantsPanel,
  MISSION_STATUS_LABELS,
  PickupsReturnsPanel,
  RouteNavigationPanel,
  SettingsFactoryPanel,
  SystemLogsPanel,
  UsersManagementPanel,
  WarehousePanel,
  WarehouseStockPanel,
} from './AdminSubPanels.tsx';
import {
  CameraCaptureModal,
  type AutoWaybillScanOutcome,
  type CameraCaptureResult,
} from './CameraCaptureModal.tsx';
import { FieldRadarMap } from './FieldRadarMap.tsx';
import { PWAInstallButton } from './PWAControls.tsx';
import { QRCenterView } from './QRCenterView.tsx';

interface AdminDashboardProps {
  token: string;
  user: AuthUser;
  couriers: Courier[];
  drivers: Driver[];
  employees: Employee[];
  merchants: Merchant[];
  missions: Mission[];
  deliveries: DeliveryShipment[];
  attendance: AttendanceEntry[];
  activities: ActivityEntry[];
  settings: SystemSettings;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
  onSessionUpdated?: (token: string, user: AuthUser) => void;
}

interface TrackTimelineEvent {
  timestamp: string;
  title: string;
  detail: string;
  badge: 'created' | 'assigned' | 'progress' | 'completed' | 'warehouse' | 'delivery' | 'exception';
}

interface TrackHistoryResponse {
  query: string;
  missions: Mission[];
  deliveries: DeliveryShipment[];
  timeline: TrackTimelineEvent[];
}

interface NavModuleDef {
  id: EmployeePermission;
  num: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ALL_MODULES: NavModuleDef[] = [
  { id: 'qr_center', num: '1', label: 'مركز تنزيل QR', icon: QrCode },
  { id: 'pickup_orders', num: '2', label: 'أوامر البيك أب', icon: Truck },
  { id: 'pickups_returns', num: '3', label: 'السحب والمرتجعات', icon: RotateCcw },
  { id: 'deliveries', num: '4', label: 'شحنات التسليم', icon: PackageCheck },
  { id: 'field_radar', num: '5', label: 'الرادار الميداني', icon: Radio },
  { id: 'route_nav', num: '6', label: 'ملاحة خط السير', icon: Navigation },
  { id: 'warehouse', num: '7', label: 'تنزيل المخزن', icon: Warehouse },
  { id: 'warehouse_stock', num: '7ب', label: 'مخزن الشحنات', icon: Package },
  { id: 'attendance', num: '8', label: 'سجل الحضور الشهري', icon: UserCheck },
  { id: 'archive_ops', num: '9', label: 'الأرشيف (العمليات)', icon: Archive },
  { id: 'archive_cloud', num: '10', label: 'الأرشيف (السحابة والصور)', icon: Cloud },
  { id: 'system_logs', num: '11', label: 'سجل النظام والأنشطة', icon: Activity },
  { id: 'fleet_merchants', num: '12', label: 'المناديب والتجار', icon: Users },
  { id: 'diagnostics', num: '13', label: 'فحص النظام الشامل', icon: CheckCircle2 },
  { id: 'users_mgmt', num: '14', label: 'إدارة المستخدمين', icon: Users },
  { id: 'settings', num: '15', label: 'ضبط المصنع والإعدادات', icon: Settings },
];

type CameraTaskState =
  | { kind: 'pickup_scan' }
  | { kind: 'delivery_scan'; onScanned: (data: ScannedWaybill & { imageBase64: string }) => void }
  | { kind: 'mission_media'; id: string }
  | { kind: 'warehouse_shelve'; id: string }
  | { kind: 'global_track_scan' };

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  token,
  user,
  couriers,
  drivers,
  employees,
  merchants,
  missions,
  deliveries,
  attendance,
  activities,
  settings,
  onRefresh,
  onLogout,
  onSessionUpdated,
}) => {
  const allowedModules = useMemo(() => {
    if (user.role === 'admin') return ALL_MODULES;
    const perms = user.permissions ?? [];
    const filtered = ALL_MODULES.filter(
      (m) => perms.includes(m.id) || (m.id === 'warehouse_stock' && perms.includes('warehouse')),
    );
    return filtered.length > 0 ? filtered : [ALL_MODULES[1]];
  }, [user]);

  const [activeModule, setActiveModule] = useState<EmployeePermission>(() => {
    if (user.role === 'admin') return 'pickup_orders';
    const perms = user.permissions ?? [];
    if (perms.includes('pickup_orders')) return 'pickup_orders';
    return perms[0] ?? 'pickup_orders';
  });

  const resolvedModule = allowedModules.some((m) => m.id === activeModule)
    ? activeModule
    : allowedModules[0].id;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [radarSelectedCourierId, setRadarSelectedCourierId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Universal Tracking Number Search Engine state
  const [globalTrackQuery, setGlobalTrackQuery] = useState('');
  const [globalTrackSearching, setGlobalTrackSearching] = useState(false);
  const [trackHistoryResult, setTrackHistoryResult] = useState<TrackHistoryResponse | null>(null);

  // Dispatch ("ارمي عنوان / سحب شحنة / مرتجع") Form State
  const [courierId, setCourierId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [missionType, setMissionType] = useState<MissionType>('pickup');
  const [merchantName, setMerchantName] = useState('');
  const [merchantPhone, setMerchantPhone] = useState('');
  const [address, setAddress] = useState('');
  const [locationUrl, setLocationUrl] = useState('');
  const [locatingGps, setLocatingGps] = useState(false);
  const [expectedCount, setExpectedCount] = useState(String(settings.defaultExpectedCount || 8));
  const [notes, setNotes] = useState('');
  const [dispatchWaybillPhoto, setDispatchWaybillPhoto] = useState<string | null>(null);
  const [pulledShipments, setPulledShipments] = useState<
    Array<{
      trackingNumber: string;
      customerName: string;
      address: string;
      codAmount: number;
      scannedByAi?: boolean;
    }>
  >([]);
  const [pullTracking, setPullTracking] = useState('');
  const [pullCustomer, setPullCustomer] = useState('');
  const [pullCod, setPullCod] = useState('0');
  const [isDispatching, setIsDispatching] = useState(false);

  // Camera & AI Scanning State
  const [cameraTask, setCameraTask] = useState<CameraTaskState | null>(null);
  const [cameraBusy, setCameraBusy] = useState(false);

  // Warehouse Shelving Confirmation Modal (with captured photo & rack)
  const [pendingShelve, setPendingShelve] = useState<{
    mission: Mission;
    photoBase64: string;
    rack: string;
  } | null>(null);
  const [isShelvingConfirm, setIsShelvingConfirm] = useState(false);

  // Mission Inspection & Lightbox State
  const [selectedMission, setSelectedMission] = useState<Mission | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [punchingAttendance, setPunchingAttendance] = useState(false);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(
      () => {
        setToast((curr) => (curr?.text === text ? null : curr));
      },
      type === 'error' ? 7500 : 4500,
    );
  }, []);

  const executeTrackHistorySearch = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      if (code.length < 2) {
        showToast('error', 'أدخل رقم التراك أو البوليصة للبحث الشامل (حرفان على الأقل).');
        return;
      }
      setGlobalTrackSearching(true);
      try {
        const res = await apiRequest<TrackHistoryResponse>(
          `/api/admin/track-history/${encodeURIComponent(code)}`,
          { token },
        );
        setTrackHistoryResult(res);
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'لم يتم العثور على سجل لهذا التراك.');
      } finally {
        setGlobalTrackSearching(false);
      }
    },
    [token, showToast],
  );

  const activeCouriers = useMemo(() => couriers.filter((c) => c.isActive), [couriers]);
  const activeDrivers = useMemo(() => drivers.filter((d) => d.isActive), [drivers]);

  const effectiveCourierId =
    courierId && activeCouriers.some((c) => c.id === courierId)
      ? courierId
      : courierId === '__unassigned__'
      ? '__unassigned__'
      : activeCouriers[0]?.id ?? '__unassigned__';

  const filteredMissions = useMemo(() => {
    const activeOnly = missions.filter((m) => !m.archived);
    if (!searchQuery.trim()) return activeOnly;
    const q = searchQuery.trim().toLowerCase();
    return activeOnly.filter(
      (m) =>
        m.missionCode.toLowerCase().includes(q) ||
        m.merchantName.toLowerCase().includes(q) ||
        m.address.toLowerCase().includes(q) ||
        m.courierName.toLowerCase().includes(q) ||
        m.shipments.some((s) => s.trackingNumber.toLowerCase().includes(q)),
    );
  }, [missions, searchQuery]);

  const unassignedPendingCount = useMemo(
    () => missions.filter((m) => m.status === 'pending' && !m.courierId).length,
    [missions],
  );

  const colPending = useMemo(
    () => filteredMissions.filter((m) => m.status === 'pending' || m.status === 'assigned'),
    [filteredMissions],
  );
  const colProgress = useMemo(
    () => filteredMissions.filter((m) => m.status === 'en_route' || m.status === 'arrived'),
    [filteredMissions],
  );
  const colPicked = useMemo(
    () => filteredMissions.filter((m) => m.status === 'completed'),
    [filteredMissions],
  );
  const colHub = useMemo(
    () =>
      filteredMissions.filter(
        (m) => m.status === 'delivered_to_hub' || m.status === 'warehouse_stocked',
      ),
    [filteredMissions],
  );
  const colExceptions = useMemo(
    () =>
      filteredMissions.filter((m) =>
        ['cancelled', 'merchant_not_ready', 'postponed'].includes(m.status),
      ),
    [filteredMissions],
  );

  const myLastAttendance = useMemo(
    () => attendance.find((a) => a.userId === user.id) ?? null,
    [attendance, user.id],
  );

  const handleQuickAttendance = async () => {
    setPunchingAttendance(true);
    const nextAction = myLastAttendance?.action === 'check_in' ? 'check_out' : 'check_in';
    try {
      await apiRequest('/api/attendance', {
        method: 'POST',
        token,
        body: { action: nextAction, notes: 'تسجيل سريع من لوحة التشغيل' },
      });
      await onRefresh();
      showToast('success', nextAction === 'check_in' ? 'تم تسجيل الحضور بنجاح 🟢' : 'تم تسجيل الانصراف 🔴');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر تسجيل الحضور.');
    } finally {
      setPunchingAttendance(false);
    }
  };

  const handleCaptureDispatchGps = () => {
    if (!navigator.geolocation) {
      showToast('error', 'المتصفح لا يدعم تحديد الموقع الجغرافي GPS.');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setLocationUrl(`https://maps.google.com/?q=${lat},${lng}`);
        setLocatingGps(false);
        showToast('success', 'تم التقاط إحداثيات GPS وإدراج رابط الخريطة بنجاح 📍');
      },
      () => {
        setLocatingGps(false);
        showToast('error', 'تعذر تحديد الموقع الحالي، تأكد من تفعيل صلاحية GPS بالمتصفح.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleAddPulledShipment = () => {
    const trk = pullTracking.trim().toUpperCase();
    if (!trk) {
      showToast('error', 'أدخل رقم التراك / البوليصة أولاً لإضافته لقائمة السحب.');
      return;
    }
    setPulledShipments((prev) => [
      ...prev,
      {
        trackingNumber: trk,
        customerName: pullCustomer.trim() || merchantName.trim() || 'عميل سحب',
        address: address.trim() || 'حسب موقع السحب',
        codAmount: Number(pullCod) || 0,
        scannedByAi: false,
      },
    ]);
    setPullTracking('');
    setPullCustomer('');
    setPullCod('0');
  };

  const handleDispatchMission = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsDispatching(true);
    const targetCourier = effectiveCourierId === '__unassigned__' ? null : effectiveCourierId;
    const matchedMerchant = merchants.find((m) => m.fullName === merchantName.trim());

    const combinedShipments = [...pulledShipments];
    if (pullTracking.trim()) {
      combinedShipments.push({
        trackingNumber: pullTracking.trim().toUpperCase(),
        customerName: pullCustomer.trim() || merchantName.trim() || 'عميل سحب',
        address: address.trim() || 'حسب موقع السحب',
        codAmount: Number(pullCod) || 0,
        scannedByAi: false,
      });
    }

    try {
      const res = await apiRequest<{ mission: Mission }>('/api/admin/missions', {
        method: 'POST',
        token,
        body: {
          courierId: targetCourier,
          driverId: targetCourier && driverId ? driverId : null,
          merchantId: matchedMerchant?.id ?? null,
          trackCode: matchedMerchant?.trackAccountCode ?? undefined,
          missionType,
          merchantName,
          merchantPhone,
          address,
          locationUrl: locationUrl.trim() || undefined,
          expectedCount: Math.max(Number(expectedCount) || 1, combinedShipments.length || 1),
          notes: notes || settings.dispatchNoteTemplate || '',
          shipments: combinedShipments.length > 0 ? combinedShipments : undefined,
          waybillPhotosBase64: dispatchWaybillPhoto ? [dispatchWaybillPhoto] : undefined,
        },
      });
      setMerchantName('');
      setMerchantPhone('');
      setAddress('');
      setLocationUrl('');
      setDriverId('');
      setExpectedCount(String(settings.defaultExpectedCount || 8));
      setNotes('');
      setDispatchWaybillPhoto(null);
      setPulledShipments([]);
      setPullTracking('');
      setPullCustomer('');
      setPullCod('0');
      await onRefresh();
      const typeWord = getMissionTypeLabel(missionType, settings);
      showToast(
        'success',
        res.mission.courierName
          ? `تم إرسال ${typeWord} (${res.mission.missionCode}) إلى هاتف ${res.mission.courierName}${res.mission.driverName ? ` برفقة السائق ${res.mission.driverName}` : ''} 🚀`
          : `تمت إضافة ${typeWord} (${res.mission.missionCode}) في قائمة الانتظار 📥`,
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر إرسال المهمة.');
    } finally {
      setIsDispatching(false);
    }
  };

  const handleAutoWaybillFrame = useCallback(
    async (frame: {
      dataUrl: string;
      mimeType: string;
      detectedBarcode?: string;
    }): Promise<AutoWaybillScanOutcome> => {
      const task = cameraTask;
      if (
        !task ||
        (task.kind !== 'pickup_scan' &&
          task.kind !== 'delivery_scan' &&
          task.kind !== 'global_track_scan')
      ) {
        return { added: false };
      }

      const preDetected = frame.detectedBarcode?.trim().toUpperCase();
      let scanned: ScannedWaybill | null = null;

      // Instant fast-path: if local BarcodeDetector or ZXing already decoded the code,
      // avoid blocking on Gemini Vision API!
      if (!preDetected) {
        try {
          scanned = await apiRequest<ScannedWaybill>('/api/scan-waybill', {
            method: 'POST',
            token,
            body: { imageBase64: frame.dataUrl, mimeType: frame.mimeType },
          });
        } catch {
          return {
            added: false,
            message: 'قرّب الكاميرا من البوليصة أو الباركود للسحب التلقائي...',
          };
        }
      }

      const resolvedCode = (preDetected || scanned?.trackingNumber || '').trim().toUpperCase();
      if (!resolvedCode && !scanned?.customerName) {
        return {
          added: false,
          message: 'بانتظار وضوح الباركود أو بيانات البوليصة داخل الإطار...',
        };
      }

      if (task.kind === 'global_track_scan') {
        if (!resolvedCode) {
          return { added: false, message: 'لم يتم قراءة كود تراك واضح...' };
        }
        setGlobalTrackQuery(resolvedCode);
        void executeTrackHistorySearch(resolvedCode);
        return {
          added: true,
          trackingNumber: resolvedCode,
          message: `جاري عرض السجل الكامل للتراك ${resolvedCode}...`,
        };
      }

      if (task.kind === 'pickup_scan') {
        if (scanned?.customerName && !merchantName) setMerchantName(scanned.customerName);
        if (scanned?.address && !address) setAddress(scanned.address);
        if (resolvedCode) {
          setPulledShipments((prev) => {
            if (prev.some((x) => x.trackingNumber === resolvedCode)) return prev;
            return [
              ...prev,
              {
                trackingNumber: resolvedCode,
                customerName: scanned?.customerName || merchantName || 'شحنة ممسوحة',
                address: scanned?.address || address || 'حسب عنوان المهمة',
                codAmount: scanned?.codAmount ?? 0,
                scannedByAi: true,
              },
            ];
          });
        }
        setDispatchWaybillPhoto(frame.dataUrl);
        showToast('success', `تم التقاط التراك ${resolvedCode || ''} فوراً وإرفاق الصورة بالسحابة ⚡`);
        return {
          added: true,
          trackingNumber: resolvedCode || 'WAYBILL',
          message: `تم سحب البوليصة ${resolvedCode || ''} فوراً ✅`,
        };
      }

      task.onScanned({
        trackingNumber: resolvedCode,
        customerName: scanned?.customerName || '',
        address: scanned?.address || '',
        codAmount: scanned?.codAmount ?? 0,
        imageBase64: frame.dataUrl,
      });
      showToast('success', `تم سحب بيانات التراك ${resolvedCode || ''} فوراً ⚡`);
      return {
        added: true,
        trackingNumber: resolvedCode || 'DELIVERY',
        message: `تم سحب التراك ${resolvedCode || ''} فوراً ✅`,
      };
    },
    [cameraTask, token, merchantName, address, showToast, executeTrackHistorySearch],
  );

  const handleCameraCaptured = async (result: CameraCaptureResult) => {
    const task = cameraTask;
    setCameraTask(null);
    if (!task) return;

    if (task.kind === 'warehouse_shelve') {
      const targetMission = missions.find((m) => m.id === task.id);
      if (!targetMission) return;
      setPendingShelve({
        mission: targetMission,
        photoBase64: result.dataUrl,
        rack: targetMission.warehouseRack || 'A-01',
      });
      return;
    }

    if (task.kind === 'mission_media') {
      setCameraBusy(true);
      try {
        await apiRequest(`/api/admin/missions/${task.id}/media`, {
          method: 'POST',
          token,
          body: {
            photoBase64: result.dataUrl,
            mediaType: result.conditionLabel?.includes('مخزن') ? 'warehouse_photo' : 'product_photo',
            label: result.conditionLabel || 'حالة الشحنة — تصوير يدوي من الإدارة',
          },
        });
        await onRefresh();
        showToast('success', 'تم حفظ صورة حالة الشحنة في السحابة بنجاح ☁️');
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'تعذر رفع الصورة.');
      } finally {
        setCameraBusy(false);
      }
      return;
    }
  };

  const handleConfirmWarehouseShelve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingShelve) return;
    setIsShelvingConfirm(true);
    try {
      await apiRequest(`/api/admin/missions/${pendingShelve.mission.id}/hub`, {
        method: 'PATCH',
        token,
        body: {
          status: 'warehouse_stocked',
          warehouseRack: pendingShelve.rack.trim() || 'A-01',
          warehousePhotoBase64: pendingShelve.photoBase64,
        },
      });
      await onRefresh();
      showToast(
        'success',
        `تم تسكين ${pendingShelve.mission.missionCode} على الرف (${pendingShelve.rack}) وحفظ الصورة بالسحابة 📦`,
      );
      setPendingShelve(null);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر التسكين بالمخزن.');
    } finally {
      setIsShelvingConfirm(false);
    }
  };

  const handleInlineAssignCourier = async (
    missionId: string,
    selectedCourierId: string,
    selectedDriverId?: string | null,
  ) => {
    if (!selectedCourierId) return;
    try {
      const res = await apiRequest<{ mission: Mission }>(`/api/admin/missions/${missionId}/assign`, {
        method: 'PATCH',
        token,
        body: {
          courierId: selectedCourierId,
          ...(selectedDriverId !== undefined ? { driverId: selectedDriverId } : {}),
        },
      });
      await onRefresh();
      showToast(
        'success',
        `تم إسناد (${res.mission.missionCode}) للمندوب ${res.mission.courierName}${res.mission.driverName ? ` والسائق ${res.mission.driverName}` : ''} 🚀`,
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر إسناد المندوب.');
    }
  };

  const handleDeliverToHub = async (missionId: string) => {
    try {
      await apiRequest(`/api/admin/missions/${missionId}/hub`, {
        method: 'PATCH',
        token,
        body: { status: 'delivered_to_hub' },
      });
      await onRefresh();
      showToast('success', 'تم توريد الشحنات لمخزن الهاب بنجاح 🏬');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر تحديث الحالة.');
    }
  };

  const handleDeleteMission = async (missionId: string) => {
    try {
      await apiRequest('/api/admin/missions/' + missionId, { method: 'DELETE', token });
      if (selectedMission?.id === missionId) setSelectedMission(null);
      await onRefresh();
      showToast('success', 'تم حذف المهمة بنجاح.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر حذف المهمة.');
    }
  };

  const renderKanbanCard = (p: Mission) => {
    const photoCount = p.media.filter((x) => x.type !== 'signature').length;
    const mapsHref = buildGoogleMapsDirectionsUrl({
      locationUrl: p.locationUrl,
      lat: p.lat,
      lng: p.lng,
      address: p.address,
    });
    const typeLabel = getMissionTypeLabel(p.missionType, settings);
    const typeBadgeClass =
      p.missionType === 'return'
        ? 'bg-red-500/15 text-red-400 border-red-500/30'
        : p.missionType === 'pull'
        ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
        : 'bg-amber-500/10 text-amber-300 border-amber-500/25';
    const canReassign =
      activeCouriers.length > 0 &&
      !['completed', 'delivered_to_hub', 'warehouse_stocked'].includes(p.status);

    return (
      <div
        key={p.id}
        className="bg-black p-3 rounded-xl border border-zinc-800 hover:border-amber-500/40 transition space-y-2"
      >
        <div className="flex items-center justify-between text-xs gap-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-mono font-bold text-amber-400 tabular-nums shrink-0">{p.missionCode}</span>
            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${typeBadgeClass}`}>
              {typeLabel}
            </span>
          </div>
          <span className="text-[10px] text-zinc-400 font-mono tabular-nums shrink-0">
            {p.shipments.length > 0 ? `${p.shipments.length} طرد` : `${p.expectedCount} متوقع`}
          </span>
        </div>

        <h4 className="font-bold text-xs text-white truncate">{p.merchantName}</h4>
        <div className="flex items-center justify-between gap-1.5">
          <p className="text-[11px] text-zinc-400 truncate flex-1">{p.address}</p>
          {mapsHref && (
            <a
              href={mapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] text-sky-300 hover:text-sky-200 inline-flex items-center gap-0.5 shrink-0 font-bold"
              title="فتح في خرائط جوجل (GPS)"
            >
              <MapPin className="h-3 w-3" />
              <span>خرائط جوجل</span>
            </a>
          )}
        </div>
        <div className="text-[10px] font-mono text-zinc-500 tabular-nums">
          🕒 {formatTimeArabic(p.warehouseShelvedAt || p.completedAt || p.createdAt)}
        </div>

        {p.statusReason && (
          <div className="text-[10px] text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg px-2 py-1">
            {MISSION_STATUS_LABELS[p.status]} — {p.statusReason}
            {p.postponedTo ? ` (${p.postponedTo})` : ''}
          </div>
        )}

        {(p.status === 'completed' || p.status === 'delivered_to_hub' || p.status === 'warehouse_stocked') && (
          <div className="flex items-center justify-between text-[10px] text-zinc-400 font-mono tabular-nums">
            <span className="text-emerald-400">{p.warehouseRack ? `رف ${p.warehouseRack}` : p.receiptCode}</span>
            <span className="text-amber-300">
              {formatCurrencyEGP(p.totalCod, settings.currencyLabel)} · {photoCount} صور
            </span>
          </div>
        )}

        <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-zinc-900 text-xs">
          <div className="min-w-0">
            <span className={`text-[10px] font-semibold block truncate ${p.courierId ? 'text-amber-300' : 'text-zinc-400'}`}>
              {p.courierId ? p.courierName : 'لم يسند بعد'}
            </span>
            {p.driverName && (
              <span className="text-[9px] text-sky-300 block truncate">
                🚐 {p.driverName}{p.vehiclePlate ? ` (${p.vehiclePlate})` : ''}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {canReassign && (
              <select
                value={p.courierId ?? ''}
                onChange={(e) => {
                  if (e.target.value) void handleInlineAssignCourier(p.id, e.target.value, p.driverId ?? null);
                }}
                className="bg-zinc-900 text-[10px] text-amber-300 border border-amber-500/40 rounded px-1.5 py-0.5 outline-none max-w-[85px]"
                title={p.courierId ? 'تحويل لمندوب آخر' : 'إسناد لمندوب'}
              >
                <option value="" disabled>
                  + إسناد
                </option>
                {activeCouriers.map((cr) => (
                  <option key={cr.id} value={cr.id}>
                    {cr.fullName}
                  </option>
                ))}
              </select>
            )}

            {canReassign && p.courierId && activeDrivers.length > 0 && (
              <select
                value={p.driverId ?? ''}
                onChange={(e) =>
                  void handleInlineAssignCourier(p.id, p.courierId!, e.target.value || null)
                }
                className="bg-zinc-900 text-[10px] text-sky-300 border border-sky-500/35 rounded px-1 py-0.5 outline-none max-w-[78px]"
                title="السائق المرافق (اختياري)"
              >
                <option value="">بدون سائق</option>
                {activeDrivers.map((dr) => (
                  <option key={dr.id} value={dr.id}>
                    {dr.fullName}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setSelectedMission(p)}
              className="text-[10px] bg-zinc-900 text-zinc-200 hover:text-amber-300 px-2 py-1 rounded border border-zinc-700 inline-flex items-center gap-1"
            >
              <Eye className="h-3 w-3" />
              <span>{p.media.length > 0 ? 'الصور' : 'تفاصيل'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCameraTask({ kind: 'mission_media', id: p.id })}
              className="text-[10px] bg-amber-500/10 text-amber-300 px-1.5 py-1 rounded border border-amber-500/30"
              title="تصوير وحفظ في السحابة"
            >
              <Camera className="h-3 w-3" />
            </button>

            {p.status === 'completed' && (
              <button
                type="button"
                onClick={() => void handleDeliverToHub(p.id)}
                className="text-[10px] bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 px-2 py-1 rounded border border-amber-500/40 font-bold"
              >
                توريد للمخزن
              </button>
            )}

            {!['completed', 'delivered_to_hub', 'warehouse_stocked'].includes(p.status) && (
              <button
                type="button"
                onClick={() => void handleDeleteMission(p.id)}
                className="text-zinc-500 hover:text-red-400 p-1 rounded"
                title="حذف المهمة"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const sharedPanelProps = {
    token,
    user,
    couriers,
    drivers,
    employees,
    merchants,
    missions,
    deliveries,
    attendance,
    activities,
    settings,
    onRefresh,
    onSelectMission: setSelectedMission,
    onLightbox: setLightboxUrl,
    onOpenCameraFor: (target: { kind: 'mission_media' | 'warehouse_shelve' | 'delivery_scan'; id?: string }) => {
      if (target.kind === 'mission_media' && target.id) {
        setCameraTask({ kind: 'mission_media', id: target.id });
      } else if (target.kind === 'warehouse_shelve' && target.id) {
        setCameraTask({ kind: 'warehouse_shelve', id: target.id });
      }
    },
    showToast,
    onSessionUpdated,
  };

  const inspectedMission = useMemo(
    () => (selectedMission ? missions.find((m) => m.id === selectedMission.id) ?? selectedMission : null),
    [selectedMission, missions],
  );

  return (
    <div className="min-h-screen bg-black text-zinc-100 flex flex-col antialiased">
      {/* Custom Announcement Banner controlled by Settings */}
      {settings.announcementBanner && (
        <div className="bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-500 text-black text-xs font-black px-4 py-1.5 text-center flex items-center justify-center gap-2">
          <Megaphone className="h-3.5 w-3.5 shrink-0" />
          <span>{settings.announcementBanner}</span>
        </div>
      )}

      {/* TOP NAVBAR — Black & Gold */}
      <header className="sticky top-0 z-40 bg-zinc-950/95 backdrop-blur-md border-b border-amber-500/20 text-white shadow-xl">
        <div className="max-w-[1600px] mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-amber-400"
              aria-label="القائمة الرئيسية"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 via-yellow-500 to-amber-400 flex items-center justify-center text-xl shadow-lg shadow-amber-500/20">
              {settings.companyLogoEmoji || '🚚'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-lg sm:text-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 bg-clip-text text-transparent">
                  {settings.companyName || 'FastPickup'}
                </span>
                <span className="hidden sm:inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300">
                  {user.role === 'admin' ? 'المالك الرئيسي' : user.jobTitle || 'موظف تشغيل'} · @{user.username}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 hidden sm:block">{settings.companySubtitle}</p>
            </div>
          </div>

          {/* Live Quick Stats */}
          <div className="hidden xl:flex items-center gap-4 bg-zinc-900/90 px-3.5 py-1.5 rounded-xl border border-zinc-800 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              <span className="text-zinc-400">في الانتظار:</span>
              <span className="font-bold text-amber-300 font-mono tabular-nums">{colPending.length}</span>
            </div>
            <div className="w-px h-3.5 bg-zinc-800" />
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-yellow-300" />
              <span className="text-zinc-400">قيد السحب:</span>
              <span className="font-bold text-yellow-300 font-mono tabular-nums">{colProgress.length}</span>
            </div>
            <div className="w-px h-3.5 bg-zinc-800" />
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span className="text-zinc-400">تم الاستلام والمخزن:</span>
              <span className="font-bold text-emerald-400 font-mono tabular-nums">{colPicked.length + colHub.length}</span>
            </div>
            <div className="w-px h-3.5 bg-zinc-800" />
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <span className="text-zinc-400">شحنات التسليم:</span>
              <span className="font-bold text-white font-mono tabular-nums">{deliveries.length}</span>
            </div>
          </div>

          {/* Top Right Actions: Attendance Punch + PWA Install + Logout */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={punchingAttendance}
              onClick={() => void handleQuickAttendance()}
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold min-h-[36px] transition ${
                myLastAttendance?.action === 'check_in'
                  ? 'border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20'
                  : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
              }`}
              title="تسجيل حضور أو انصراف سريع"
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>{myLastAttendance?.action === 'check_in' ? 'انصراف 🔴' : 'حضور 🟢'}</span>
            </button>

            <PWAInstallButton companyName={settings.companyName} token={token} userRole={user.role} />

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-300 hover:border-amber-500/40 hover:text-white min-h-[36px]"
              title={`تسجيل الخروج (${user.fullName})`}
            >
              <LogOut className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden md:inline">خروج</span>
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div
          className={`fixed bottom-6 left-6 z-50 max-w-md rounded-xl border px-4 py-3 text-xs font-bold shadow-2xl backdrop-blur-md flex items-center gap-2 ${
            toast.type === 'error'
              ? 'border-red-500/60 bg-red-950/95 text-red-100'
              : 'border-amber-500/40 bg-zinc-950/95 text-amber-200'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
          )}
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-zinc-400 hover:text-white p-0.5 shrink-0"
            aria-label="إغلاق التنبيه"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {cameraBusy && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-amber-500 text-black px-4 py-2 text-xs font-black shadow-xl">
          جاري معالجة الصورة وحفظها في السحابة... ⏳
        </div>
      )}

      {/* BODY LAYOUT: 15-Module Navigation Sidebar + Workspace */}
      <div className="flex-1 max-w-[1600px] w-full mx-auto flex gap-0 lg:gap-5 p-3 sm:p-5">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-64 shrink-0 flex-col rounded-2xl border border-zinc-800 bg-zinc-950 p-3 h-[calc(100vh-6.5rem)] sticky top-20 overflow-y-auto">
          <div className="px-2 pb-2 mb-2 border-b border-zinc-800 flex items-center justify-between text-[11px] text-zinc-400">
            <span className="font-bold text-amber-300">أقسام المنظومة (15)</span>
            <span className="font-mono">{allowedModules.length} متاح</span>
          </div>
          <nav className="space-y-1 flex-1">
            {allowedModules.map((mod) => {
              const Icon = mod.icon;
              const isActive = resolvedModule === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => setActiveModule(mod.id)}
                  className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold transition text-right ${
                    isActive
                      ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-black shadow-lg shadow-amber-500/10'
                      : 'text-zinc-300 hover:bg-zinc-900 hover:text-white'
                  }`}
                >
                  <span
                    className={`font-mono text-[10px] w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                      isActive ? 'bg-black/20 text-black font-black' : 'bg-zinc-900 text-amber-400 border border-zinc-800'
                    }`}
                  >
                    {mod.num}
                  </span>
                  <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-black' : 'text-amber-400'}`} />
                  <span className="truncate">{mod.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="w-72 bg-zinc-950 border-l border-zinc-800 p-4 h-full overflow-y-auto space-y-2">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <span className="font-black text-amber-400 text-sm">قائمة الأقسام (15)</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-zinc-400 hover:text-white p-1"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {allowedModules.map((mod) => {
                const Icon = mod.icon;
                const isActive = resolvedModule === mod.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => {
                      setActiveModule(mod.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold transition text-right ${
                      isActive
                        ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-black'
                        : 'text-zinc-300 hover:bg-zinc-900'
                    }`}
                  >
                    <span className="font-mono text-[10px] opacity-80">{mod.num}.</span>
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{mod.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex-1 bg-black/75" onClick={() => setMobileMenuOpen(false)} />
          </div>
        )}

        {/* Active Workspace */}
        <main className="flex-1 min-w-0 space-y-6">
          {/* Universal Tracking Number Search Engine */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void executeTrackHistorySearch(globalTrackQuery);
            }}
            className="rounded-2xl border border-amber-500/30 bg-zinc-950/95 p-3 sm:p-3.5 flex flex-wrap items-center gap-2.5 shadow-lg"
          >
            <div className="relative flex-1 min-w-[210px]">
              <Search className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-amber-400" />
              <input
                type="text"
                value={globalTrackQuery}
                onChange={(e) => setGlobalTrackQuery(e.target.value)}
                placeholder="🔍 محرك التتبع الشامل: اكتب أو امسح رقم البوليصة / التراك لعرض سجل حركتها الكامل..."
                className="w-full rounded-xl border border-zinc-800 bg-black pr-9 pl-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setCameraTask({ kind: 'global_track_scan' })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3 py-2 text-xs font-bold text-emerald-300"
              title="مسح الباركود أو QR بالكاميرا للبحث الفوري"
            >
              <ScanBarcode className="h-4 w-4" />
              <span>مسح تراك</span>
            </button>
            <button
              type="submit"
              disabled={globalTrackSearching}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 px-4 py-2 text-xs font-black text-black disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" />
              <span>{globalTrackSearching ? 'جاري البحث...' : 'تتبع السجل الكامل'}</span>
            </button>
          </form>

          {/* 1. مركز تنزيل QR */}
          {resolvedModule === 'qr_center' && (
            <QRCenterView missions={missions} deliveries={deliveries} merchants={merchants} settings={settings} />
          )}

          {/* 2. أوامر البيك أب */}
          {resolvedModule === 'pickup_orders' && (
            <div className="space-y-6">
              {/* Top 5 KPIs */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-right">
                <div className="bg-zinc-950 rounded-2xl p-4 border border-zinc-800">
                  <span className="text-xs text-zinc-400 block">إجمالي أوامر البيك أب</span>
                  <span className="text-2xl font-black text-white font-mono block mt-1 tabular-nums">
                    {missions.length}
                  </span>
                  <span className="text-[10px] text-zinc-500">إجمالي الشحنات المرسلة</span>
                </div>

                <div className="bg-zinc-950 rounded-2xl p-4 border border-zinc-800">
                  <span className="text-xs text-amber-400 block">في الانتظار (لم يُسند)</span>
                  <span className="text-2xl font-black text-amber-300 font-mono block mt-1 tabular-nums">
                    {unassignedPendingCount}
                  </span>
                  <span className="text-[10px] text-amber-400/70">يحتاج إسناد لمندوب</span>
                </div>

                <div className="bg-zinc-950 rounded-2xl p-4 border border-zinc-800">
                  <span className="text-xs text-yellow-400 block">قيد السحب الآن</span>
                  <span className="text-2xl font-black text-yellow-300 font-mono block mt-1 tabular-nums">
                    {colProgress.length}
                  </span>
                  <span className="text-[10px] text-yellow-400/70">مناديب على الطريق</span>
                </div>

                <div className="bg-zinc-950 rounded-2xl p-4 border border-zinc-800">
                  <span className="text-xs text-emerald-400 block">تم سحبها بالمركبة</span>
                  <span className="text-2xl font-black text-emerald-400 font-mono block mt-1 tabular-nums">
                    {colPicked.length}
                  </span>
                  <span className="text-[10px] text-emerald-400/70">ممسوحة وموقعة بالصور</span>
                </div>

                <div className="bg-zinc-950 rounded-2xl p-4 border border-zinc-800">
                  <span className="text-xs text-amber-300 block">بالمخزن والهاب</span>
                  <span className="text-2xl font-black text-amber-300 font-mono block mt-1 tabular-nums">
                    {colHub.length}
                  </span>
                  <span className="text-[10px] text-amber-300/70">مسكنة أو جاهزة للتوزيع</span>
                </div>
              </div>

              {/* Quick Dispatch Bar: "ارمي عنوان / سحب شحنة / مرتجع" + Owner AI Camera */}
              <div className="bg-gradient-to-r from-zinc-950 via-zinc-900 to-zinc-950 rounded-2xl p-5 border border-amber-500/30 shadow-2xl relative space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">🚀</span>
                    <div>
                      <h3 className="font-black text-sm sm:text-base text-white">
                        رمي وتوجيه أمر للمندوب ({settings.pickupLabel} / {settings.pullLabel} / {settings.returnLabel})
                      </h3>
                      <p className="text-xs text-zinc-400">
                        أضف لينك اللوكيشن أو اسحب شحنة محددة وارميها فوراً على هاتف المندوب عن بُعد
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCameraTask({ kind: 'pickup_scan' })}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/25"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>📸 كاميرا سحب وقراءة البوليصة</span>
                    </button>
                    {dispatchWaybillPhoto && (
                      <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-1 rounded-lg">
                        صورة مرفقة للسحابة ✅
                      </span>
                    )}
                  </div>
                </div>

                {/* 3 Clear Dispatch Type Buttons */}
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'pickup', icon: '📦', label: settings.pickupLabel || 'بيك أب' },
                      { id: 'pull', icon: '🔄', label: settings.pullLabel || 'سحب شحنة' },
                      { id: 'return', icon: '↩️', label: settings.returnLabel || 'مرتجع' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMissionType(opt.id)}
                      className={`rounded-xl border px-3 py-2 text-xs font-black transition flex items-center justify-center gap-1.5 ${
                        missionType === opt.id
                          ? opt.id === 'return'
                            ? 'bg-red-500 text-white border-red-400 shadow-lg shadow-red-500/20'
                            : opt.id === 'pull'
                            ? 'bg-sky-400 text-black border-sky-300 shadow-lg shadow-sky-500/20'
                            : 'bg-amber-500 text-black border-amber-400 shadow-lg shadow-amber-500/20'
                          : 'bg-black text-zinc-300 border-zinc-800 hover:border-zinc-600'
                      }`}
                    >
                      <span>{opt.icon}</span>
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => void handleDispatchMission(e)}
                  className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-right"
                >
                  <div className="md:col-span-3 space-y-1">
                    <label className="text-xs font-semibold text-zinc-300">اسم المتجر / التاجر:</label>
                    <input
                      type="text"
                      required
                      list="fp-dispatch-merchants"
                      value={merchantName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMerchantName(val);
                        const found = merchants.find((m) => m.fullName === val);
                        if (found) {
                          if (found.phone) setMerchantPhone(found.phone);
                          if (found.address) setAddress(found.address);
                        }
                      }}
                      placeholder="مثال: براند النور فاشن"
                      className="w-full bg-black border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-500 min-h-[38px]"
                    />
                    <datalist id="fp-dispatch-merchants">
                      {merchants.map((m) => (
                        <option key={m.id} value={m.fullName} />
                      ))}
                    </datalist>
                  </div>

                  <div className="md:col-span-2 space-y-1">
                    <label className="text-xs font-semibold text-zinc-300">رقم الهاتف:</label>
                    <input
                      type="tel"
                      dir="ltr"
                      value={merchantPhone}
                      onChange={(e) => setMerchantPhone(e.target.value)}
                      placeholder="01012345678"
                      className="w-full bg-black border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white font-mono outline-none focus:border-amber-500 min-h-[38px]"
                    />
                  </div>

                  <div className="md:col-span-3 space-y-1">
                    <label className="text-xs font-semibold text-zinc-300">العنوان بالتفصيل:</label>
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="شارع عباس العقاد عمارة 15 الدور 2"
                      className="w-full bg-black border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-500 min-h-[38px]"
                    />
                  </div>

                  <div className="md:col-span-1 space-y-1">
                    <label className="text-xs font-semibold text-zinc-300">الطرود:</label>
                    <input
                      type="number"
                      min={1}
                      required
                      dir="ltr"
                      value={expectedCount}
                      onChange={(e) => setExpectedCount(e.target.value)}
                      className="w-full bg-black border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white font-mono outline-none focus:border-amber-500 min-h-[38px]"
                    />
                  </div>

                  <div className="md:col-span-3 space-y-1">
                    <label className="text-xs font-semibold text-zinc-300">إسناد ورمي للمندوب:</label>
                    <select
                      value={effectiveCourierId}
                      onChange={(e) => setCourierId(e.target.value)}
                      className="w-full bg-black border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white outline-none focus:border-amber-500 min-h-[38px]"
                    >
                      {activeCouriers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.fullName} {c.vehiclePlate ? `(${c.vehiclePlate})` : ''}
                        </option>
                      ))}
                      <option value="__unassigned__">بدون إسناد (في الانتظار)</option>
                    </select>
                  </div>

                  {/* Driver (optional) + Location Link + Notes Row */}
                  <div className="md:col-span-4 space-y-1">
                    <label className="text-xs font-semibold text-sky-300">
                      السائق المرافق معه (اختياري):
                    </label>
                    <select
                      disabled={effectiveCourierId === '__unassigned__'}
                      value={driverId}
                      onChange={(e) => setDriverId(e.target.value)}
                      className="w-full bg-black border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-sky-300 outline-none focus:border-amber-500 min-h-[38px] disabled:opacity-45"
                    >
                      <option value="">بدون سائق مرافق (اختياري)</option>
                      {activeDrivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          🚐 {d.fullName}{d.vehiclePlate ? ` (${d.vehiclePlate})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-4 space-y-1">
                    <label className="text-xs font-semibold text-amber-300 flex items-center gap-1">
                      <Link2 className="h-3.5 w-3.5" />
                      <span>لينك اللوكيشن (Google Maps URL — اختياري):</span>
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        dir="ltr"
                        value={locationUrl}
                        onChange={(e) => setLocationUrl(e.target.value)}
                        placeholder="https://maps.app.goo.gl/... أو 30.044,31.235"
                        className="flex-1 bg-black border border-zinc-700 rounded-xl px-3 py-2 text-xs font-mono text-sky-300 outline-none focus:border-amber-500 min-h-[38px]"
                      />
                      <button
                        type="button"
                        disabled={locatingGps}
                        onClick={handleCaptureDispatchGps}
                        className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25 shrink-0 inline-flex items-center gap-1"
                        title="التقاط موقعي الحالي عبر GPS"
                      >
                        <LocateFixed className="h-3.5 w-3.5" />
                        <span>{locatingGps ? '...' : 'GPS'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="md:col-span-4 space-y-1">
                    <label className="text-xs font-semibold text-zinc-300">ملاحظات للمندوب:</label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={settings.dispatchNoteTemplate || 'ملاحظات إضافية للمندوب (اختياري)...'}
                      className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 outline-none focus:border-amber-500 min-h-[38px]"
                    />
                  </div>

                  {/* Pull & Attach Specific Shipments onto Courier */}
                  <div className="md:col-span-12 rounded-xl border border-zinc-800 bg-black/70 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-sky-300">
                        🔄 سحب وإرفاق شحنة / تراك محدد لرميه على المندوب (اختياري):
                      </span>
                      {pulledShipments.length > 0 && (
                        <span className="text-[11px] font-mono text-emerald-400">
                          {pulledShipments.length} شحنة مرفقة جاهزة للإرسال
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        dir="ltr"
                        value={pullTracking}
                        onChange={(e) => setPullTracking(e.target.value)}
                        placeholder="رقم البوليصة / التراك (FP-1234)"
                        className="sm:col-span-4 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-mono text-white outline-none focus:border-sky-400"
                      />
                      <input
                        type="text"
                        value={pullCustomer}
                        onChange={(e) => setPullCustomer(e.target.value)}
                        placeholder="اسم العميل (اختياري)"
                        className="sm:col-span-4 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white outline-none focus:border-sky-400"
                      />
                      <input
                        type="number"
                        min={0}
                        dir="ltr"
                        value={pullCod}
                        onChange={(e) => setPullCod(e.target.value)}
                        placeholder={`التحصيل (${settings.currencyLabel || 'ج.م'})`}
                        className="sm:col-span-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-mono text-amber-300 outline-none focus:border-sky-400"
                      />
                      <button
                        type="button"
                        onClick={handleAddPulledShipment}
                        className="sm:col-span-2 rounded-xl border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 px-3 py-2 text-xs font-bold text-sky-300 inline-flex items-center justify-center gap-1"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>إرفاق للقائمة</span>
                      </button>
                    </div>

                    {pulledShipments.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {pulledShipments.map((ps, idx) => (
                          <span
                            key={`${ps.trackingNumber}-${idx}`}
                            className="inline-flex items-center gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] text-sky-200 font-mono"
                          >
                            <span>{ps.trackingNumber}</span>
                            <span className="text-zinc-400 font-sans">({ps.customerName})</span>
                            {ps.codAmount > 0 && (
                              <span className="text-emerald-300">
                                {formatCurrencyEGP(ps.codAmount, settings.currencyLabel)}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setPulledShipments((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-red-400 hover:text-red-300"
                              title="حذف الشحنة المرفقة"
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-12">
                    <button
                      type="submit"
                      disabled={isDispatching}
                      className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-400 hover:from-amber-400 hover:to-yellow-400 text-black font-black text-xs shadow-lg shadow-amber-500/20 transition disabled:opacity-50 min-h-[40px]"
                    >
                      {isDispatching
                        ? 'جاري الإرسال...'
                        : `إرسال ${getMissionTypeLabel(missionType, settings)} للمندوب الآن على هاتفه 🚀`}
                    </button>
                  </div>
                </form>
              </div>

              {/* Search Filter */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-bold text-zinc-300">
                  متابعة حركة السحب المباشرة (Kanban)
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="بحث بالكود، التاجر، المندوب، أو البوليصة..."
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 pr-9 pl-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* 4-Column Kanban Pipeline */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-right">
                <div className="bg-zinc-950/90 rounded-2xl p-4 border border-zinc-800 flex flex-col space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
                    <span className="text-xs font-bold text-amber-300">في الانتظار ومسند 📥</span>
                    <span className="text-xs font-mono bg-zinc-900 px-2 py-0.5 rounded text-amber-300 border border-zinc-800 tabular-nums">
                      {colPending.length}
                    </span>
                  </div>
                  <div className="space-y-3 flex-1 overflow-y-auto max-h-[500px]">
                    {colPending.length > 0
                      ? colPending.map(renderKanbanCard)
                      : <div className="text-xs text-zinc-500 text-center py-6">لا توجد شحنات</div>}
                  </div>
                </div>

                <div className="bg-zinc-950/90 rounded-2xl p-4 border border-zinc-800 flex flex-col space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
                    <span className="text-xs font-bold text-yellow-300">في الطريق وعند التاجر 📍</span>
                    <span className="text-xs font-mono bg-zinc-900 px-2 py-0.5 rounded text-yellow-300 border border-zinc-800 tabular-nums">
                      {colProgress.length}
                    </span>
                  </div>
                  <div className="space-y-3 flex-1 overflow-y-auto max-h-[500px]">
                    {colProgress.length > 0
                      ? colProgress.map(renderKanbanCard)
                      : <div className="text-xs text-zinc-500 text-center py-6">لا توجد شحنات</div>}
                  </div>
                </div>

                <div className="bg-zinc-950/90 rounded-2xl p-4 border border-zinc-800 flex flex-col space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
                    <span className="text-xs font-bold text-emerald-300">تم السحب بالمركبة ✅</span>
                    <span className="text-xs font-mono bg-zinc-900 px-2 py-0.5 rounded text-emerald-300 border border-zinc-800 tabular-nums">
                      {colPicked.length}
                    </span>
                  </div>
                  <div className="space-y-3 flex-1 overflow-y-auto max-h-[500px]">
                    {colPicked.length > 0
                      ? colPicked.map(renderKanbanCard)
                      : <div className="text-xs text-zinc-500 text-center py-6">لا توجد شحنات</div>}
                  </div>
                </div>

                <div className="bg-zinc-950/90 rounded-2xl p-4 border border-zinc-800 flex flex-col space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
                    <span className="text-xs font-bold text-amber-400">المخزن والهاب 🏬</span>
                    <span className="text-xs font-mono bg-zinc-900 px-2 py-0.5 rounded text-amber-400 border border-zinc-800 tabular-nums">
                      {colHub.length}
                    </span>
                  </div>
                  <div className="space-y-3 flex-1 overflow-y-auto max-h-[500px]">
                    {colHub.length > 0
                      ? colHub.map(renderKanbanCard)
                      : <div className="text-xs text-zinc-500 text-center py-6">لا توجد شحنات</div>}
                  </div>
                </div>
              </div>

              {/* Exceptions Row: Cancelled / Merchant Not Ready / Postponed */}
              {colExceptions.length > 0 && (
                <section className="rounded-2xl border border-red-500/25 bg-zinc-950 p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                    <span className="text-xs font-black text-red-300">
                      تنبيهات السحب: كنسل / التاجر غير جاهز / مؤجل ({colExceptions.length})
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {colExceptions.map(renderKanbanCard)}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* 3. السحب والمرتجعات */}
          {resolvedModule === 'pickups_returns' && <PickupsReturnsPanel {...sharedPanelProps} />}

          {/* 4. شحنات التسليم */}
          {resolvedModule === 'deliveries' && (
            <DeliveriesPanel
              {...sharedPanelProps}
              onScanDeliveryCamera={(onScanned) => setCameraTask({ kind: 'delivery_scan', onScanned })}
            />
          )}

          {/* 5. الرادار الميداني */}
          {resolvedModule === 'field_radar' && (
            <FieldRadarMap
              couriers={couriers}
              missions={missions}
              deliveries={deliveries}
              selectedCourierId={radarSelectedCourierId}
              onSelectCourier={(id) => setRadarSelectedCourierId(id)}
            />
          )}

          {/* 6. ملاحة خط السير */}
          {resolvedModule === 'route_nav' && <RouteNavigationPanel {...sharedPanelProps} />}

          {/* 7. تنزيل المخزن */}
          {resolvedModule === 'warehouse' && <WarehousePanel {...sharedPanelProps} />}

          {/* 7ب. مخزن الشحنات */}
          {resolvedModule === 'warehouse_stock' && <WarehouseStockPanel {...sharedPanelProps} />}

          {/* 8. سجل الحضور الشهري */}
          {resolvedModule === 'attendance' && <AttendancePanel {...sharedPanelProps} />}

          {/* 9. الأرشيف (العمليات) */}
          {resolvedModule === 'archive_ops' && <ArchiveOpsPanel {...sharedPanelProps} />}

          {/* 10. الأرشيف (السحابة والصور) */}
          {resolvedModule === 'archive_cloud' && <CloudMediaArchivePanel {...sharedPanelProps} />}

          {/* 11. سجل النظام والأنشطة */}
          {resolvedModule === 'system_logs' && <SystemLogsPanel {...sharedPanelProps} />}

          {/* 12. المناديب والتجار */}
          {resolvedModule === 'fleet_merchants' && (
            <FleetMerchantsPanel
              {...sharedPanelProps}
              onOpenCourierMobile={() => setActiveModule('route_nav')}
            />
          )}

          {/* 13. فحص النظام الشامل */}
          {resolvedModule === 'diagnostics' && <DiagnosticsPanel token={token} showToast={showToast} />}

          {/* 14. إدارة المستخدمين */}
          {resolvedModule === 'users_mgmt' && <UsersManagementPanel {...sharedPanelProps} />}

          {/* 15. ضبط المصنع والإعدادات */}
          {resolvedModule === 'settings' && <SettingsFactoryPanel {...sharedPanelProps} />}
        </main>
      </div>

      {/* Camera Capture Modal (Auto Waybill Scanner for pickups/deliveries/track search vs Manual Condition Photo) */}
      <CameraCaptureModal
        isOpen={Boolean(cameraTask)}
        mode={
          cameraTask?.kind === 'global_track_scan' ||
          ((cameraTask?.kind === 'pickup_scan' || cameraTask?.kind === 'delivery_scan') &&
            settings.allowAutoWaybillCamera !== false)
            ? 'auto_waybill'
            : 'manual'
        }
        singleShotAuto={
          cameraTask?.kind === 'global_track_scan' ||
          ((cameraTask?.kind === 'pickup_scan' || cameraTask?.kind === 'delivery_scan') &&
            settings.allowAutoWaybillCamera !== false)
        }
        conditionOptions={
          cameraTask?.kind === 'mission_media' || cameraTask?.kind === 'warehouse_shelve'
            ? settings.shipmentConditions.length > 0
              ? settings.shipmentConditions
              : [
                  'حالة الشحنة: سليمة ومغلّفة ✅',
                  'فحص وتسكين بالمخزن 📦',
                  'ملاحظة / تلف بالتغليف ⚠️',
                ]
            : undefined
        }
        onAutoWaybillFrame={
          cameraTask?.kind === 'pickup_scan' ||
          cameraTask?.kind === 'delivery_scan' ||
          cameraTask?.kind === 'global_track_scan'
            ? handleAutoWaybillFrame
            : undefined
        }
        title={
          cameraTask?.kind === 'global_track_scan'
            ? 'مسح رقم التراك أو البوليصة للبحث الفوري'
            : cameraTask?.kind === 'warehouse_shelve'
            ? 'تصوير حالة الشحنة وتسكينها بالمخزن (يدوي)'
            : cameraTask?.kind === 'mission_media'
            ? 'تصوير حالة الشحنة وحفظها بالسحابة (يدوي)'
            : 'سحب التراك والبوليصة تلقائياً'
        }
        subtitle={
          cameraTask?.kind === 'global_track_scan'
            ? 'وجّه الكاميرا نحو الباركود أو كود QR لعرض تاريخ الشحنة بالكامل فوراً'
            : cameraTask?.kind === 'pickup_scan' || cameraTask?.kind === 'delivery_scan'
            ? 'وجّه الكاميرا نحو البوليصة أو الباركود ليتم سحب التراك والبيانات فوراً'
            : 'التقط صورة يدوية واضحة لحالة الشحنة مع تحديد الوصف المناسب'
        }
        onClose={() => setCameraTask(null)}
        onCapture={(res) => void handleCameraCaptured(res)}
      />

      {/* Warehouse Shelving Confirmation Modal */}
      {pendingShelve && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleConfirmWarehouseShelve(e)}
            className="w-full max-w-sm rounded-2xl border border-amber-500/30 bg-zinc-950 p-5 space-y-4 text-right"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
              <h3 className="text-sm font-black text-white">تأكيد التسكين على رف المخزن</h3>
              <button
                type="button"
                onClick={() => setPendingShelve(null)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={pendingShelve.photoBase64}
              alt="صورة الاستلام بالمخزن"
              className="w-full h-40 object-cover rounded-xl border border-zinc-800"
            />
            <div className="text-xs text-zinc-300">
              المهمة: <b className="font-mono text-amber-400">{pendingShelve.mission.missionCode}</b> —{' '}
              {pendingShelve.mission.merchantName}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-amber-300 block">رقم رف المخزن / الزون:</label>
              <input
                type="text"
                required
                list="fp-warehouse-zones"
                value={pendingShelve.rack}
                onChange={(e) =>
                  setPendingShelve((curr) => (curr ? { ...curr, rack: e.target.value } : null))
                }
                placeholder="مثال: A-01"
                className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2 text-xs font-mono text-white outline-none focus:border-amber-500"
              />
              <datalist id="fp-warehouse-zones">
                {settings.warehouseZones.map((z) => (
                  <option key={z} value={z} />
                ))}
              </datalist>
            </div>
            <button
              type="submit"
              disabled={isShelvingConfirm}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-black text-xs"
            >
              {isShelvingConfirm ? 'جاري التسكين والحفظ...' : 'تأكيد التسكين وحفظ الصورة بالسحابة 📦'}
            </button>
          </form>
        </div>
      )}

      {/* Mission Inspection Modal (Waybills, Product Photos, Warehouse Photos, Signature) */}
      {inspectedMission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-amber-500/30 bg-zinc-950 shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-800 bg-zinc-950/95 px-5 py-4 backdrop-blur-md">
              <div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono font-bold text-amber-400">{inspectedMission.missionCode}</span>
                  <span className="text-zinc-600">·</span>
                  <span className="text-zinc-300">
                    {getMissionTypeLabel(inspectedMission.missionType, settings)}
                  </span>
                  {inspectedMission.receiptCode && (
                    <>
                      <span className="text-zinc-600">·</span>
                      <span className="font-mono font-bold text-emerald-400">
                        {inspectedMission.receiptCode}
                      </span>
                    </>
                  )}
                  {inspectedMission.warehouseRack && (
                    <>
                      <span className="text-zinc-600">·</span>
                      <span className="font-mono font-bold text-amber-300">
                        رف {inspectedMission.warehouseRack}
                      </span>
                    </>
                  )}
                </div>
                <h3 className="text-base font-black text-white mt-0.5">{inspectedMission.merchantName}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMission(null)}
                className="text-zinc-400 hover:text-white p-1.5"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 space-y-5 text-right">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-zinc-800 bg-black p-3.5 space-y-1.5">
                  <div className="text-zinc-500">العنوان والهاتف</div>
                  <div className="font-bold text-white">{inspectedMission.address}</div>
                  {buildGoogleMapsDirectionsUrl({
                    locationUrl: inspectedMission.locationUrl,
                    lat: inspectedMission.lat,
                    lng: inspectedMission.lng,
                    address: inspectedMission.address,
                  }) && (
                    <a
                      href={
                        buildGoogleMapsDirectionsUrl({
                          locationUrl: inspectedMission.locationUrl,
                          lat: inspectedMission.lat,
                          lng: inspectedMission.lng,
                          address: inspectedMission.address,
                        })!
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 text-[11px] font-bold text-sky-300 hover:bg-sky-500/20"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>فتح في خرائط جوجل (GPS)</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {inspectedMission.merchantPhone && (
                    <div className="font-mono text-amber-400" dir="ltr">
                      {inspectedMission.merchantPhone}
                    </div>
                  )}
                  {inspectedMission.notes && (
                    <div className="text-zinc-400 pt-1">ملاحظات: {inspectedMission.notes}</div>
                  )}
                </div>
                <div className="rounded-xl border border-zinc-800 bg-black p-3.5 space-y-1.5">
                  <div className="text-zinc-500">المندوب والسائق والحالة والمواعيد</div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-amber-300">{inspectedMission.courierName || 'لم يُسند'}</span>
                    {activeCouriers.length > 0 &&
                      !['completed', 'delivered_to_hub', 'warehouse_stocked'].includes(inspectedMission.status) && (
                        <select
                          value={inspectedMission.courierId ?? ''}
                          onChange={(e) => {
                            if (e.target.value)
                              void handleInlineAssignCourier(
                                inspectedMission.id,
                                e.target.value,
                                inspectedMission.driverId ?? null,
                              );
                          }}
                          className="rounded-lg border border-amber-500/30 bg-zinc-900 px-2 py-1 text-[11px] text-amber-300 outline-none"
                        >
                          <option value="" disabled>
                            توجيه لمندوب...
                          </option>
                          {activeCouriers.map((cr) => (
                            <option key={cr.id} value={cr.id}>
                              {cr.fullName}
                            </option>
                          ))}
                        </select>
                      )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sky-300">
                      السائق المرافق:{' '}
                      <b>
                        {inspectedMission.driverName
                          ? `${inspectedMission.driverName}${inspectedMission.vehiclePlate ? ` (${inspectedMission.vehiclePlate})` : ''}`
                          : 'بدون سائق مرافق'}
                      </b>
                    </span>
                    {activeDrivers.length > 0 &&
                      inspectedMission.courierId &&
                      !['completed', 'delivered_to_hub', 'warehouse_stocked'].includes(inspectedMission.status) && (
                        <select
                          value={inspectedMission.driverId ?? ''}
                          onChange={(e) =>
                            void handleInlineAssignCourier(
                              inspectedMission.id,
                              inspectedMission.courierId!,
                              e.target.value || null,
                            )
                          }
                          className="rounded-lg border border-sky-500/30 bg-zinc-900 px-2 py-1 text-[11px] text-sky-300 outline-none"
                        >
                          <option value="">بدون سائق مرافق (اختياري)</option>
                          {activeDrivers.map((dr) => (
                            <option key={dr.id} value={dr.id}>
                              🚐 {dr.fullName}{dr.vehiclePlate ? ` (${dr.vehiclePlate})` : ''}
                            </option>
                          ))}
                        </select>
                      )}
                  </div>
                  <div className="text-zinc-300">{MISSION_STATUS_LABELS[inspectedMission.status]}</div>
                  {inspectedMission.statusReason && (
                    <div className="text-red-300">السبب: {inspectedMission.statusReason}</div>
                  )}
                  <div className="text-zinc-400 tabular-nums font-mono">
                    الإرسال: {formatTimeArabic(inspectedMission.createdAt)}
                  </div>
                  {inspectedMission.completedAt && (
                    <div className="text-emerald-400 tabular-nums font-mono">
                      الاستلام: {formatTimeArabic(inspectedMission.completedAt)}
                    </div>
                  )}
                  {inspectedMission.warehouseShelvedAt && (
                    <div className="text-amber-300 tabular-nums font-mono">
                      دخول المخزن: {formatTimeArabic(inspectedMission.warehouseShelvedAt)}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white">
                    الشحنات المسجلة ({inspectedMission.shipments.length})
                  </span>
                  <span className="font-mono font-bold text-amber-400 tabular-nums">
                    الإجمالي: {formatCurrencyEGP(inspectedMission.totalCod, settings.currencyLabel)}
                  </span>
                </div>
                {inspectedMission.shipments.length === 0 ? (
                  <div className="rounded-xl border border-zinc-800 bg-black p-4 text-xs text-zinc-500 text-center">
                    لم يتم مسح شحنات بعد.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-black">
                    <table className="w-full text-right text-xs">
                      <thead className="border-b border-zinc-800 text-zinc-400">
                        <tr>
                          <th className="px-3 py-2.5">رقم البوليصة</th>
                          <th className="px-3 py-2.5">العميل</th>
                          <th className="px-3 py-2.5">العنوان</th>
                          <th className="px-3 py-2.5 text-left">المبلغ (COD)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-900">
                        {inspectedMission.shipments.map((s) => (
                          <tr key={s.id}>
                            <td className="px-3 py-2.5 font-mono font-bold text-amber-400 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1">
                                {s.trackingNumber}
                                {s.scannedByAi && <Sparkles className="h-3 w-3 text-yellow-300" />}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 font-semibold text-white whitespace-nowrap">
                              {s.customerName}
                            </td>
                            <td className="px-3 py-2.5 text-zinc-300 max-w-xs truncate">{s.address}</td>
                            <td className="px-3 py-2.5 font-mono font-bold text-emerald-400 text-left tabular-nums whitespace-nowrap">
                              {formatCurrencyEGP(s.codAmount, settings.currencyLabel)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {inspectedMission.media.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <Camera className="h-4 w-4 text-amber-400" />
                      <span>صور البوالص والمنتجات والمخزن</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {inspectedMission.media
                        .filter((m) => m.type !== 'signature')
                        .map((photo) => (
                          <button
                            key={photo.id}
                            type="button"
                            onClick={() => setLightboxUrl(photo.url)}
                            className="relative aspect-square overflow-hidden rounded-xl border border-zinc-800 bg-black"
                          >
                            <img
                              src={photo.url}
                              alt={photo.label || 'صورة سحابية'}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover hover:scale-105 transition"
                            />
                            <span className="absolute bottom-1 right-1 bg-black/80 text-amber-300 text-[9px] font-bold px-1.5 py-0.5 rounded">
                              {photo.type === 'waybill_photo'
                                ? 'بوليصة'
                                : photo.type === 'warehouse_photo'
                                ? 'مخزن'
                                : 'منتج'}
                            </span>
                          </button>
                        ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-bold text-white">توقيع التاجر باللمس</div>
                    {inspectedMission.media
                      .filter((m) => m.type === 'signature')
                      .map((sig) => (
                        <div
                          key={sig.id}
                          className="rounded-xl border border-zinc-800 bg-white p-3 flex items-center justify-center"
                        >
                          <img
                            src={sig.url}
                            alt="توقيع التاجر"
                            referrerPolicy="no-referrer"
                            className="max-h-36 w-auto object-contain"
                          />
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Universal Tracking History Timeline Modal */}
      {trackHistoryResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-amber-500/40 bg-zinc-950 shadow-2xl text-right">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-800 bg-zinc-950/95 px-5 py-4 backdrop-blur-md">
              <div>
                <div className="text-[11px] font-bold text-amber-400 flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  <span>السجل الزمني الكامل لتتبع الشحنة</span>
                </div>
                <h3 className="text-base font-black text-white font-mono mt-0.5">
                  {trackHistoryResult.query}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTrackHistoryResult(null)}
                className="text-zinc-400 hover:text-white p-1.5"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Matched Deliveries & Missions Summary Cards */}
              {trackHistoryResult.missions.map((m) => {
                const mapsHref = buildGoogleMapsDirectionsUrl({
                  locationUrl: m.locationUrl,
                  lat: m.lat,
                  lng: m.lng,
                  address: m.address,
                });
                return (
                  <div
                    key={m.id}
                    className="rounded-xl border border-amber-500/30 bg-black p-4 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-black text-amber-400">
                        {m.missionCode} · {getMissionTypeLabel(m.missionType, settings)}
                      </span>
                      <span className="rounded-lg bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-0.5 font-bold text-emerald-300">
                        {MISSION_STATUS_LABELS[m.status]}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-zinc-300">
                      <div>التاجر: <b className="text-white">{m.merchantName}</b></div>
                      <div>المندوب: <b className="text-amber-300">{m.courierName || 'لم يُسند'}</b></div>
                      {m.driverName && (
                        <div>
                          السائق المرافق:{' '}
                          <b className="text-sky-300">
                            {m.driverName}{m.vehiclePlate ? ` (${m.vehiclePlate})` : ''}
                          </b>
                        </div>
                      )}
                      {m.warehouseRack && (
                        <div>رف المخزن: <b className="text-emerald-400 font-mono">{m.warehouseRack}</b></div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-900">
                      <span className="text-zinc-400">{m.address}</span>
                      {mapsHref && (
                        <a
                          href={mapsHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-300 hover:text-sky-200"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          <span>فتح في خرائط جوجل (GPS)</span>
                        </a>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-3 text-[11px] font-mono text-zinc-400">
                      <span>الإنشاء: {formatTimeArabic(m.createdAt)}</span>
                      {m.completedAt && <span className="text-emerald-400">الاستلام: {formatTimeArabic(m.completedAt)}</span>}
                      {m.warehouseShelvedAt && (
                        <span className="text-amber-300">دخول المخزن: {formatTimeArabic(m.warehouseShelvedAt)}</span>
                      )}
                    </div>
                  </div>
                );
              })}

              {trackHistoryResult.deliveries.map((d) => {
                const mapsHref = buildGoogleMapsDirectionsUrl({
                  lat: d.lat,
                  lng: d.lng,
                  address: d.address,
                });
                return (
                  <div
                    key={d.id}
                    className="rounded-xl border border-sky-500/30 bg-black p-4 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-black text-sky-300">
                        شحنة تسليم · {d.trackingNumber}
                      </span>
                      <span className="font-mono font-bold text-emerald-400">
                        {formatCurrencyEGP(d.codAmount, settings.currencyLabel)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-zinc-300">
                      <div>العميل: <b className="text-white">{d.customerName}</b></div>
                      <div>التاجر: <b>{d.merchantName}</b></div>
                      <div>المندوب: <b className="text-amber-300">{d.courierName || 'غير مسند'}</b></div>
                      {d.driverName && (
                        <div>
                          السائق المرافق:{' '}
                          <b className="text-sky-300">
                            {d.driverName}{d.vehiclePlate ? ` (${d.vehiclePlate})` : ''}
                          </b>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-900">
                      <span className="text-zinc-400">{d.address}</span>
                      {mapsHref && (
                        <a
                          href={mapsHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-300 hover:text-sky-200"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          <span>فتح في خرائط جوجل (GPS)</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Chronological Timeline */}
              <div className="space-y-2">
                <h4 className="text-xs font-black text-white">خط الزمن الكامل للحركات:</h4>
                <div className="space-y-2 border-r-2 border-amber-500/40 pr-4">
                  {trackHistoryResult.timeline.map((ev, idx) => (
                    <div
                      key={`${ev.timestamp}-${idx}`}
                      className="rounded-xl border border-zinc-800 bg-black p-3 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-amber-300">{ev.title}</span>
                        <span className="font-mono text-[11px] text-zinc-400">
                          {formatTimeArabic(ev.timestamp)}
                        </span>
                      </div>
                      <p className="text-zinc-300 leading-relaxed">{ev.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 left-4 flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900 text-white border border-zinc-700"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="معاينة الصورة"
            referrerPolicy="no-referrer"
            className="max-h-[88vh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
};
