import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Archive,
  Camera,
  CheckCircle2,
  ClipboardCopy,
  Cloud,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  KeyRound,
  Lock,
  MapPin,
  Navigation,
  PackageCheck,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Store,
  Trash2,
  Truck,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  Warehouse,
} from 'lucide-react';
import {
  apiRequest,
  buildGoogleMapsDirectionsUrl,
  formatCurrencyEGP,
  formatTimeArabic,
  getMissionTypeLabel,
  safeHttpUrl,
} from '../lib/api.ts';
import {
  downloadDeliveryImportTemplate,
  exportMonthlyAttendanceToExcel,
  exportPickupsToExcel,
  exportWarehouseStockToExcel,
  parseShipmentsExcelFile,
  type AttendanceDetailExportRow,
  type MonthlyAttendanceSummaryRow,
  type WarehouseStockRow,
} from '../lib/excel.ts';
import type {
  ActivityEntry,
  AttendanceEntry,
  AuthUser,
  Courier,
  DeliveryShipment,
  DeliveryStatus,
  DiagnosticsReport,
  Driver,
  Employee,
  EmployeePermission,
  Merchant,
  Mission,
  MissionStatus,
  MissionType,
  ScannedWaybill,
  SystemSettings,
} from '../types.ts';
import { CourierMobileView } from './CourierMobileView.tsx';
import { CourierRouteMap } from './CourierRouteMap.tsx';

export const PERMISSION_LABELS: Array<{ key: EmployeePermission; label: string }> = [
  { key: 'qr_center', label: '1. مركز تنزيل QR' },
  { key: 'pickup_orders', label: '2. أوامر البيك أب' },
  { key: 'pickups_returns', label: '3. السحب والمرتجعات' },
  { key: 'deliveries', label: '4. شحنات التسليم' },
  { key: 'field_radar', label: '5. الرادار الميداني' },
  { key: 'route_nav', label: '6. ملاحة خط السير' },
  { key: 'warehouse', label: '7. تنزيل المخزن' },
  { key: 'warehouse_stock', label: 'مخزن الشحنات (الجرد)' },
  { key: 'attendance', label: '8. سجل الحضور الشهري' },
  { key: 'archive_ops', label: '9. الأرشيف (العمليات)' },
  { key: 'archive_cloud', label: '10. الأرشيف (السحابة والصور)' },
  { key: 'system_logs', label: '11. سجل النظام والأنشطة' },
  { key: 'fleet_merchants', label: '12. المناديب والتجار' },
  { key: 'diagnostics', label: '13. فحص النظام الشامل' },
  { key: 'users_mgmt', label: '14. إدارة المستخدمين' },
  { key: 'settings', label: '15. ضبط المصنع والإعدادات' },
];

export const MISSION_STATUS_LABELS: Record<MissionStatus, string> = {
  pending: 'في الانتظار',
  assigned: 'مسند للمندوب',
  en_route: 'في الطريق للتاجر',
  arrived: 'عند مقر التاجر',
  completed: 'تم السحب ✅',
  delivered_to_hub: 'وصل الهاب 🏬',
  warehouse_stocked: 'تم التسكين بالمخزن 📦',
  cancelled: 'ملغي / كنسل ❌',
  merchant_not_ready: 'التاجر غير جاهز ⏳',
  postponed: 'مؤجل 📅',
};

const DELIVERY_STATUS_LABELS: Record<DeliveryStatus, string> = {
  pending: 'في الانتظار',
  assigned: 'مسند للمندوب',
  out_for_delivery: 'خرج للتسليم',
  delivered: 'تم التسليم ✅',
  returned: 'مرتجع تسليم ↩️',
  postponed: 'مؤجل 📅',
  cancelled: 'ملغي ❌',
};

interface SharedPanelProps {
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
  onSelectMission: (m: Mission) => void;
  onLightbox: (url: string) => void;
  onOpenCameraFor: (target: { kind: 'mission_media' | 'warehouse_shelve' | 'delivery_scan'; id?: string }) => void;
  showToast: (type: 'success' | 'error', text: string) => void;
  onSessionUpdated?: (token: string, user: AuthUser) => void;
}

/* 3. السحب والمرتجعات */
export const PickupsReturnsPanel: React.FC<SharedPanelProps> = ({
  token,
  couriers,
  drivers,
  missions,
  settings,
  onRefresh,
  onSelectMission,
  onOpenCameraFor,
  showToast,
}) => {
  const [filter, setFilter] = useState<'all' | 'pickup' | 'pull' | 'return' | 'exceptions'>('all');

  const items = useMemo(() => {
    return missions.filter((m) => {
      if (filter === 'pickup') return m.missionType === 'pickup';
      if (filter === 'pull') return m.missionType === 'pull';
      if (filter === 'return') return m.missionType === 'return';
      if (filter === 'exceptions') return ['cancelled', 'merchant_not_ready', 'postponed'].includes(m.status);
      return true;
    });
  }, [missions, filter]);

  const activeCouriers = useMemo(() => couriers.filter((c) => c.isActive), [couriers]);
  const activeDrivers = useMemo(() => drivers.filter((d) => d.isActive), [drivers]);

  const handleAssign = async (missionId: string, courierId: string, driverId?: string | null) => {
    if (!courierId) return;
    try {
      await apiRequest(`/api/admin/missions/${missionId}/assign`, {
        method: 'PATCH',
        token,
        body: {
          courierId,
          ...(driverId !== undefined ? { driverId } : {}),
        },
      });
      await onRefresh();
      showToast('success', 'تم تحديث إسناد المندوب والسائق للمهمة بنجاح 🚀');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر الإسناد.');
    }
  };

  const handleExportExcel = () => {
    if (items.length === 0) {
      showToast('error', 'لا توجد عمليات في هذا التصنيف لتصديرها.');
      return;
    }
    exportPickupsToExcel(items, settings, MISSION_STATUS_LABELS);
    showToast('success', 'تم تصدير سجل البيك أب والسحب والمرتجعات إلى ملف إكسيل (.xlsx) 📊');
  };

  return (
    <div className="space-y-4 text-right">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white">السحب والمرتجعات والبيك أب</h2>
          <p className="text-xs text-zinc-400">متابعة كل عمليات البيك أب والسحب والمرتجعات والتأجيل وإلغاءات التجار</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3.5 py-2 text-xs font-black text-emerald-300"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>📊 تصدير إكسيل (.xlsx)</span>
          </button>
          <div className="flex flex-wrap gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs">
            {[
              { id: 'all', label: `الكل (${missions.length})` },
              { id: 'pickup', label: settings.pickupLabel || 'بيك أب' },
              { id: 'pull', label: settings.pullLabel || 'سحب شحنة' },
              { id: 'return', label: settings.returnLabel || 'مرتجع' },
              { id: 'exceptions', label: 'كنسل / غير جاهز / تأجيل' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id as typeof filter)}
                className={`px-3 py-1.5 rounded-lg font-bold transition ${
                  filter === tab.id ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-950">
        <table className="w-full text-right text-xs">
          <thead className="border-b border-zinc-800 text-zinc-400 bg-black">
            <tr>
              <th className="px-4 py-3">الكود والتاريخ</th>
              <th className="px-4 py-3">النوع</th>
              <th className="px-4 py-3">التاجر والعنوان و GPS</th>
              <th className="px-4 py-3">المندوب / السائق المرافق</th>
              <th className="px-4 py-3">الحالة والسبب</th>
              <th className="px-4 py-3">الطرود / COD</th>
              <th className="px-4 py-3">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-900">
            {items.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-zinc-500">
                  لا توجد عمليات مطابقة لهذا التصنيف
                </td>
              </tr>
            ) : (
              items.map((m) => {
                const mapsHref = buildGoogleMapsDirectionsUrl({
                  locationUrl: m.locationUrl,
                  lat: m.lat,
                  lng: m.lng,
                  address: m.address,
                });
                const isDone = ['completed', 'delivered_to_hub', 'warehouse_stocked'].includes(m.status);
                return (
                  <tr key={m.id} className="hover:bg-zinc-900/40">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-mono font-bold text-amber-400">{m.missionCode}</div>
                      <div className="text-[10px] font-mono text-zinc-400 mt-0.5">
                        {formatTimeArabic(m.completedAt || m.createdAt)}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`font-bold ${
                          m.missionType === 'return'
                            ? 'text-red-400'
                            : m.missionType === 'pull'
                            ? 'text-sky-300'
                            : 'text-amber-300'
                        }`}
                      >
                        {getMissionTypeLabel(m.missionType, settings)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-white">{m.merchantName}</div>
                      <div className="text-[11px] text-zinc-400 max-w-xs truncate">{m.address}</div>
                      {mapsHref && (
                        <a
                          href={mapsHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-300 hover:text-sky-200 mt-0.5"
                        >
                          <MapPin className="h-3 w-3" />
                          <span>فتح في خرائط جوجل (GPS)</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {isDone || activeCouriers.length === 0 ? (
                        <div className="space-y-0.5">
                          <span className="text-amber-300 font-semibold block">{m.courierName || '—'}</span>
                          {m.driverName && (
                            <span className="text-[10px] text-sky-300 block">
                              السائق: {m.driverName}{m.vehiclePlate ? ` (${m.vehiclePlate})` : ''}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1 min-w-[155px]">
                          <select
                            value={m.courierId ?? ''}
                            onChange={(e) => void handleAssign(m.id, e.target.value, m.driverId ?? null)}
                            className="bg-black border border-amber-500/40 text-amber-300 rounded-lg px-2 py-1 text-[11px]"
                          >
                            <option value="" disabled>
                              + إسناد لمندوب
                            </option>
                            {activeCouriers.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.fullName}
                              </option>
                            ))}
                          </select>
                          <select
                            disabled={!m.courierId}
                            value={m.driverId ?? ''}
                            onChange={(e) => {
                              if (m.courierId) void handleAssign(m.id, m.courierId, e.target.value || null);
                            }}
                            className="bg-black border border-zinc-700 text-sky-300 rounded-lg px-2 py-1 text-[10px] disabled:opacity-40"
                            title="السائق المرافق (اختياري)"
                          >
                            <option value="">بدون سائق مرافق (اختياري)</option>
                            {activeDrivers.map((d) => (
                              <option key={d.id} value={d.id}>
                                🚐 {d.fullName}{d.vehiclePlate ? ` (${d.vehiclePlate})` : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-zinc-200">{MISSION_STATUS_LABELS[m.status]}</div>
                      {m.statusReason && (
                        <div className="text-[10px] text-red-300">
                          {m.statusReason} {m.postponedTo ? `(${m.postponedTo})` : ''}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono whitespace-nowrap">
                      <div className="text-white">{m.shipments.length || m.expectedCount} طرد</div>
                      <div className="text-emerald-400">
                        {formatCurrencyEGP(m.totalCod, settings.currencyLabel)}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectMission(m)}
                          className="rounded-lg border border-zinc-700 bg-black px-2.5 py-1 text-[11px] font-bold text-zinc-200 hover:border-amber-500"
                        >
                          <Eye className="h-3 w-3 inline ml-1" />
                          تفاصيل
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenCameraFor({ kind: 'mission_media', id: m.id })}
                          className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-300"
                          title="تصوير بالكاميرا وحفظ في السحابة"
                        >
                          <Camera className="h-3 w-3 inline ml-1" />
                          كاميرا
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* 4. شحنات التسليم */
export const DeliveriesPanel: React.FC<SharedPanelProps & {
  onScanDeliveryCamera: (onScanned: (data: ScannedWaybill & { imageBase64: string }) => void) => void;
}> = ({ token, couriers, drivers, merchants, deliveries, settings, onRefresh, showToast, onScanDeliveryCamera }) => {
  const [trackingNumber, setTrackingNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [address, setAddress] = useState('');
  const [codAmount, setCodAmount] = useState('0');
  const [courierId, setCourierId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [merchantName, setMerchantName] = useState('');
  const [waybillPhoto, setWaybillPhoto] = useState<string | undefined>(undefined);
  const [creating, setCreating] = useState(false);
  const [importingExcel, setImportingExcel] = useState(false);
  const excelInputRef = useRef<HTMLInputElement | null>(null);

  const [pullTarget, setPullTarget] = useState<{
    delivery: DeliveryShipment;
    courierId: string;
    driverId: string;
    missionType: MissionType;
    locationUrl: string;
  } | null>(null);
  const [pullSubmitting, setPullSubmitting] = useState(false);

  const activeCouriers = useMemo(() => couriers.filter((c) => c.isActive), [couriers]);
  const activeDrivers = useMemo(() => drivers.filter((d) => d.isActive), [drivers]);

  const handleImportExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportingExcel(true);
    try {
      const { rows, skippedRows } = await parseShipmentsExcelFile(file);
      if (rows.length === 0) {
        showToast('error', 'لم يتم العثور على صفوف صالحة تحتوي على اسم العميل والعنوان في الملف.');
        return;
      }
      const res = await apiRequest<{ createdCount: number; skippedCount: number }>(
        '/api/admin/deliveries/bulk',
        {
          method: 'POST',
          token,
          body: { rows },
        },
      );
      await onRefresh();
      const totalSkipped = skippedRows + (res.skippedCount || 0);
      showToast(
        'success',
        `تم استيراد ${res.createdCount} شحنة تسليم من الإكسيل بنجاح ✅${
          totalSkipped > 0 ? ` (تم تخطي ${totalSkipped} صف ناقص)` : ''
        }`,
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر قراءة أو استيراد ملف الإكسيل.');
    } finally {
      setImportingExcel(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const matchedMerchant = merchants.find((m) => m.fullName === merchantName);
      await apiRequest('/api/admin/deliveries', {
        method: 'POST',
        token,
        body: {
          trackingNumber,
          customerName,
          customerPhone,
          address,
          codAmount: Number(codAmount) || 0,
          courierId: courierId || null,
          driverId: courierId && driverId ? driverId : null,
          merchantId: matchedMerchant?.id || null,
          merchantName: merchantName || 'تاجر عام',
          waybillPhotoBase64: waybillPhoto,
        },
      });
      setTrackingNumber('');
      setCustomerName('');
      setCustomerPhone('');
      setAddress('');
      setCodAmount('0');
      setDriverId('');
      setWaybillPhoto(undefined);
      await onRefresh();
      showToast('success', 'تمت إضافة شحنة التسليم وإرسالها بنجاح 🚚');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر إضافة الشحنة.');
    } finally {
      setCreating(false);
    }
  };

  const handleStatusChange = async (id: string, status: DeliveryStatus) => {
    try {
      await apiRequest(`/api/deliveries/${id}`, {
        method: 'PATCH',
        token,
        body: { status },
      });
      await onRefresh();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر التحديث.');
    }
  };

  const handleAssignCourier = async (id: string, newCourierId: string, newDriverId?: string | null) => {
    try {
      await apiRequest(`/api/deliveries/${id}`, {
        method: 'PATCH',
        token,
        body: {
          courierId: newCourierId || null,
          ...(newDriverId !== undefined ? { driverId: newCourierId ? newDriverId : null } : {}),
        },
      });
      await onRefresh();
      showToast('success', 'تم تحديث إسناد المندوب والسائق لشحنة التسليم.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر الإسناد.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/admin/deliveries/${id}`, { method: 'DELETE', token });
      await onRefresh();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر الحذف.');
    }
  };

  const handleConfirmPullDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pullTarget) return;
    setPullSubmitting(true);
    try {
      const d = pullTarget.delivery;
      const res = await apiRequest<{ mission: Mission }>('/api/admin/missions', {
        method: 'POST',
        token,
        body: {
          courierId: pullTarget.courierId || null,
          driverId: pullTarget.courierId && pullTarget.driverId ? pullTarget.driverId : null,
          merchantId: d.merchantId ?? null,
          missionType: pullTarget.missionType,
          merchantName: d.merchantName || d.customerName,
          merchantPhone: d.customerPhone || '',
          address: d.address,
          locationUrl: pullTarget.locationUrl.trim() || undefined,
          expectedCount: 1,
          notes: `أمر ${getMissionTypeLabel(pullTarget.missionType, settings)} للشحنة ${d.trackingNumber}`,
          shipments: [
            {
              trackingNumber: d.trackingNumber,
              customerName: d.customerName,
              address: d.address,
              codAmount: d.codAmount,
              scannedByAi: false,
            },
          ],
        },
      });
      setPullTarget(null);
      await onRefresh();
      showToast(
        'success',
        `تم سحب الشحنة (${d.trackingNumber}) وإرسالها (${res.mission.missionCode}) إلى ${res.mission.courierName || 'الانتظار'}${res.mission.driverName ? ` برفقة ${res.mission.driverName}` : ''} 🚀`,
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر إرسال أمر السحب.');
    } finally {
      setPullSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 text-right">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white">شحنات التسليم</h2>
          <p className="text-xs text-zinc-400">إدارة شحنات التسليم للعملاء مع استيراد الإكسيل (.xlsx) وقراءة البوليصة بالكاميرا</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            onChange={(e) => void handleImportExcelFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => {
              downloadDeliveryImportTemplate();
              showToast('success', 'تم تنزيل نموذج الإكسيل الفارغ جاهز للتعبئة 📥');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 hover:border-amber-500/50 px-3 py-2 text-xs font-bold text-zinc-200"
          >
            <Download className="h-3.5 w-3.5 text-amber-400" />
            <span>📥 تحميل نموذج إكسيل</span>
          </button>
          <button
            type="button"
            disabled={importingExcel}
            onClick={() => excelInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3.5 py-2 text-xs font-black text-emerald-300 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{importingExcel ? 'جاري استيراد الشحنات...' : '📤 استيراد شحنات من إكسيل (.xlsx)'}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onScanDeliveryCamera((data) => {
                setTrackingNumber(data.trackingNumber);
                setCustomerName(data.customerName);
                setAddress(data.address);
                setCodAmount(String(data.codAmount));
                setWaybillPhoto(data.imageBase64);
              })
            }
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 px-4 py-2 text-xs font-black text-black"
          >
            <Camera className="h-4 w-4" />
            <span>📸 قراءة بوليصة بالكاميرا</span>
          </button>
        </div>
      </div>

      <form onSubmit={(e) => void handleCreate(e)} className="rounded-2xl border border-amber-500/25 bg-zinc-950 p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-2 space-y-1">
          <label className="text-xs font-semibold text-zinc-300">رقم البوليصة:</label>
          <input
            type="text"
            dir="ltr"
            value={trackingNumber}
            onChange={(e) => setTrackingNumber(e.target.value)}
            placeholder="تلقائي أو امسح"
            className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-white outline-none focus:border-amber-500"
          />
        </div>
        <div className="md:col-span-2 space-y-1">
          <label className="text-xs font-semibold text-zinc-300">اسم العميل:</label>
          <input
            type="text"
            required
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="العميل المستلم"
            className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
          />
        </div>
        <div className="md:col-span-2 space-y-1">
          <label className="text-xs font-semibold text-zinc-300">هاتف العميل:</label>
          <input
            type="tel"
            dir="ltr"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            placeholder="010..."
            className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-white outline-none focus:border-amber-500"
          />
        </div>
        <div className="md:col-span-3 space-y-1">
          <label className="text-xs font-semibold text-zinc-300">العنوان:</label>
          <input
            type="text"
            required
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="عنوان التسليم بالتفصيل"
            className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
          />
        </div>
        <div className="md:col-span-1 space-y-1">
          <label className="text-xs font-semibold text-zinc-300">COD:</label>
          <input
            type="number"
            min={0}
            dir="ltr"
            value={codAmount}
            onChange={(e) => setCodAmount(e.target.value)}
            className="w-full rounded-xl border border-zinc-800 bg-black px-2.5 py-2 text-xs font-mono text-white outline-none focus:border-amber-500"
          />
        </div>
        <div className="md:col-span-2 space-y-1">
          <label className="text-xs font-semibold text-zinc-300">المندوب:</label>
          <select
            value={courierId}
            onChange={(e) => setCourierId(e.target.value)}
            className="w-full rounded-xl border border-zinc-800 bg-black px-2.5 py-2 text-xs text-white outline-none focus:border-amber-500"
          >
            <option value="">في الانتظار</option>
            {activeCouriers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.fullName}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3 space-y-1">
          <label className="text-xs font-semibold text-zinc-300">السائق المرافق (اختياري):</label>
          <select
            disabled={!courierId}
            value={driverId}
            onChange={(e) => setDriverId(e.target.value)}
            className="w-full rounded-xl border border-zinc-800 bg-black px-2.5 py-2 text-xs text-sky-300 outline-none focus:border-amber-500 disabled:opacity-45"
          >
            <option value="">بدون سائق مرافق (اختياري)</option>
            {activeDrivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.fullName}{d.vehiclePlate ? ` (${d.vehiclePlate})` : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3 space-y-1">
          <label className="text-xs font-semibold text-zinc-300">التاجر / المرسل:</label>
          <input
            type="text"
            list="fp-merchants-list"
            value={merchantName}
            onChange={(e) => setMerchantName(e.target.value)}
            placeholder="اسم المتجر"
            className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
          />
          <datalist id="fp-merchants-list">
            {merchants.map((m) => (
              <option key={m.id} value={m.fullName} />
            ))}
          </datalist>
        </div>
        <div className="md:col-span-6">
          <button
            type="submit"
            disabled={creating}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-black text-xs"
          >
            {creating ? 'جاري الإضافة...' : 'إضافة شحنة التسليم وإرسالها للمندوب 🚚'}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-950">
        <table className="w-full text-right text-xs">
          <thead className="border-b border-zinc-800 text-zinc-400 bg-black">
            <tr>
              <th className="px-4 py-3">البوليصة</th>
              <th className="px-4 py-3">العميل</th>
              <th className="px-4 py-3">العنوان</th>
              <th className="px-4 py-3">المندوب / السائق</th>
              <th className="px-4 py-3">الحالة</th>
              <th className="px-4 py-3">COD</th>
              <th className="px-4 py-3">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-900">
            {deliveries.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-zinc-500">
                  لا توجد شحنات تسليم مسجلة بعد
                </td>
              </tr>
            ) : (
              deliveries.map((d) => {
                const mapsHref = buildGoogleMapsDirectionsUrl({
                  lat: d.lat,
                  lng: d.lng,
                  address: d.address,
                });
                return (
                <tr key={d.id}>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="font-mono font-bold text-amber-400">{d.trackingNumber}</div>
                    <div className="text-[10px] font-mono text-zinc-400 mt-0.5">{formatTimeArabic(d.createdAt)}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-bold text-white">{d.customerName}</div>
                    <div className="text-[11px] font-mono text-zinc-400">{d.customerPhone}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-zinc-300 max-w-xs truncate">{d.address}</div>
                    {mapsHref && (
                      <a
                        href={mapsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-300 hover:text-sky-200 mt-0.5"
                      >
                        <MapPin className="h-3 w-3" />
                        <span>خرائط جوجل (GPS)</span>
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1 min-w-[150px]">
                      <select
                        value={d.courierId ?? ''}
                        onChange={(e) => void handleAssignCourier(d.id, e.target.value, d.driverId ?? null)}
                        className="bg-black border border-zinc-700 rounded-lg px-2 py-1 text-[11px] text-amber-300"
                      >
                        <option value="">غير مسند</option>
                        {activeCouriers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.fullName}
                          </option>
                        ))}
                      </select>
                      <select
                        disabled={!d.courierId}
                        value={d.driverId ?? ''}
                        onChange={(e) => void handleAssignCourier(d.id, d.courierId || '', e.target.value || null)}
                        className="bg-black border border-zinc-800 rounded-lg px-2 py-1 text-[10px] text-sky-300 disabled:opacity-40"
                        title="السائق المرافق (اختياري)"
                      >
                        <option value="">بدون سائق مرافق (اختياري)</option>
                        {activeDrivers.map((dr) => (
                          <option key={dr.id} value={dr.id}>
                            🚐 {dr.fullName}{dr.vehiclePlate ? ` (${dr.vehiclePlate})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={d.status}
                      onChange={(e) => void handleStatusChange(d.id, e.target.value as DeliveryStatus)}
                      className="bg-black border border-zinc-700 rounded-lg px-2 py-1 text-[11px] text-emerald-300 font-bold"
                    >
                      {(Object.keys(DELIVERY_STATUS_LABELS) as DeliveryStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {DELIVERY_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 font-mono text-amber-300 font-bold whitespace-nowrap">
                    {formatCurrencyEGP(d.codAmount, settings.currencyLabel)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setPullTarget({
                            delivery: d,
                            courierId: d.courierId || activeCouriers[0]?.id || '',
                            driverId: d.driverId || '',
                            missionType: 'pull',
                            locationUrl: '',
                          })
                        }
                        className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-2 py-1 text-[11px] font-bold text-sky-300 hover:bg-sky-500/20"
                        title="سحب هذه الشحنة ورميها على مندوب"
                      >
                        🔄 رمي سحب
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(d.id)}
                        className="text-zinc-500 hover:text-red-400 p-1"
                        title="حذف"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Quick Pull/Return Dispatch Modal for Existing Delivery */}
      {pullTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleConfirmPullDelivery(e)}
            className="w-full max-w-md rounded-2xl border border-sky-500/35 bg-zinc-950 p-5 space-y-4 text-right shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
              <h3 className="text-sm font-black text-sky-300">
                🔄 سحب الشحنة ورميها على المندوب ({pullTarget.delivery.trackingNumber})
              </h3>
              <button
                type="button"
                onClick={() => setPullTarget(null)}
                className="text-zinc-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-black p-3 text-xs space-y-1">
              <div className="font-bold text-white">{pullTarget.delivery.customerName}</div>
              <div className="text-zinc-400">{pullTarget.delivery.address}</div>
            </div>
            <div className="space-y-2 text-xs">
              <div className="space-y-1">
                <label className="text-zinc-300 font-semibold block">نوع الأمر:</label>
                <select
                  value={pullTarget.missionType}
                  onChange={(e) =>
                    setPullTarget((curr) =>
                      curr ? { ...curr, missionType: e.target.value as MissionType } : null,
                    )
                  }
                  className="w-full rounded-xl border border-zinc-700 bg-black px-2.5 py-2 text-amber-300 font-bold"
                >
                  <option value="pull">{settings.pullLabel || 'سحب شحنة'}</option>
                  <option value="return">{settings.returnLabel || 'مرتجع'}</option>
                  <option value="pickup">{settings.pickupLabel || 'بيك أب'}</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-zinc-300 font-semibold block">المندوب المستلم:</label>
                  <select
                    value={pullTarget.courierId}
                    onChange={(e) =>
                      setPullTarget((curr) => (curr ? { ...curr, courierId: e.target.value } : null))
                    }
                    className="w-full rounded-xl border border-zinc-700 bg-black px-2.5 py-2 text-white"
                  >
                    <option value="">قائمة الانتظار (بدون إسناد)</option>
                    {activeCouriers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-zinc-300 font-semibold block">السائق المرافق معه (اختياري):</label>
                  <select
                    disabled={!pullTarget.courierId}
                    value={pullTarget.driverId}
                    onChange={(e) =>
                      setPullTarget((curr) => (curr ? { ...curr, driverId: e.target.value } : null))
                    }
                    className="w-full rounded-xl border border-zinc-700 bg-black px-2.5 py-2 text-sky-300 disabled:opacity-45"
                  >
                    <option value="">بدون سائق مرافق</option>
                    {activeDrivers.map((dr) => (
                      <option key={dr.id} value={dr.id}>
                        {dr.fullName}{dr.vehiclePlate ? ` (${dr.vehiclePlate})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <div className="space-y-1 text-xs">
              <label className="text-zinc-300 font-semibold block">لينك اللوكيشن (اختياري):</label>
              <input
                type="text"
                dir="ltr"
                value={pullTarget.locationUrl}
                onChange={(e) =>
                  setPullTarget((curr) => (curr ? { ...curr, locationUrl: e.target.value } : null))
                }
                placeholder="https://maps.app.goo.gl/... أو 30.044,31.235"
                className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2 font-mono text-sky-300"
              />
            </div>
            <button
              type="submit"
              disabled={pullSubmitting}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-sky-400 to-amber-400 text-black font-black text-xs"
            >
              {pullSubmitting ? 'جاري الإرسال...' : 'إرسال أمر السحب على هاتف المندوب 🚀'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

/* 6. ملاحة خط السير */
export const RouteNavigationPanel: React.FC<SharedPanelProps> = ({
  token,
  user,
  couriers,
  drivers,
  missions,
  deliveries,
  settings,
  onRefresh,
}) => {
  const [selectedId, setSelectedId] = useState(couriers[0]?.id ?? '');
  const [focusedStopId, setFocusedStopId] = useState<string | null>(null);
  const activeCourier = couriers.find((c) => c.id === selectedId) ?? couriers[0] ?? null;
  const courierMissions = useMemo(
    () => (activeCourier ? missions.filter((m) => m.courierId === activeCourier.id && !m.archived) : []),
    [missions, activeCourier],
  );
  const courierDeliveries = useMemo(
    () => (activeCourier ? deliveries.filter((d) => d.courierId === activeCourier.id && !d.archived) : []),
    [deliveries, activeCourier],
  );

  return (
    <div className="space-y-4 text-right">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Navigation className="h-5 w-5 text-amber-400" />
            <span>ملاحة خط السير GPS ومعاينة الهاتف</span>
          </h2>
          <p className="text-xs text-zinc-400">
            تخطيط المسار الفعلي عبر خرائط جوجل ومتابعة إشارة GPS الحية للمندوب لحظياً
          </p>
        </div>
        {couriers.length > 0 && (
          <select
            value={activeCourier?.id ?? ''}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setFocusedStopId(null);
            }}
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-bold text-amber-300"
          >
            {couriers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.fullName} — {c.vehiclePlate} ({c.zone || 'عام'}) {c.gpsActive ? '🛰️ GPS' : ''}
              </option>
            ))}
          </select>
        )}
      </div>

      {!activeCourier ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-10 text-center text-xs text-zinc-500">
          أضف مناديب أولاً من إدارة المستخدمين لتفعيل ملاحة خط السير
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-4">
            <CourierRouteMap
              courierName={activeCourier.fullName}
              courierLat={activeCourier.lat}
              courierLng={activeCourier.lng}
              missions={courierMissions}
              deliveries={courierDeliveries}
              isGpsTracking={Boolean(activeCourier.gpsActive)}
              liveGps={
                activeCourier.gpsActive
                  ? {
                      lat: activeCourier.lat,
                      lng: activeCourier.lng,
                      accuracy: activeCourier.gpsAccuracy ?? 15,
                      speedKmh: activeCourier.speedKmh ?? 0,
                      heading: activeCourier.heading ?? null,
                      updatedAt: activeCourier.lastSeenAt || new Date().toISOString(),
                    }
                  : null
              }
              activeTargetId={focusedStopId}
              onSelectTarget={setFocusedStopId}
              heightClass="h-[340px]"
            />
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-zinc-800 pb-2">
                <span className="font-bold text-white">
                  محطات التوقف المرتبة ({courierMissions.length + courierDeliveries.length})
                </span>
                <span className="text-amber-300">
                  {activeCourier.zone ? `خط السير: ${activeCourier.zone}` : 'مندوب شحن'}
                  {activeCourier.vehiclePlate ? ` · لوحة: ${activeCourier.vehiclePlate}` : ''}
                  {activeCourier.gpsActive ? ` · سرعة ${activeCourier.speedKmh ?? 0} كم/س 🛰️` : ''}
                </span>
              </div>
              {courierMissions.length === 0 && courierDeliveries.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4 text-center">لا توجد نقاط توقف مسندة لهذا المندوب</p>
              ) : (
                <>
                  {courierMissions.map((m, idx) => {
                    const mapsHref = buildGoogleMapsDirectionsUrl({
                      locationUrl: m.locationUrl,
                      lat: m.lat,
                      lng: m.lng,
                      address: m.address,
                    });
                    return (
                    <div
                      key={m.id}
                      onClick={() => setFocusedStopId(focusedStopId === m.id ? null : m.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          setFocusedStopId(focusedStopId === m.id ? null : m.id);
                        }
                      }}
                      className={`w-full text-right flex items-center justify-between gap-2 rounded-xl border p-3 text-xs transition cursor-pointer ${
                        focusedStopId === m.id
                          ? 'border-amber-500 bg-amber-500/10'
                          : 'border-zinc-800 bg-black hover:border-amber-500/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-amber-400 ml-2">#{idx + 1} {m.missionCode}</span>
                        <span className="font-bold text-white">{m.merchantName}</span>
                        <p className="text-[11px] text-zinc-400 mt-0.5 truncate">{m.address}</p>
                        {mapsHref && (
                          <a
                            href={mapsHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-300 hover:text-sky-200 mt-1"
                          >
                            <MapPin className="h-3 w-3" />
                            <span>فتح في خرائط جوجل (GPS)</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </div>
                      <span className="text-[11px] font-bold text-amber-300 shrink-0">
                        {MISSION_STATUS_LABELS[m.status]}
                      </span>
                    </div>
                    );
                  })}
                  {courierDeliveries.map((d) => {
                    const mapsHref = buildGoogleMapsDirectionsUrl({
                      lat: d.lat,
                      lng: d.lng,
                      address: d.address,
                    });
                    return (
                    <div
                      key={d.id}
                      onClick={() => setFocusedStopId(focusedStopId === d.id ? null : d.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          setFocusedStopId(focusedStopId === d.id ? null : d.id);
                        }
                      }}
                      className={`w-full text-right flex items-center justify-between gap-2 rounded-xl border p-3 text-xs transition cursor-pointer ${
                        focusedStopId === d.id
                          ? 'border-sky-400 bg-sky-500/10'
                          : 'border-zinc-800 bg-black hover:border-sky-400/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-sky-400 ml-2">تسليم {d.trackingNumber}</span>
                        <span className="font-bold text-white">{d.customerName}</span>
                        <p className="text-[11px] text-zinc-400 mt-0.5 truncate">{d.address}</p>
                        {mapsHref && (
                          <a
                            href={mapsHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-300 hover:text-sky-200 mt-1"
                          >
                            <MapPin className="h-3 w-3" />
                            <span>فتح في خرائط جوجل (GPS)</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </div>
                      <span className="text-[11px] font-bold text-sky-300 shrink-0">
                        {DELIVERY_STATUS_LABELS[d.status]}
                      </span>
                    </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <CourierMobileView
              embedded
              token={token}
              user={user}
              drivers={drivers}
              missions={courierMissions}
              deliveries={courierDeliveries}
              settings={settings}
              liveBanner={null}
              onDismissBanner={() => {}}
              onRefresh={onRefresh}
              onLogout={() => {}}
              courierProfileOverride={activeCourier}
            />
          </div>
        </div>
      )}
    </div>
  );
};

/* 7. تنزيل المخزن وتسكين الشحنات + كاميرا المالك */
export const WarehousePanel: React.FC<SharedPanelProps> = ({
  token,
  missions,
  settings,
  onRefresh,
  onSelectMission,
  onOpenCameraFor,
  showToast,
}) => {
  const [rackInputs, setRackInputs] = useState<Record<string, string>>({});

  const readyForHub = useMemo(
    () => missions.filter((m) => m.status === 'completed' || m.status === 'delivered_to_hub'),
    [missions],
  );
  const stocked = useMemo(() => missions.filter((m) => m.status === 'warehouse_stocked'), [missions]);
  const defaultRack = settings.warehouseZones[0] || 'A-01';

  const handleShelve = async (mission: Mission, nextStatus: 'delivered_to_hub' | 'warehouse_stocked') => {
    const rack = (rackInputs[mission.id] ?? mission.warehouseRack ?? defaultRack).trim();
    try {
      await apiRequest(`/api/admin/missions/${mission.id}/hub`, {
        method: 'PATCH',
        token,
        body: { status: nextStatus, warehouseRack: rack },
      });
      await onRefresh();
      showToast(
        'success',
        nextStatus === 'warehouse_stocked'
          ? `تم تسكين ${mission.missionCode} على رف المخزن (${rack}) 📦`
          : `تم استلام ${mission.missionCode} بالهاب 🏬`,
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر التحديث.');
    }
  };

  return (
    <div className="space-y-6 text-right">
      <div>
        <h2 className="text-lg font-black text-white flex items-center gap-2">
          <Warehouse className="h-5 w-5 text-amber-400" />
          <span>تنزيل المخزن وتسكين الشحنات</span>
        </h2>
        <p className="text-xs text-zinc-400">
          تأكيد توريد الشحنات من المناديب للمخزن، تصوير الاستلام بكاميرا المالك، وتسكينها في أرفف المخزن
        </p>
      </div>

      <datalist id="fp-panel-warehouse-zones">
        {settings.warehouseZones.map((z) => (
          <option key={z} value={z} />
        ))}
      </datalist>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Waiting Hub / Shelving */}
        <section className="rounded-2xl border border-amber-500/25 bg-zinc-950 p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
            <span className="text-sm font-black text-amber-300">بانتظار التنزيل والتسكين ({readyForHub.length})</span>
          </div>
          {readyForHub.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">لا توجد مهام مسحوبة بانتظار التسكين</div>
          ) : (
            readyForHub.map((m) => (
              <div key={m.id} className="rounded-xl border border-zinc-800 bg-black p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-amber-400">{m.missionCode} · {m.merchantName}</span>
                  <span className="text-emerald-400 font-bold">{m.shipments.length} طرد</span>
                </div>
                <div className="text-zinc-400">
                  المندوب: {m.courierName} · التحصيل: {formatCurrencyEGP(m.totalCod, settings.currencyLabel)}
                </div>
                {settings.warehouseZones.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {settings.warehouseZones.map((zone) => (
                      <button
                        key={zone}
                        type="button"
                        onClick={() => setRackInputs((prev) => ({ ...prev, [m.id]: zone }))}
                        className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${
                          (rackInputs[m.id] ?? m.warehouseRack ?? defaultRack) === zone
                            ? 'border-amber-500 bg-amber-500/20 text-amber-300 font-bold'
                            : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                        }`}
                      >
                        {zone}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 items-center pt-1">
                  <input
                    type="text"
                    list="fp-panel-warehouse-zones"
                    value={rackInputs[m.id] ?? m.warehouseRack ?? defaultRack}
                    onChange={(e) => setRackInputs((prev) => ({ ...prev, [m.id]: e.target.value }))}
                    placeholder="رقم الرف (مثال A-01)"
                    className="w-32 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-white outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => onOpenCameraFor({ kind: 'warehouse_shelve', id: m.id })}
                    className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-300"
                  >
                    📸 تصوير وتسكين بالمخزن
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShelve(m, 'warehouse_stocked')}
                    className="rounded-lg bg-gradient-to-r from-amber-500 to-yellow-500 px-3 py-1.5 text-xs font-black text-black"
                  >
                    تسكين بالرف ✅
                  </button>
                </div>
              </div>
            ))
          )}
        </section>

        {/* Already Stocked in Warehouse */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
            <span className="text-sm font-black text-emerald-300">شحنات مسكنة بالمخزن ({stocked.length})</span>
          </div>
          {stocked.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">لم يتم تسكين شحنات بالمخزن بعد</div>
          ) : (
            stocked.map((m) => (
              <div key={m.id} className="rounded-xl border border-zinc-800 bg-black p-3.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-mono font-bold text-amber-400">
                    {m.missionCode} · رف {m.warehouseRack || 'عام'}
                  </div>
                  <div className="text-white font-semibold">{m.merchantName}</div>
                  <div className="text-[11px] text-zinc-400">{m.shipments.length} طرد · {m.courierName}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectMission(m)}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-amber-300"
                >
                  الصور والإيصال
                </button>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
};

/* 7B. مخزن الشحنات (جرد كل التركات الموجودة حالياً داخل المخزن) */
export const WarehouseStockPanel: React.FC<SharedPanelProps> = ({
  missions,
  deliveries,
  settings,
  onSelectMission,
  onOpenCameraFor,
  showToast,
}) => {
  const [query, setQuery] = useState('');
  const [rackFilter, setRackFilter] = useState('all');

  const stockRows = useMemo<WarehouseStockRow[]>(() => {
    const rows: WarehouseStockRow[] = [];

    for (const m of missions) {
      if (m.status !== 'warehouse_stocked' && m.status !== 'delivered_to_hub') continue;
      const enteredAt = m.warehouseShelvedAt || m.completedAt || m.createdAt;
      const statusLabel =
        m.status === 'warehouse_stocked' ? 'مسكّن على الرف بالمخزن 📦' : 'بالمخزن / الهاب 🏬';
      const mapsHref = buildGoogleMapsDirectionsUrl({
        locationUrl: m.locationUrl,
        lat: m.lat,
        lng: m.lng,
        address: m.address,
      });

      if (m.shipments.length > 0) {
        for (const s of m.shipments) {
          rows.push({
            id: `${m.id}-${s.id}`,
            trackingNumber: s.trackingNumber,
            missionCode: m.missionCode,
            sourceLabel: getMissionTypeLabel(m.missionType, settings),
            merchantName: m.merchantName,
            customerName: s.customerName,
            address: s.address || m.address,
            locationUrl: mapsHref,
            codAmount: s.codAmount || 0,
            courierName: m.courierName,
            driverName: m.driverName || '',
            vehiclePlate: m.vehiclePlate || '',
            warehouseRack: m.warehouseRack || 'عام',
            statusLabel,
            enteredAt,
            missionRef: m,
          });
        }
      } else {
        rows.push({
          id: m.id,
          trackingNumber: m.trackCode || m.missionCode,
          missionCode: m.missionCode,
          sourceLabel: getMissionTypeLabel(m.missionType, settings),
          merchantName: m.merchantName,
          customerName: m.merchantName,
          address: m.address,
          locationUrl: mapsHref,
          codAmount: m.totalCod || 0,
          courierName: m.courierName,
          driverName: m.driverName || '',
          vehiclePlate: m.vehiclePlate || '',
          warehouseRack: m.warehouseRack || 'عام',
          statusLabel,
          enteredAt,
          missionRef: m,
        });
      }
    }

    for (const d of deliveries) {
      const inWarehouseDelivery =
        d.status === 'returned' || (Boolean(d.warehouseRack) && !['delivered', 'cancelled'].includes(d.status));
      if (!inWarehouseDelivery) continue;
      rows.push({
        id: `del-${d.id}`,
        trackingNumber: d.trackingNumber,
        missionCode: 'DEL',
        sourceLabel: d.status === 'returned' ? 'مرتجع تسليم بالمخزن' : 'شحنة تسليم بالمخزن',
        merchantName: d.merchantName,
        customerName: d.customerName,
        address: d.address,
        locationUrl: buildGoogleMapsDirectionsUrl({ lat: d.lat, lng: d.lng, address: d.address }),
        codAmount: d.codAmount || 0,
        courierName: d.courierName || 'غير مسند',
        driverName: d.driverName || '',
        vehiclePlate: d.vehiclePlate || '',
        warehouseRack: d.warehouseRack || (d.status === 'returned' ? 'RET-01' : 'عام'),
        statusLabel: DELIVERY_STATUS_LABELS[d.status],
        enteredAt: d.updatedAt || d.createdAt,
      });
    }

    rows.sort((a, b) => new Date(b.enteredAt).getTime() - new Date(a.enteredAt).getTime());
    return rows;
  }, [missions, deliveries, settings]);

  const availableRacks = useMemo(
    () => Array.from(new Set(stockRows.map((r) => r.warehouseRack).filter(Boolean))).sort(),
    [stockRows],
  );

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stockRows.filter((r) => {
      if (rackFilter !== 'all' && r.warehouseRack !== rackFilter) return false;
      if (!q) return true;
      return (
        r.trackingNumber.toLowerCase().includes(q) ||
        r.missionCode.toLowerCase().includes(q) ||
        r.merchantName.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.courierName.toLowerCase().includes(q) ||
        r.warehouseRack.toLowerCase().includes(q)
      );
    });
  }, [stockRows, query, rackFilter]);

  const totalCod = useMemo(() => filteredRows.reduce((acc, r) => acc + r.codAmount, 0), [filteredRows]);

  return (
    <div className="space-y-5 text-right">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Warehouse className="h-5 w-5 text-amber-400" />
            <span>مخزن الشحنات (الجرد الحي للتركات داخل المخزن)</span>
          </h2>
          <p className="text-xs text-zinc-400">
            عرض كل رقم بوليصة موجود حالياً في المخزن، حالته، الرف، تاريخ ووقت دخوله، والمندوب والسائق المورد
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (filteredRows.length === 0) {
              showToast('error', 'لا توجد شحنات في المخزن لتصديرها.');
              return;
            }
            exportWarehouseStockToExcel(filteredRows, settings);
            showToast('success', 'تم تصدير جرد مخزن الشحنات إلى ملف إكسيل (.xlsx) 📊');
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3.5 py-2 text-xs font-black text-emerald-300"
        >
          <FileSpreadsheet className="h-4 w-4" />
          <span>📊 تصدير جرد المخزن (.xlsx)</span>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
          <span className="text-xs text-zinc-400 block">إجمالي التركات بالمخزن</span>
          <span className="text-2xl font-black text-amber-400 font-mono tabular-nums mt-1 block">
            {filteredRows.length}
          </span>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
          <span className="text-xs text-emerald-400 block">مسكنة على الأرفف</span>
          <span className="text-2xl font-black text-emerald-400 font-mono tabular-nums mt-1 block">
            {filteredRows.filter((r) => r.statusLabel.includes('مسكّن')).length}
          </span>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
          <span className="text-xs text-sky-300 block">عدد الأرفف النشطة</span>
          <span className="text-2xl font-black text-sky-300 font-mono tabular-nums mt-1 block">
            {availableRacks.length}
          </span>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
          <span className="text-xs text-zinc-400 block">إجمالي تحصيل COD</span>
          <span className="text-xl font-black text-white font-mono tabular-nums mt-1 block">
            {formatCurrencyEGP(totalCod, settings.currencyLabel)}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="بحث برقم البوليصة، التاجر، العميل، المندوب، أو رقم الرف..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 pr-9 pl-3 py-2 text-xs text-white outline-none focus:border-amber-500"
          />
        </div>
        <select
          value={rackFilter}
          onChange={(e) => setRackFilter(e.target.value)}
          className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-bold text-amber-300"
        >
          <option value="all">كل الأرفف ({stockRows.length})</option>
          {availableRacks.map((rk) => (
            <option key={rk} value={rk}>
              رف {rk}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-950">
        <table className="w-full text-right text-xs">
          <thead className="border-b border-zinc-800 bg-black text-zinc-400">
            <tr>
              <th className="px-4 py-3">رقم التراك / البوليصة</th>
              <th className="px-4 py-3">التاجر والعميل</th>
              <th className="px-4 py-3">الرف والحالة</th>
              <th className="px-4 py-3">تاريخ ووقت دخول المخزن</th>
              <th className="px-4 py-3">المندوب المورد / السائق</th>
              <th className="px-4 py-3">COD</th>
              <th className="px-4 py-3">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-900">
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-zinc-500">
                  لا توجد شحنات موجودة في المخزن مطابقة للبحث حالياً
                </td>
              </tr>
            ) : (
              filteredRows.map((row) => (
                <tr key={row.id} className="hover:bg-zinc-900/40">
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="font-mono font-black text-amber-400">{row.trackingNumber}</div>
                    <div className="text-[10px] font-mono text-zinc-400">
                      {row.missionCode} · {row.sourceLabel}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-bold text-white">{row.merchantName}</div>
                    <div className="text-[11px] text-zinc-400">{row.customerName}</div>
                    {row.locationUrl && (
                      <a
                        href={row.locationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-300 hover:text-sky-200 mt-0.5"
                      >
                        <MapPin className="h-3 w-3" />
                        <span>خرائط جوجل</span>
                      </a>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="inline-block rounded-lg border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-mono font-black text-amber-300">
                      رف {row.warehouseRack}
                    </span>
                    <div className="text-[11px] font-bold text-emerald-400 mt-1">{row.statusLabel}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-zinc-300 whitespace-nowrap">
                    {formatTimeArabic(row.enteredAt)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="font-semibold text-amber-300">{row.courierName || '—'}</div>
                    {row.driverName && (
                      <div className="text-[10px] text-sky-300">
                        🚐 {row.driverName}{row.vehiclePlate ? ` (${row.vehiclePlate})` : ''}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-emerald-400 whitespace-nowrap">
                    {formatCurrencyEGP(row.codAmount, settings.currencyLabel)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {row.missionRef ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectMission(row.missionRef!)}
                          className="rounded-lg border border-zinc-700 bg-black px-2.5 py-1 text-[11px] font-bold text-zinc-200 hover:border-amber-500"
                        >
                          تفاصيل
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenCameraFor({ kind: 'warehouse_shelve', id: row.missionRef!.id })}
                          className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] font-bold text-amber-300"
                          title="تصوير وتعديل الرف"
                        >
                          📸
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-zinc-500">شحنة تسليم</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* 8. سجل الحضور والانصراف الشهري (مع الموقع الجغرافي GPS وتصدير إكسيل .xlsx) */
export const AttendancePanel: React.FC<SharedPanelProps> = ({
  token,
  user,
  couriers,
  drivers,
  attendance,
  onRefresh,
  showToast,
}) => {
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [roleFilter, setRoleFilter] = useState<'all' | 'courier' | 'driver' | 'staff'>('all');

  const roleAr = (role: string) => {
    if (role === 'courier') return 'مندوب شحن';
    if (role === 'driver') return 'سائق';
    if (role === 'employee') return 'موظف';
    if (role === 'admin') return 'المالك';
    return role;
  };

  const handlePunch = async (action: 'check_in' | 'check_out') => {
    setLoading(true);
    let coords: { lat?: number; lng?: number; locationUrl?: string } = {};
    if ('geolocation' in navigator) {
      coords = await new Promise((resolve) => {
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
      await apiRequest('/api/attendance', {
        method: 'POST',
        token,
        body: { action, notes: note, ...coords },
      });
      setNote('');
      await onRefresh();
      showToast(
        'success',
        `${action === 'check_in' ? 'تم تسجيل الحضور بنجاح 🟢' : 'تم تسجيل الانصراف بنجاح 🔴'}${
          coords.locationUrl ? ' مع توثيق الموقع GPS 📍' : ''
        }`,
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر التسجيل.');
    } finally {
      setLoading(false);
    }
  };

  const monthRecords = useMemo(() => {
    return attendance.filter((a) => {
      const monthMatch = (a.timestamp || '').slice(0, 7) === selectedMonth;
      if (!monthMatch) return false;
      if (roleFilter === 'courier') return a.userRole === 'courier';
      if (roleFilter === 'driver') return a.userRole === 'driver';
      if (roleFilter === 'staff') return a.userRole === 'admin' || a.userRole === 'employee';
      return true;
    });
  }, [attendance, selectedMonth, roleFilter]);

  const monthlySummary = useMemo<MonthlyAttendanceSummaryRow[]>(() => {
    const map = new Map<
      string,
      MonthlyAttendanceSummaryRow & { daySet: Set<string> }
    >();

    // Seed all couriers and drivers when viewing all / matching role so absent fleet members also appear
    const seedPeople = (list: Array<{ id: string; fullName: string; vehiclePlate?: string }>, role: string) => {
      if (roleFilter !== 'all' && roleFilter !== role) return;
      for (const p of list) {
        map.set(p.id, {
          userId: p.id,
          userName: p.fullName,
          userRole: role,
          roleLabel: roleAr(role),
          vehiclePlate: p.vehiclePlate || '',
          daysWorked: 0,
          checkIns: 0,
          checkOuts: 0,
          lastPunchAt: '',
          lastLocationUrl: '',
          daySet: new Set(),
        });
      }
    };
    seedPeople(couriers, 'courier');
    seedPeople(drivers, 'driver');

    for (const a of monthRecords) {
      const existing = map.get(a.userId) ?? {
        userId: a.userId,
        userName: a.userName,
        userRole: a.userRole,
        roleLabel: roleAr(a.userRole),
        vehiclePlate: a.vehiclePlate || '',
        daysWorked: 0,
        checkIns: 0,
        checkOuts: 0,
        lastPunchAt: '',
        lastLocationUrl: '',
        daySet: new Set<string>(),
      };

      const dayKey = (a.timestamp || '').slice(0, 10);
      if (a.action === 'check_in') {
        existing.checkIns += 1;
        if (dayKey) existing.daySet.add(dayKey);
      } else {
        existing.checkOuts += 1;
      }
      if (!existing.vehiclePlate && a.vehiclePlate) {
        existing.vehiclePlate = a.vehiclePlate;
      }
      if (!existing.lastPunchAt || a.timestamp > existing.lastPunchAt) {
        existing.lastPunchAt = a.timestamp;
        const url =
          buildGoogleMapsDirectionsUrl({
            locationUrl: a.locationUrl,
            lat: a.lat,
            lng: a.lng,
          }) || '';
        if (url) existing.lastLocationUrl = url;
      }
      existing.daysWorked = existing.daySet.size;
      map.set(a.userId, existing);
    }

    return Array.from(map.values())
      .map(({ daySet: _daySet, ...rest }) => rest)
      .sort((a, b) => b.checkIns - a.checkIns || a.userName.localeCompare(b.userName, 'ar'));
  }, [monthRecords, couriers, drivers, roleFilter]);

  const handleExportMonthlyExcel = () => {
    const detailRows: AttendanceDetailExportRow[] = monthRecords.map((a) => ({
      userName: a.userName,
      roleLabel: roleAr(a.userRole),
      actionLabel: a.action === 'check_in' ? 'حضور' : 'انصراف',
      formattedTime: formatTimeArabic(a.timestamp),
      vehiclePlate: a.vehiclePlate || '—',
      locationUrl:
        buildGoogleMapsDirectionsUrl({
          locationUrl: a.locationUrl,
          lat: a.lat,
          lng: a.lng,
        }) || '—',
      notes: a.notes || '—',
    }));
    exportMonthlyAttendanceToExcel(selectedMonth, monthlySummary, detailRows);
    showToast('success', `تم تنزيل تقرير الحضور والانصراف الشهري (${selectedMonth}) بصيغة إكسيل 📊`);
  };

  return (
    <div className="space-y-6 text-right">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white">سجل الحضور والانصراف الشهري (المندوبين والسائقين)</h2>
          <p className="text-xs text-zinc-400">
            متابعة أيام الحضور والانصراف والوقت الدقيق والموقع الجغرافي GPS لكل مندوب وسائق مع التصدير الشهري لإكسيل
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            dir="ltr"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-mono font-bold text-amber-300 outline-none focus:border-amber-500"
          />
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-bold text-zinc-200"
          >
            <option value="all">الكل (مناديب وسائقين وموظفين)</option>
            <option value="courier">المناديب فقط</option>
            <option value="driver">السائقين فقط</option>
            <option value="staff">الموظفين والمالك</option>
          </select>
          <button
            type="button"
            onClick={handleExportMonthlyExcel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3.5 py-2 text-xs font-black text-emerald-300"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>📊 تصدير التقرير الشهري (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Quick Punch Strip */}
      <div className="rounded-2xl border border-amber-500/30 bg-zinc-950 p-4 flex flex-wrap items-center gap-3">
        <span className="text-xs font-bold text-white">تسجيل حركة سريعة ({user.fullName}):</span>
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="ملاحظة وردية (اختياري)..."
          className="flex-1 min-w-[200px] rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
        />
        <button
          type="button"
          disabled={loading}
          onClick={() => void handlePunch('check_in')}
          className="rounded-xl bg-emerald-500/20 border border-emerald-500/40 px-4 py-2 text-xs font-black text-emerald-300"
        >
          🟢 تسجيل حضور (مع GPS)
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => void handlePunch('check_out')}
          className="rounded-xl bg-red-500/20 border border-red-500/40 px-4 py-2 text-xs font-black text-red-300"
        >
          🔴 تسجيل انصراف (مع GPS)
        </button>
      </div>

      {/* Monthly Summary Per Courier & Driver */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden">
        <div className="border-b border-zinc-800 bg-black px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-black text-amber-300">
            الملخص الشهري للمناديب والسائقين ({selectedMonth})
          </span>
          <span className="text-[11px] font-mono text-zinc-400">
            {monthlySummary.length} حساب · {monthRecords.length} حركة
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="border-b border-zinc-800 text-zinc-400 bg-black/60">
              <tr>
                <th className="px-4 py-2.5">الاسم</th>
                <th className="px-4 py-2.5">الصفة / اللوحة</th>
                <th className="px-4 py-2.5">أيام العمل بالشهر</th>
                <th className="px-4 py-2.5">مرات الحضور</th>
                <th className="px-4 py-2.5">مرات الانصراف</th>
                <th className="px-4 py-2.5">آخر حركة مسجلة</th>
                <th className="px-4 py-2.5">آخر موقع GPS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-900">
              {monthlySummary.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-zinc-500">
                    لا توجد بيانات لهذا الشهر
                  </td>
                </tr>
              ) : (
                monthlySummary.map((row) => (
                  <tr key={row.userId} className="hover:bg-zinc-900/40">
                    <td className="px-4 py-3 font-bold text-white">{row.userName}</td>
                    <td className="px-4 py-3 text-amber-300">
                      {row.roleLabel}
                      {row.vehiclePlate ? (
                        <span className="text-sky-300 font-mono text-[11px] mr-1.5">({row.vehiclePlate})</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-mono font-black text-emerald-400">{row.daysWorked} يوم</td>
                    <td className="px-4 py-3 font-mono text-emerald-300">{row.checkIns}</td>
                    <td className="px-4 py-3 font-mono text-red-300">{row.checkOuts}</td>
                    <td className="px-4 py-3 font-mono text-zinc-300 whitespace-nowrap">
                      {row.lastPunchAt ? formatTimeArabic(row.lastPunchAt) : 'لم يسجل بعد'}
                    </td>
                    <td className="px-4 py-3">
                      {row.lastLocationUrl ? (
                        <a
                          href={row.lastLocationUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-300 hover:text-sky-200"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          <span>خرائط جوجل</span>
                        </a>
                      ) : (
                        <span className="text-zinc-500">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Monthly Punches Log */}
      <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-950">
        <div className="border-b border-zinc-800 bg-black px-4 py-2.5 text-xs font-bold text-zinc-300">
          السجل التفصيلي للحركات ({monthRecords.length})
        </div>
        <table className="w-full text-right text-xs">
          <thead className="border-b border-zinc-800 bg-black text-zinc-400">
            <tr>
              <th className="px-4 py-3">الاسم</th>
              <th className="px-4 py-3">الصفة</th>
              <th className="px-4 py-3">الحركة</th>
              <th className="px-4 py-3">التاريخ والوقت الدقيق</th>
              <th className="px-4 py-3">الموقع GPS</th>
              <th className="px-4 py-3">ملاحظات / مركبة</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-900">
            {monthRecords.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                  لا توجد سجلات حضور في شهر {selectedMonth}
                </td>
              </tr>
            ) : (
              monthRecords.map((a) => {
                const mapsHref = buildGoogleMapsDirectionsUrl({
                  locationUrl: a.locationUrl,
                  lat: a.lat,
                  lng: a.lng,
                });
                return (
                <tr key={a.id} className="hover:bg-zinc-900/40">
                  <td className="px-4 py-3 font-bold text-white">{a.userName}</td>
                  <td className="px-4 py-3 text-amber-300">{roleAr(a.userRole)}</td>
                  <td className="px-4 py-3">
                    <span className={a.action === 'check_in' ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}>
                      {a.action === 'check_in' ? 'حضور 🟢' : 'انصراف 🔴'}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-zinc-300 whitespace-nowrap">
                    {formatTimeArabic(a.timestamp)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {mapsHref ? (
                      <a
                        href={mapsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2 py-1 text-[11px] font-bold text-sky-300 hover:bg-sky-500/20"
                      >
                        <MapPin className="h-3 w-3" />
                        <span>خرائط جوجل (GPS)</span>
                      </a>
                    ) : (
                      <span className="text-zinc-500">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-zinc-400">
                    {a.vehiclePlate ? `${a.vehiclePlate} · ` : ''}
                    {a.notes || '—'}
                  </td>
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* 9. الأرشيف (العمليات) */
export const ArchiveOpsPanel: React.FC<SharedPanelProps> = ({
  token,
  missions,
  settings,
  onRefresh,
  onSelectMission,
  showToast,
}) => {
  const [query, setQuery] = useState('');
  const archivedOrDone = useMemo(() => {
    const q = query.trim().toLowerCase();
    return missions.filter((m) => {
      const isDoneOrArchived =
        m.archived || ['completed', 'delivered_to_hub', 'warehouse_stocked', 'cancelled'].includes(m.status);
      if (!isDoneOrArchived) return false;
      if (!q) return true;
      return (
        m.missionCode.toLowerCase().includes(q) ||
        m.merchantName.toLowerCase().includes(q) ||
        m.courierName.toLowerCase().includes(q)
      );
    });
  }, [missions, query]);

  const exportCsv = () => {
    const header = ['Code', 'Type', 'Merchant', 'Courier', 'Status', 'Parcels', 'COD', 'Receipt', 'CreatedAt'];
    const rows = archivedOrDone.map((m) => [
      m.missionCode,
      getMissionTypeLabel(m.missionType, settings),
      `"${m.merchantName.replace(/"/g, '""')}"`,
      `"${m.courierName.replace(/"/g, '""')}"`,
      m.status,
      m.shipments.length || m.expectedCount,
      m.totalCod,
      m.receiptCode || '',
      m.createdAt,
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fastpickup-archive-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleArchive = async (mission: Mission) => {
    try {
      await apiRequest(`/api/admin/missions/${mission.id}/archive`, {
        method: 'PATCH',
        token,
        body: { archived: !mission.archived },
      });
      await onRefresh();
      showToast('success', mission.archived ? 'تمت استعادة العملية من الأرشيف.' : 'تمت أرشفة العملية بنجاح.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر الأرشفة.');
    }
  };

  return (
    <div className="space-y-4 text-right">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Archive className="h-5 w-5 text-amber-400" />
            <span>الأرشيف (العمليات المكتملة والملغاة)</span>
          </h2>
          <p className="text-xs text-zinc-400">سجل كامل لكل العمليات المنتهية مع إمكانية التصدير CSV</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="بحث بالأرشيف..."
            className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
          />
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-black text-black"
          >
            <Download className="h-3.5 w-3.5" />
            <span>تصدير CSV</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-950">
        <table className="w-full text-right text-xs">
          <thead className="border-b border-zinc-800 bg-black text-zinc-400">
            <tr>
              <th className="px-4 py-3">الكود</th>
              <th className="px-4 py-3">التاجر</th>
              <th className="px-4 py-3">المندوب</th>
              <th className="px-4 py-3">الحالة</th>
              <th className="px-4 py-3">الطرود / COD</th>
              <th className="px-4 py-3">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-900">
            {archivedOrDone.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                  الأرشيف فارغ حالياً
                </td>
              </tr>
            ) : (
              archivedOrDone.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3 font-mono font-bold text-amber-400">{m.missionCode}</td>
                  <td className="px-4 py-3 font-bold text-white">{m.merchantName}</td>
                  <td className="px-4 py-3 text-zinc-300">{m.courierName || '—'}</td>
                  <td className="px-4 py-3 text-emerald-400 font-bold">{MISSION_STATUS_LABELS[m.status]}</td>
                  <td className="px-4 py-3 font-mono text-amber-300">
                    {m.shipments.length} طرد · {formatCurrencyEGP(m.totalCod, settings.currencyLabel)}
                  </td>
                  <td className="px-4 py-3 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectMission(m)}
                      className="rounded-lg border border-zinc-700 bg-black px-2.5 py-1 text-[11px] text-zinc-200"
                    >
                      عرض
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleArchive(m)}
                      className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-300"
                    >
                      {m.archived ? 'استعادة' : 'أرشفة'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* 10. الأرشيف (السحابة وسجل تصوير البوالص والشحنات) */
export const CloudMediaArchivePanel: React.FC<SharedPanelProps> = ({
  missions,
  deliveries,
  onLightbox,
  onSelectMission,
}) => {
  const [mediaFilter, setMediaFilter] = useState<'all' | 'waybill_photo' | 'product_photo' | 'warehouse_photo' | 'signature'>('all');

  const entries = useMemo(() => {
    const items: Array<{
      id: string;
      url: string;
      type: string;
      label: string;
      code: string;
      merchantName: string;
      courierName: string;
      createdAt: string;
      mission?: Mission;
    }> = [];

    for (const m of missions) {
      for (const med of m.media) {
        if (mediaFilter !== 'all' && med.type !== mediaFilter) continue;
        items.push({
          id: med.id,
          url: med.url,
          type: med.type,
          label: med.label || med.type,
          code: m.missionCode,
          merchantName: m.merchantName,
          courierName: m.courierName,
          createdAt: med.createdAt,
          mission: m,
        });
      }
    }
    for (const d of deliveries) {
      for (const med of d.media) {
        if (mediaFilter !== 'all' && med.type !== mediaFilter) continue;
        items.push({
          id: med.id,
          url: med.url,
          type: med.type,
          label: med.label || med.type,
          code: d.trackingNumber,
          merchantName: d.customerName,
          courierName: d.courierName,
          createdAt: med.createdAt,
        });
      }
    }
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [missions, deliveries, mediaFilter]);

  const typeBadge: Record<string, string> = {
    waybill_photo: 'صورة بوليصة',
    product_photo: 'صورة منتج/مرتجع',
    warehouse_photo: 'تسكين مخزن',
    signature: 'توقيع تاجر',
  };

  return (
    <div className="space-y-4 text-right">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Cloud className="h-5 w-5 text-amber-400" />
            <span>سحابة وسجل تصوير البوالص والشحنات</span>
          </h2>
          <p className="text-xs text-zinc-400">
            حفظ سحابي فوري لجميع صور البوالص والمنتجات والمرتجعات وصور المخزن والتوقيعات ({entries.length} ملف)
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs">
          {[
            { id: 'all', label: 'الكل' },
            { id: 'waybill_photo', label: 'البوالص' },
            { id: 'product_photo', label: 'المنتجات' },
            { id: 'warehouse_photo', label: 'المخزن' },
            { id: 'signature', label: 'التوقيعات' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMediaFilter(t.id as typeof mediaFilter)}
              className={`px-3 py-1.5 rounded-lg font-bold ${
                mediaFilter === t.id ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-10 text-center text-xs text-zinc-500">
          لا توجد صور بوالص أو منتجات محفوظة في السحابة بعد
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {entries.map((item) => (
            <div key={item.id} className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden flex flex-col">
              <button
                type="button"
                onClick={() => onLightbox(item.url)}
                className="aspect-square bg-black overflow-hidden"
              >
                <img
                  src={item.url}
                  alt={item.label}
                  referrerPolicy="no-referrer"
                  className={`h-full w-full ${item.type === 'signature' ? 'object-contain bg-white p-2' : 'object-cover hover:scale-105 transition'}`}
                />
              </button>
              <div className="p-2.5 space-y-1 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-amber-400">{item.code}</span>
                  <span className="text-zinc-400">{typeBadge[item.type] || item.type}</span>
                </div>
                <div className="font-bold text-white truncate">{item.merchantName}</div>
                <div className="text-zinc-500 truncate">{item.courierName || 'الإدارة'}</div>
                {item.mission && (
                  <button
                    type="button"
                    onClick={() => onSelectMission(item.mission!)}
                    className="w-full mt-1 rounded-lg bg-zinc-900 border border-zinc-800 py-1 text-[10px] font-bold text-amber-300"
                  >
                    فتح المهمة
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* 11. سجل النظام والأنشطة */
export const SystemLogsPanel: React.FC<SharedPanelProps> = ({ activities }) => {
  const [search, setSearch] = useState('');
  const list = useMemo(() => {
    if (!search.trim()) return activities;
    const q = search.trim().toLowerCase();
    return activities.filter(
      (a) =>
        a.summary.toLowerCase().includes(q) ||
        a.actorName.toLowerCase().includes(q) ||
        a.actionType.toLowerCase().includes(q),
    );
  }, [activities, search]);

  return (
    <div className="space-y-4 text-right">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Activity className="h-5 w-5 text-amber-400" />
            <span>سجل النظام والأنشطة</span>
          </h2>
          <p className="text-xs text-zinc-400">توثيق زمني لكل الحركات والعمليات على الأجهزة البعيدة والنظام</p>
        </div>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="تصفية السجل..."
          className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
        />
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-zinc-950 divide-y divide-zinc-900">
        {list.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500">لا توجد أنشطة مسجلة</div>
        ) : (
          list.map((log) => (
            <div key={log.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5">
                <div className="font-bold text-white">{log.summary}</div>
                <div className="text-[11px] text-zinc-400">
                  بواسطة: <span className="text-amber-300 font-semibold">{log.actorName}</span> ({log.actorRole})
                </div>
              </div>
              <span className="font-mono text-[11px] text-zinc-500 shrink-0">{formatTimeArabic(log.timestamp)}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

/* 12. المناديب والسائقين والتجار */
export const FleetMerchantsPanel: React.FC<SharedPanelProps & {
  onOpenCourierMobile: (courierId: string) => void;
}> = ({ couriers, drivers, merchants, missions, onOpenCourierMobile }) => {
  return (
    <div className="space-y-6 text-right">
      <div>
        <h2 className="text-lg font-black text-white flex items-center gap-2">
          <Users className="h-5 w-5 text-amber-400" />
          <span>دليل المناديب والسائقين والتجار</span>
        </h2>
        <p className="text-xs text-zinc-400">عرض مناديب الشحن، حسابات السائقين والمركبات المستقلة، ودليل التجار وأكواد التراك</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-3">
          <h3 className="text-sm font-black text-amber-300 flex items-center gap-1.5 border-b border-zinc-800 pb-2">
            <Truck className="h-4 w-4" />
            <span>مناديب الشحن ({couriers.length})</span>
          </h3>
          {couriers.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-500">لا يوجد مناديب مضافون</div>
          ) : (
            couriers.map((c) => {
              const count = missions.filter((m) => m.courierId === c.id).length;
              return (
                <div key={c.id} className="rounded-xl border border-zinc-800 bg-black p-3.5 flex items-center justify-between gap-2 text-xs">
                  <div className="space-y-1">
                    <div className="font-bold text-white">
                      {c.fullName} <span className="font-mono text-amber-400">@{c.username}</span>
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      خط السير: <b className="text-amber-300">{c.zone || 'عام'}</b> · الهاتف: <span className="font-mono">{c.phone || '—'}</span> · مهام: {count}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenCourierMobile(c.id)}
                    className="rounded-xl bg-amber-500/15 border border-amber-500/40 px-2.5 py-1.5 text-[11px] font-bold text-amber-300 shrink-0"
                  >
                    📱 شاشة المندوب
                  </button>
                </div>
              );
            })
          )}
        </section>

        <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-3">
          <h3 className="text-sm font-black text-sky-300 flex items-center gap-1.5 border-b border-zinc-800 pb-2">
            <Truck className="h-4 w-4" />
            <span>السائقون والمركبات ({drivers.length})</span>
          </h3>
          {drivers.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-500">لا يوجد سائقون مسجلون</div>
          ) : (
            drivers.map((d) => {
              const count = missions.filter((m) => m.driverId === d.id).length;
              return (
                <div key={d.id} className="rounded-xl border border-zinc-800 bg-black p-3.5 space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">
                      {d.fullName} <span className="font-mono text-sky-400">@{d.username}</span>
                    </span>
                    <span className="font-mono font-bold text-amber-300 bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 rounded">
                      {d.vehiclePlate || 'بدون لوحة'}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    السيارة: {d.vehicleType || 'سيارة تشغيل'} · الهاتف: <span className="font-mono">{d.phone || '—'}</span> · رحلات: {count}
                  </div>
                </div>
              );
            })
          )}
        </section>

        <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-3">
          <h3 className="text-sm font-black text-emerald-300 flex items-center gap-1.5 border-b border-zinc-800 pb-2">
            <Store className="h-4 w-4" />
            <span>دليل التجار وأكواد التراك ({merchants.length})</span>
          </h3>
          {merchants.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-500">لا يوجد تجار مسجلون بعد</div>
          ) : (
            merchants.map((m) => {
              const count = missions.filter((x) => x.merchantId === m.id).length;
              return (
                <div key={m.id} className="rounded-xl border border-zinc-800 bg-black p-3.5 space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{m.fullName}</span>
                    <span className="font-mono font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded">
                      تراك: {m.trackAccountCode}
                    </span>
                  </div>
                  <div className="text-zinc-400">{m.address || 'بدون عنوان مسجل'}</div>
                  <div className="text-[11px] text-zinc-500 font-mono">
                    @{m.username} · {m.phone || '—'} · طلبات: {count}
                  </div>
                </div>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
};

/* 13. فحص النظام الشامل */
export const DiagnosticsPanel: React.FC<{ token: string; showToast: (t: 'success' | 'error', m: string) => void }> = ({
  token,
  showToast,
}) => {
  const [report, setReport] = useState<DiagnosticsReport | null>(null);
  const [loading, setLoading] = useState(false);

  const runCheck = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<DiagnosticsReport>('/api/admin/diagnostics', { token });
      setReport(res);
      showToast('success', 'اكتمل الفحص الشامل للنظام بنجاح ✅');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر إجراء الفحص.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5 text-right">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <PackageCheck className="h-5 w-5 text-amber-400" />
            <span>فحص النظام الشامل</span>
          </h2>
          <p className="text-xs text-zinc-400">فحص جاهزية الخادم، محرك الذكاء الاصطناعي، التخزين السحابي، واتصال الأجهزة</p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void runCheck()}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 px-4 py-2 text-xs font-black text-black"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'جاري الفحص...' : 'تشغيل الفحص الشامل الآن'}</span>
        </button>
      </div>

      {!report ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-10 text-center text-xs text-zinc-400">
          اضغط على «تشغيل الفحص الشامل الآن» لعرض تقرير الحالة الفعلي لكل مكونات المنظومة
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-1">
              <span className="text-xs text-zinc-400">حالة الخادم والربط اللحظي</span>
              <div className="text-sm font-black text-emerald-400">
                {report.serverHealthy ? 'يعمل بكفاءة ✅' : 'متوقف'}
              </div>
              <div className="text-[11px] text-zinc-400 font-mono">
                الأجهزة المتصلة: {report.activeSseClients} · Realtime:{' '}
                {report.supabaseRealtimeActive ? 'نشط ⚡' : 'احتياطي SSE'}
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-1">
              <span className="text-xs text-zinc-400">قارئ البوليصة بالذكاء الاصطناعي</span>
              <div className={`text-sm font-black ${report.aiScannerConfigured ? 'text-emerald-400' : 'text-amber-300'}`}>
                {report.aiScannerConfigured ? 'مفعل وجاهز ✅' : 'غير مضبوط'}
              </div>
              <div className="text-[11px] text-zinc-500">محرك قراءة الكاميرا</div>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-1">
              <span className="text-xs text-zinc-400">قاعدة البيانات ومخزن الصور السحابي</span>
              <div className={`text-sm font-black ${report.supabaseTablesReady ? 'text-emerald-400' : 'text-amber-300'}`}>
                {report.supabaseTablesReady
                  ? 'جداول SQL ومخزن الصور متصل ✅'
                  : report.cloudStorageActive
                  ? 'مخزن الصور متصل (بانتظار SQL) ⚠️'
                  : 'تخزين الخادم المحلي'}
              </div>
              <div className="text-[11px] text-zinc-400 font-mono">
                ملفات محفوظة: {report.counts.mediaFiles} ({Math.round(report.uploadsBytes / 1024)} KB)
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-1">
              <span className="text-xs text-zinc-400">إحصائيات القاعدة</span>
              <div className="text-sm font-black text-amber-300 font-mono">
                {report.counts.missions} بيك أب · {report.counts.deliveries} تسليم
              </div>
              <div className="text-[11px] text-zinc-400 font-mono">
                مناديب: {report.counts.couriers} · سائقين: {report.counts.drivers ?? 0} · موظفين: {report.counts.employees} · تجار: {report.counts.merchants}
              </div>
            </div>
          </div>

          {(report.supabasePermissionDenied || report.supabaseKeyRole === 'anon') && (
            <div className="rounded-2xl border border-red-500/50 bg-red-950/40 p-4 text-xs text-red-200 space-y-1.5">
              <div className="font-black text-red-300">
                تنبيه صلاحيات قاعدة البيانات (permission denied for table profiles)
              </div>
              {report.supabaseKeyRole === 'anon' ? (
                <p>
                  المفتاح المضبوط في <span className="font-mono" dir="ltr">SUPABASE_SERVICE_ROLE_KEY</span> يحمل صلاحية{' '}
                  <span className="font-mono" dir="ltr">anon</span> وليس <span className="font-mono" dir="ltr">service_role</span>. يرجى تحديثه بمفتاح{' '}
                  <span className="font-mono" dir="ltr">service_role</span> السري من إعدادات مشروع Supabase.
                </p>
              ) : (
                <p>
                  يرجى تشغيل كود SQL المحدّث في <span className="font-mono" dir="ltr">supabase/schema.sql</span> داخل{' '}
                  Supabase SQL Editor لتفعيل صلاحيات <span className="font-mono" dir="ltr">GRANT ALL ... TO service_role</span>.
                </p>
              )}
            </div>
          )}

          {!report.supabaseTablesReady && report.missingTables && report.missingTables.length > 0 && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200 space-y-1">
              <div className="font-black">تنبيه: جداول قاعدة البيانات غير منشأة في SQL Editor بعد</div>
              <p className="text-zinc-300">
                الصق كود SQL المرسل في Supabase SQL Editor واضغط Run لتفعيل الحفظ المباشر في الجداول التالية:{' '}
                <span className="font-mono text-amber-300" dir="ltr">
                  {report.missingTables.join(', ')}
                </span>
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* 14. إدارة المستخدمين (فصل مناديب الشحن عن السائقين + موظفين + تجار) */
export const UsersManagementPanel: React.FC<SharedPanelProps> = ({
  token,
  couriers,
  drivers,
  employees,
  merchants,
  onRefresh,
  showToast,
}) => {
  const [subTab, setSubTab] = useState<'couriers' | 'drivers' | 'employees' | 'merchants'>('couriers');

  // Courier form (independent: Name, Username, Phone, Password, Route/Zone)
  const [cFullName, setCFullName] = useState('');
  const [cUsername, setCUsername] = useState('');
  const [cPassword, setCPassword] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cZone, setCZone] = useState('');

  // Driver form (independent: Name, Username, Phone, Password, Vehicle Type & Plate)
  const [dFullName, setDFullName] = useState('');
  const [dUsername, setDUsername] = useState('');
  const [dPassword, setDPassword] = useState('');
  const [dPhone, setDPhone] = useState('');
  const [dVehicleType, setDVehicleType] = useState('');
  const [dVehiclePlate, setDVehiclePlate] = useState('');

  // Employee form (staff sharing Admin portal with distinct username & permissions)
  const [eFullName, setEFullName] = useState('');
  const [eUsername, setEUsername] = useState('');
  const [ePassword, setEPassword] = useState('');
  const [ePhone, setEPhone] = useState('');
  const [eJobTitle, setEJobTitle] = useState('مشرف تشغيل');
  const [eTrackCode, setETrackCode] = useState('');
  const [ePermissions, setEPermissions] = useState<EmployeePermission[]>([
    'pickup_orders',
    'pickups_returns',
    'deliveries',
    'field_radar',
    'warehouse',
    'attendance',
  ]);

  // Merchant form
  const [mFullName, setMFullName] = useState('');
  const [mUsername, setMUsername] = useState('');
  const [mPassword, setMPassword] = useState('');
  const [mPhone, setMPhone] = useState('');
  const [mAddress, setMAddress] = useState('');
  const [mZone, setMZone] = useState('');
  const [mTrackCode, setMTrackCode] = useState('');

  const [resetTarget, setResetTarget] = useState<{
    kind: 'couriers' | 'drivers' | 'employees' | 'merchants';
    id: string;
    name: string;
  } | null>(null);
  const [resetPass, setResetPass] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const togglePerm = (perm: EmployeePermission) => {
    setEPermissions((prev) => (prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]));
  };

  const handleCreateCourier = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/admin/couriers', {
        method: 'POST',
        token,
        body: {
          fullName: cFullName,
          username: cUsername,
          password: cPassword,
          phone: cPhone,
          zone: cZone,
        },
      });
      setCFullName('');
      setCUsername('');
      setCPassword('');
      setCPhone('');
      setCZone('');
      await onRefresh();
      showToast('success', 'تم إنشاء حساب مندوب الشحن وحفظه بنجاح ✅');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر الإنشاء.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/admin/drivers', {
        method: 'POST',
        token,
        body: {
          fullName: dFullName,
          username: dUsername,
          password: dPassword,
          phone: dPhone,
          vehicleType: dVehicleType,
          vehiclePlate: dVehiclePlate,
        },
      });
      setDFullName('');
      setDUsername('');
      setDPassword('');
      setDPhone('');
      setDVehicleType('');
      setDVehiclePlate('');
      await onRefresh();
      showToast('success', 'تم إنشاء حساب السائق والمركبة وحفظه بنجاح 🚐');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر الإنشاء.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/admin/employees', {
        method: 'POST',
        token,
        body: {
          fullName: eFullName,
          username: eUsername,
          password: ePassword,
          phone: ePhone,
          jobTitle: eJobTitle,
          trackAccountCode: eTrackCode,
          permissions: ePermissions,
        },
      });
      setEFullName('');
      setEUsername('');
      setEPassword('');
      setEPhone('');
      setETrackCode('');
      await onRefresh();
      showToast('success', 'تم إضافة يوزر الموظف بنجاح (يدخل من بوابة المالك والموظفين).');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر الإنشاء.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateMerchant = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/admin/merchants', {
        method: 'POST',
        token,
        body: {
          fullName: mFullName,
          username: mUsername,
          password: mPassword,
          phone: mPhone,
          address: mAddress,
          zone: mZone,
          trackAccountCode: mTrackCode,
        },
      });
      setMFullName('');
      setMUsername('');
      setMPassword('');
      setMPhone('');
      setMAddress('');
      setMZone('');
      setMTrackCode('');
      await onRefresh();
      showToast('success', 'تم إنشاء حساب التاجر وأكونت التراك بنجاح.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر الإنشاء.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (
    kind: 'couriers' | 'drivers' | 'employees' | 'merchants',
    id: string,
    currentActive: boolean,
  ) => {
    try {
      await apiRequest(`/api/admin/${kind}/${id}`, {
        method: 'PATCH',
        token,
        body: { isActive: !currentActive },
      });
      await onRefresh();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر تحديث الحالة.');
    }
  };

  const handleResetPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    try {
      await apiRequest(`/api/admin/${resetTarget.kind}/${resetTarget.id}`, {
        method: 'PATCH',
        token,
        body: { password: resetPass },
      });
      setResetTarget(null);
      setResetPass('');
      showToast('success', 'تم تغيير كلمة المرور بنجاح.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر التغيير.');
    }
  };

  const copyHint = async (username: string, roleLabel: string) => {
    try {
      await navigator.clipboard.writeText(`دخول ${roleLabel}\nاسم المستخدم: ${username}\nالرابط: ${window.location.origin}`);
      showToast('success', 'تم نسخ بيانات الدخول.');
    } catch {
      showToast('error', 'تعذر النسخ.');
    }
  };

  return (
    <div className="space-y-6 text-right">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white">إدارة المستخدمين والصلاحيات</h2>
          <p className="text-xs text-zinc-400">
            حسابات منفصلة لكل من مناديب الشحن، السائقين والمركبات، الموظفين (بصلاحيات مخصصة)، والتجار بأكونت تراك
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs">
          <button
            type="button"
            onClick={() => setSubTab('couriers')}
            className={`px-3 py-1.5 rounded-lg font-bold ${
              subTab === 'couriers' ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            🚚 مناديب الشحن ({couriers.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('drivers')}
            className={`px-3 py-1.5 rounded-lg font-bold ${
              subTab === 'drivers' ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            🚐 السائقين ({drivers.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('employees')}
            className={`px-3 py-1.5 rounded-lg font-bold ${
              subTab === 'employees' ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            👔 الموظفين ({employees.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('merchants')}
            className={`px-3 py-1.5 rounded-lg font-bold ${
              subTab === 'merchants' ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            🏪 التجار ({merchants.length})
          </button>
        </div>
      </div>

      {subTab === 'couriers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={(e) => void handleCreateCourier(e)} className="lg:col-span-5 rounded-2xl border border-amber-500/25 bg-zinc-950 p-5 space-y-3">
            <h3 className="text-sm font-black text-white border-b border-zinc-800 pb-2 flex items-center gap-1.5">
              <UserPlus className="h-4 w-4 text-amber-400" />
              <span>إضافة مندوب شحن</span>
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={cFullName}
                onChange={(e) => setCFullName(e.target.value)}
                placeholder="الاسم الكامل للمندوب"
                className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                required
                dir="ltr"
                value={cUsername}
                onChange={(e) => setCUsername(e.target.value)}
                placeholder="اسم المستخدم (username)"
                className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-white"
              />
              <input
                type="tel"
                dir="ltr"
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                placeholder="رقم الهاتف"
                className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-white"
              />
              <input
                type="password"
                required
                minLength={6}
                dir="ltr"
                value={cPassword}
                onChange={(e) => setCPassword(e.target.value)}
                placeholder="كلمة المرور (6+)"
                className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-white"
              />
              <input
                type="text"
                value={cZone}
                onChange={(e) => setCZone(e.target.value)}
                placeholder="خط السير / المنطقة (مثال: مدينة نصر)"
                className="col-span-2 rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white"
              />
            </div>
            <button type="submit" disabled={submitting} className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-black text-xs">
              {submitting ? 'جاري الحفظ...' : 'إنشاء حساب مندوب الشحن'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-zinc-800 bg-zinc-950 divide-y divide-zinc-800">
            {couriers.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">لا يوجد مناديب شحن مضافون بعد</div>
            ) : (
              couriers.map((c) => (
                <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-1">
                    <div className="font-bold text-white">
                      {c.fullName} <span className="font-mono text-amber-400">@{c.username}</span>{' '}
                      <span className={c.isActive ? 'text-emerald-400' : 'text-red-400'}>{c.isActive ? '· نشط' : '· موقوف'}</span>
                    </div>
                    <div className="text-zinc-400">
                      خط السير/المنطقة: <b className="text-amber-300">{c.zone || 'عام'}</b> · الهاتف:{' '}
                      <span className="font-mono">{c.phone || '—'}</span>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => void copyHint(c.username, 'المندوب')} className="rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-zinc-300">
                      <ClipboardCopy className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => setResetTarget({ kind: 'couriers', id: c.id, name: c.fullName })} className="rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-amber-300">
                      <KeyRound className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => void handleToggleActive('couriers', c.id, c.isActive)} className="rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-zinc-200">
                      {c.isActive ? <UserX className="h-3.5 w-3.5 text-red-400" /> : <UserCheck className="h-3.5 w-3.5 text-emerald-400" />}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'drivers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={(e) => void handleCreateDriver(e)} className="lg:col-span-5 rounded-2xl border border-sky-500/25 bg-zinc-950 p-5 space-y-3">
            <h3 className="text-sm font-black text-white border-b border-zinc-800 pb-2 flex items-center gap-1.5">
              <Truck className="h-4 w-4 text-sky-400" />
              <span>إضافة سائق مستقل والمركبة</span>
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={dFullName}
                onChange={(e) => setDFullName(e.target.value)}
                placeholder="اسم السائق الكامل"
                className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                required
                dir="ltr"
                value={dUsername}
                onChange={(e) => setDUsername(e.target.value)}
                placeholder="اسم المستخدم (username)"
                className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-white"
              />
              <input
                type="tel"
                dir="ltr"
                value={dPhone}
                onChange={(e) => setDPhone(e.target.value)}
                placeholder="رقم هاتف السائق"
                className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-white"
              />
              <input
                type="password"
                required
                minLength={6}
                dir="ltr"
                value={dPassword}
                onChange={(e) => setDPassword(e.target.value)}
                placeholder="كلمة المرور (6+)"
                className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-white"
              />
              <input
                type="text"
                value={dVehicleType}
                onChange={(e) => setDVehicleType(e.target.value)}
                placeholder="نوع السيارة (فان / سوزوكي / ربع نقل)"
                className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                value={dVehiclePlate}
                onChange={(e) => setDVehiclePlate(e.target.value)}
                placeholder="رقم اللوحة (ط ص ع 4821)"
                className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-amber-300 font-semibold"
              />
            </div>
            <button type="submit" disabled={submitting} className="w-full py-2.5 rounded-xl bg-gradient-to-r from-sky-400 to-amber-400 text-black font-black text-xs">
              {submitting ? 'جاري الحفظ...' : 'إنشاء حساب السائق والسيارة'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-zinc-800 bg-zinc-950 divide-y divide-zinc-800">
            {drivers.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">لا يوجد سائقون مسجلون بعد</div>
            ) : (
              drivers.map((d) => (
                <div key={d.id} className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-1">
                    <div className="font-bold text-white">
                      {d.fullName} <span className="font-mono text-sky-400">@{d.username}</span>{' '}
                      <span className={d.isActive ? 'text-emerald-400' : 'text-red-400'}>{d.isActive ? '· نشط' : '· موقوف'}</span>
                    </div>
                    <div className="text-zinc-400">
                      نوع السيارة: <b className="text-zinc-200">{d.vehicleType || '—'}</b> · رقم اللوحة:{' '}
                      <b className="font-mono text-amber-300">{d.vehiclePlate || '—'}</b> · الهاتف:{' '}
                      <span className="font-mono">{d.phone || '—'}</span>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => void copyHint(d.username, 'السائق')} className="rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-zinc-300">
                      <ClipboardCopy className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => setResetTarget({ kind: 'drivers', id: d.id, name: d.fullName })} className="rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-amber-300">
                      <KeyRound className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => void handleToggleActive('drivers', d.id, d.isActive)} className="rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-zinc-200">
                      {d.isActive ? <UserX className="h-3.5 w-3.5 text-red-400" /> : <UserCheck className="h-3.5 w-3.5 text-emerald-400" />}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'employees' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={(e) => void handleCreateEmployee(e)} className="lg:col-span-5 rounded-2xl border border-amber-500/25 bg-zinc-950 p-5 space-y-3">
            <h3 className="text-sm font-black text-white border-b border-zinc-800 pb-2">
              إضافة يوزر موظف (يدخل من بوابة المالك والموظفين)
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <input type="text" required value={eFullName} onChange={(e) => setEFullName(e.target.value)} placeholder="اسم الموظف الكامل" className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white" />
              <input type="text" required dir="ltr" value={eUsername} onChange={(e) => setEUsername(e.target.value)} placeholder="username" className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-white" />
              <input type="password" required minLength={6} dir="ltr" value={ePassword} onChange={(e) => setEPassword(e.target.value)} placeholder="كلمة المرور (6+)" className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-white" />
              <input type="text" value={eJobTitle} onChange={(e) => setEJobTitle(e.target.value)} placeholder="المسمى الوظيفي" className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white" />
              <input type="tel" dir="ltr" value={ePhone} onChange={(e) => setEPhone(e.target.value)} placeholder="رقم الهاتف" className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-white" />
              <input type="text" dir="ltr" value={eTrackCode} onChange={(e) => setETrackCode(e.target.value)} placeholder="أكونت تراك مخصص (اختياري)" className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-amber-300" />
            </div>
            <div className="space-y-1.5 pt-1">
              <label className="text-xs font-bold text-amber-300 block">صلاحيات الموظف:</label>
              <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto bg-black p-2.5 rounded-xl border border-zinc-800">
                {PERMISSION_LABELS.map((p) => (
                  <label key={p.key} className="flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ePermissions.includes(p.key)}
                      onChange={() => togglePerm(p.key)}
                      className="accent-amber-500"
                    />
                    <span className="truncate">{p.label}</span>
                  </label>
                ))}
              </div>
            </div>
            <button type="submit" disabled={submitting} className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-black text-xs">
              {submitting ? 'جاري الإنشاء...' : 'إنشاء حساب الموظف'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-zinc-800 bg-zinc-950 divide-y divide-zinc-800">
            {employees.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">لا يوجد موظفون بعد</div>
            ) : (
              employees.map((emp) => (
                <div key={emp.id} className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-1">
                    <div className="font-bold text-white">
                      {emp.fullName} <span className="font-mono text-amber-400">@{emp.username}</span>{' '}
                      <span className={emp.isActive ? 'text-emerald-400' : 'text-red-400'}>{emp.isActive ? '· نشط' : '· موقوف'}</span>
                    </div>
                    <div className="text-zinc-400">
                      {emp.jobTitle} · الصلاحيات: {emp.permissions.length} قسم
                      {emp.trackAccountCode ? ` · تراك: ${emp.trackAccountCode}` : ''}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => void copyHint(emp.username, 'الموظف')} className="rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-zinc-300">
                      <ClipboardCopy className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => setResetTarget({ kind: 'employees', id: emp.id, name: emp.fullName })} className="rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-amber-300">
                      <KeyRound className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => void handleToggleActive('employees', emp.id, emp.isActive)} className="rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-zinc-200">
                      {emp.isActive ? <UserX className="h-3.5 w-3.5 text-red-400" /> : <UserCheck className="h-3.5 w-3.5 text-emerald-400" />}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'merchants' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={(e) => void handleCreateMerchant(e)} className="lg:col-span-5 rounded-2xl border border-amber-500/25 bg-zinc-950 p-5 space-y-3">
            <h3 className="text-sm font-black text-white border-b border-zinc-800 pb-2">
              إنشاء حساب تاجر + أكونت تراك
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <input type="text" required value={mFullName} onChange={(e) => setMFullName(e.target.value)} placeholder="اسم المتجر / التاجر" className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white" />
              <input type="text" required dir="ltr" value={mUsername} onChange={(e) => setMUsername(e.target.value)} placeholder="username" className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-white" />
              <input type="password" required minLength={6} dir="ltr" value={mPassword} onChange={(e) => setMPassword(e.target.value)} placeholder="كلمة المرور (6+)" className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-white" />
              <input type="tel" dir="ltr" value={mPhone} onChange={(e) => setMPhone(e.target.value)} placeholder="رقم الهاتف" className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-white" />
              <input type="text" value={mAddress} onChange={(e) => setMAddress(e.target.value)} placeholder="عنوان المتجر" className="col-span-2 rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white" />
              <input type="text" value={mZone} onChange={(e) => setMZone(e.target.value)} placeholder="المنطقة" className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white" />
              <input type="text" dir="ltr" value={mTrackCode} onChange={(e) => setMTrackCode(e.target.value)} placeholder="كود التراك (TRK-1001)" className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-amber-300" />
            </div>
            <button type="submit" disabled={submitting} className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-black text-xs">
              {submitting ? 'جاري الإنشاء...' : 'إنشاء حساب التاجر'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-zinc-800 bg-zinc-950 divide-y divide-zinc-800">
            {merchants.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">لا يوجد تجار مسجلون</div>
            ) : (
              merchants.map((m) => (
                <div key={m.id} className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-1">
                    <div className="font-bold text-white">
                      {m.fullName} <span className="font-mono text-amber-400">@{m.username}</span>{' '}
                      <span className="font-mono text-emerald-400">({m.trackAccountCode})</span>
                    </div>
                    <div className="text-zinc-400">{m.address} · {m.phone}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => void copyHint(m.username, 'التاجر')} className="rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-zinc-300">
                      <ClipboardCopy className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => setResetTarget({ kind: 'merchants', id: m.id, name: m.fullName })} className="rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-amber-300">
                      <KeyRound className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => void handleToggleActive('merchants', m.id, m.isActive)} className="rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-zinc-200">
                      {m.isActive ? <UserX className="h-3.5 w-3.5 text-red-400" /> : <UserCheck className="h-3.5 w-3.5 text-emerald-400" />}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-700 bg-zinc-950 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
              <h3 className="text-sm font-bold text-white">تغيير كلمة مرور {resetTarget.name}</h3>
              <button type="button" onClick={() => setResetTarget(null)} className="text-zinc-400 hover:text-white">✕</button>
            </div>
            <form onSubmit={(e) => void handleResetPass(e)} className="space-y-3">
              <input
                type="password"
                required
                minLength={6}
                dir="ltr"
                value={resetPass}
                onChange={(e) => setResetPass(e.target.value)}
                placeholder="كلمة المرور الجديدة"
                className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-xs font-mono text-white"
              />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-amber-500 text-black font-black text-xs">
                حفظ كلمة المرور
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

/* 15. ضبط المصنع والإعدادات الشاملة (تعديل كل شيء في البرنامج) */
export const SettingsFactoryPanel: React.FC<SharedPanelProps> = ({
  token,
  user,
  settings,
  onRefresh,
  showToast,
  onSessionUpdated,
}) => {
  const [companyName, setCompanyName] = useState(settings.companyName);
  const [companyLogoEmoji, setCompanyLogoEmoji] = useState(settings.companyLogoEmoji);
  const [companySubtitle, setCompanySubtitle] = useState(settings.companySubtitle);
  const [announcementBanner, setAnnouncementBanner] = useState(settings.announcementBanner);
  const [loginWelcomeTitle, setLoginWelcomeTitle] = useState(settings.loginWelcomeTitle);
  const [loginWelcomeSubtitle, setLoginWelcomeSubtitle] = useState(settings.loginWelcomeSubtitle);

  const [pickupLabel, setPickupLabel] = useState(settings.pickupLabel);
  const [pullLabel, setPullLabel] = useState(settings.pullLabel);
  const [returnLabel, setReturnLabel] = useState(settings.returnLabel);
  const [courierAppTitle, setCourierAppTitle] = useState(settings.courierAppTitle);
  const [merchantPortalTitle, setMerchantPortalTitle] = useState(settings.merchantPortalTitle);
  const [currencyLabel, setCurrencyLabel] = useState(settings.currencyLabel);

  const [receiptHeaderText, setReceiptHeaderText] = useState(settings.receiptHeaderText);
  const [receiptFooterText, setReceiptFooterText] = useState(settings.receiptFooterText);
  const [dispatchNoteTemplate, setDispatchNoteTemplate] = useState(settings.dispatchNoteTemplate);
  const [whatsappTemplate, setWhatsappTemplate] = useState(settings.whatsappTemplate);

  const [reasons, setReasons] = useState<string[]>(settings.customReasons);
  const [newReason, setNewReason] = useState('');
  const [conditions, setConditions] = useState<string[]>(settings.shipmentConditions);
  const [newCondition, setNewCondition] = useState('');
  const [zones, setZones] = useState<string[]>(settings.warehouseZones);
  const [newZone, setNewZone] = useState('');

  const [defaultExpectedCount, setDefaultExpectedCount] = useState(String(settings.defaultExpectedCount));
  const [gpsPollIntervalSec, setGpsPollIntervalSec] = useState(String(settings.gpsPollIntervalSec));
  const [maxCodLimit, setMaxCodLimit] = useState(String(settings.maxCodLimit));
  const [accentTheme, setAccentTheme] = useState<SystemSettings['accentTheme']>(settings.accentTheme);

  const [requireProductPhoto, setRequireProductPhoto] = useState(settings.requireProductPhoto);
  const [requireSignature, setRequireSignature] = useState(settings.requireSignature);
  const [enableWhatsAppShare, setEnableWhatsAppShare] = useState(settings.enableWhatsAppShare);
  const [autoArchiveAfterHub, setAutoArchiveAfterHub] = useState(settings.autoArchiveAfterHub);
  const [allowMerchantLocationLink, setAllowMerchantLocationLink] = useState(settings.allowMerchantLocationLink);
  const [allowCourierQuickScan, setAllowCourierQuickScan] = useState(settings.allowCourierQuickScan);
  const [allowAutoWaybillCamera, setAllowAutoWaybillCamera] = useState(settings.allowAutoWaybillCamera);
  const [saving, setSaving] = useState(false);

  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetScope, setResetScope] = useState<'operations' | 'full'>('operations');
  const [resetting, setResetting] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);

  // Owner Credentials Settings State
  const [ownerFullName, setOwnerFullName] = useState(user.fullName);
  const [ownerUsername, setOwnerUsername] = useState(user.username);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newOwnerPassword, setNewOwnerPassword] = useState('');
  const [confirmOwnerPassword, setConfirmOwnerPassword] = useState('');
  const [updatingOwnerCreds, setUpdatingOwnerCreds] = useState(false);

  const lastSyncedSettingsJsonRef = useRef<string>(JSON.stringify(settings));

  useEffect(() => {
    const incomingJson = JSON.stringify(settings);
    if (incomingJson === lastSyncedSettingsJsonRef.current) return;
    lastSyncedSettingsJsonRef.current = incomingJson;
    setCompanyName(settings.companyName);
    setCompanyLogoEmoji(settings.companyLogoEmoji);
    setCompanySubtitle(settings.companySubtitle);
    setAnnouncementBanner(settings.announcementBanner);
    setLoginWelcomeTitle(settings.loginWelcomeTitle);
    setLoginWelcomeSubtitle(settings.loginWelcomeSubtitle);
    setPickupLabel(settings.pickupLabel);
    setPullLabel(settings.pullLabel);
    setReturnLabel(settings.returnLabel);
    setCourierAppTitle(settings.courierAppTitle);
    setMerchantPortalTitle(settings.merchantPortalTitle);
    setCurrencyLabel(settings.currencyLabel);
    setReceiptHeaderText(settings.receiptHeaderText);
    setReceiptFooterText(settings.receiptFooterText);
    setDispatchNoteTemplate(settings.dispatchNoteTemplate);
    setWhatsappTemplate(settings.whatsappTemplate);
    setReasons(settings.customReasons);
    setConditions(settings.shipmentConditions);
    setZones(settings.warehouseZones);
    setDefaultExpectedCount(String(settings.defaultExpectedCount));
    setGpsPollIntervalSec(String(settings.gpsPollIntervalSec));
    setMaxCodLimit(String(settings.maxCodLimit));
    setAccentTheme(settings.accentTheme);
    setRequireProductPhoto(settings.requireProductPhoto);
    setRequireSignature(settings.requireSignature);
    setEnableWhatsAppShare(settings.enableWhatsAppShare);
    setAutoArchiveAfterHub(settings.autoArchiveAfterHub);
    setAllowMerchantLocationLink(settings.allowMerchantLocationLink);
    setAllowCourierQuickScan(settings.allowCourierQuickScan);
    setAllowAutoWaybillCamera(settings.allowAutoWaybillCamera);
  }, [settings]);

  const handleUpdateOwnerCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      showToast('error', 'يرجى إدخال كلمة المرور الحالية للتأكيد.');
      return;
    }
    if (newOwnerPassword && newOwnerPassword !== confirmOwnerPassword) {
      showToast('error', 'كلمتا المرور الجديدتان غير متطابقتين.');
      return;
    }
    setUpdatingOwnerCreds(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: AuthUser;
        envPasscodeActive?: boolean;
      }>('/api/admin/account', {
        method: 'PATCH',
        token,
        body: {
          currentPassword,
          newUsername: ownerUsername.trim().toLowerCase(),
          newPassword: newOwnerPassword.trim() || undefined,
          fullName: ownerFullName.trim(),
        },
      });
      onSessionUpdated?.(res.token, res.user);
      setCurrentPassword('');
      setNewOwnerPassword('');
      setConfirmOwnerPassword('');
      await onRefresh();
      showToast(
        'success',
        `تم تحديث بيانات دخول المالك (@${res.user.username}) وحفظها في قاعدة البيانات ✅`,
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر تحديث بيانات دخول المالك.');
    } finally {
      setUpdatingOwnerCreds(false);
    }
  };

  const handleDownloadBackup = async () => {
    setBackupBusy(true);
    try {
      const res = await apiRequest<{ exportedAt: string; backup: unknown }>('/api/admin/backup', { token });
      const blob = new Blob([JSON.stringify(res.backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fastpickup-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('success', 'تم تنزيل نسخة احتياطية كاملة من البيانات والإعدادات ✅');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر تنزيل النسخة الاحتياطية.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      await apiRequest('/api/admin/restore', {
        method: 'POST',
        token,
        body: { backup: parsed },
      });
      await onRefresh();
      showToast('success', 'تمت استعادة النسخة الاحتياطية وحفظ كل البيانات بنجاح ✅');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'ملف النسخة الاحتياطية غير صالح.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PATCH',
        token,
        body: {
          companyName,
          companyLogoEmoji,
          companySubtitle,
          announcementBanner,
          loginWelcomeTitle,
          loginWelcomeSubtitle,
          pickupLabel,
          pullLabel,
          returnLabel,
          courierAppTitle,
          merchantPortalTitle,
          currencyLabel,
          receiptHeaderText,
          receiptFooterText,
          dispatchNoteTemplate,
          whatsappTemplate,
          customReasons: reasons,
          shipmentConditions: conditions,
          warehouseZones: zones,
          defaultExpectedCount: Number(defaultExpectedCount) || 5,
          gpsPollIntervalSec: Number(gpsPollIntervalSec) || 6,
          maxCodLimit: Number(maxCodLimit) || 50000,
          accentTheme,
          requireProductPhoto,
          requireSignature,
          enableWhatsAppShare,
          autoArchiveAfterHub,
          allowMerchantLocationLink,
          allowCourierQuickScan,
          allowAutoWaybillCamera,
        },
      });
      await onRefresh();
      showToast('success', 'تم حفظ جميع الإعدادات وتطبيقها على كل البوابات والأجهزة فوراً ✅');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر حفظ الإعدادات.');
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreDefaults = async () => {
    setSaving(true);
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PATCH',
        token,
        body: {
          companyName: 'FastPickup',
          companyLogoEmoji: '🚚',
          companySubtitle: 'الإدارة المركزية الذكية للشحن والتحصيل والبيك أب',
          announcementBanner: '',
          loginWelcomeTitle: 'تسجيل الدخول الآمن للمنظومة',
          loginWelcomeSubtitle: 'اختر بوابتك للدخول إلى النظام الموحد والربط الفوري بين الأجهزة',
          receiptHeaderText: 'إيصال استلام وتوثيق شحنات',
          receiptFooterText: 'شكراً لتعاملكم معنا — إدارة العمليات والتحصيل',
          dispatchNoteTemplate: 'يرجى التأكد من تغليف الطرود ومطابقة أرقام البوالص بالكاميرا قبل المغادرة.',
          whatsappTemplate: 'إيصال استلام شحنات {company} | كود: {receipt} | عدد: {count} | تحصيل: {total}',
          pickupLabel: 'بيك أب',
          pullLabel: 'سحب شحنة',
          returnLabel: 'مرتجع',
          courierAppTitle: 'تطبيق المندوب والسائق الميداني',
          merchantPortalTitle: 'بوابة التاجر الذكية',
          currencyLabel: 'ج.م',
          customReasons: [
            'التاجر غير متواجد أو المحل مغلق',
            'الشحنات غير جاهزة للتسليم',
            'تم تأجيل الموعد بطلب التاجر',
            'رفض التاجر تسليم الشحنة (كنسل)',
            'عدم الرد على الهاتف',
          ],
          shipmentConditions: [
            'حالة الشحنة: سليمة ومغلّفة ✅',
            'فحص وتسكين بالمخزن 📦',
            'ملاحظة / تلف بالتغليف ⚠️',
            'شحنة قابلة للكسر 🔒',
          ],
          warehouseZones: ['A-01', 'A-02', 'B-01', 'B-02', 'C-المرتجعات'],
          defaultExpectedCount: 5,
          gpsPollIntervalSec: 6,
          maxCodLimit: 50000,
          requireProductPhoto: true,
          requireSignature: true,
          enableWhatsAppShare: true,
          autoArchiveAfterHub: false,
          allowMerchantLocationLink: true,
          allowCourierQuickScan: true,
          allowAutoWaybillCamera: true,
          accentTheme: 'amber',
        },
      });
      await onRefresh();
      showToast('success', 'تمت استعادة الإعدادات الافتراضية دون المساس بالعمليات أو المستخدمين ✅');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر استعادة الإعدادات.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddReason = () => {
    if (!newReason.trim()) return;
    setReasons((prev) => [...prev, newReason.trim()]);
    setNewReason('');
  };

  const handleAddCondition = () => {
    if (!newCondition.trim()) return;
    setConditions((prev) => [...prev, newCondition.trim()]);
    setNewCondition('');
  };

  const handleAddZone = () => {
    if (!newZone.trim()) return;
    setZones((prev) => [...prev, newZone.trim()]);
    setNewZone('');
  };

  const handleFactoryReset = async () => {
    if (resetConfirmText.trim() !== 'تأكيد') {
      showToast('error', 'اكتب كلمة «تأكيد» أولاً لإتمام ضبط المصنع.');
      return;
    }
    setResetting(true);
    try {
      await apiRequest('/api/admin/factory-reset', {
        method: 'POST',
        token,
        body: { scope: resetScope },
      });
      setResetConfirmText('');
      await onRefresh();
      showToast('success', 'تم تنفيذ إعادة ضبط المصنع بنجاح 🔄');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر تنفيذ ضبط المصنع.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6 text-right">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Settings className="h-5 w-5 text-amber-400" />
            <span>الإعدادات الشاملة وضبط المصنع</span>
          </h2>
          <p className="text-xs text-zinc-400">
            تحكم وتعديل كامل في كل نصوص البرنامج، الشعار، مسميات السحب والبيك أب والمرتجع، العملة، قوائم الكاميرا والمخزن، وصلاحيات البوابات
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleRestoreDefaults()}
          className="rounded-xl border border-zinc-700 bg-zinc-900 hover:border-amber-500/40 px-3.5 py-2 text-xs font-bold text-zinc-200 inline-flex items-center gap-1.5"
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-400" />
          <span>استعادة نصوص الإعدادات الافتراضية</span>
        </button>
      </div>

      <form onSubmit={(e) => void handleSaveSettings(e)} className="rounded-2xl border border-amber-500/25 bg-zinc-950 p-5 space-y-6">
        {/* Section 1: Identity & Login Texts */}
        <div className="space-y-3">
          <h3 className="text-xs font-black text-amber-300 border-b border-zinc-800 pb-2">
            1. الهوية والشعار ونصوص شاشة الدخول والإعلان
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
            <div className="md:col-span-4 space-y-1">
              <label className="font-semibold text-zinc-300">اسم المنظومة / الشركة:</label>
              <input type="text" value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white" />
            </div>
            <div className="md:col-span-2 space-y-1">
              <label className="font-semibold text-zinc-300">أيقونة / إيموجي الشعار:</label>
              <input type="text" value={companyLogoEmoji} onChange={(e) => setCompanyLogoEmoji(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-center text-base text-white" />
            </div>
            <div className="md:col-span-6 space-y-1">
              <label className="font-semibold text-zinc-300">الوصف المختصر أسفل الاسم:</label>
              <input type="text" value={companySubtitle} onChange={(e) => setCompanySubtitle(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white" />
            </div>
            <div className="md:col-span-6 space-y-1">
              <label className="font-semibold text-zinc-300">عنوان شاشة تسجيل الدخول:</label>
              <input type="text" value={loginWelcomeTitle} onChange={(e) => setLoginWelcomeTitle(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white" />
            </div>
            <div className="md:col-span-6 space-y-1">
              <label className="font-semibold text-zinc-300">وصف شاشة تسجيل الدخول:</label>
              <input type="text" value={loginWelcomeSubtitle} onChange={(e) => setLoginWelcomeSubtitle(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white" />
            </div>
            <div className="md:col-span-12 space-y-1">
              <label className="font-semibold text-zinc-300">شريط التنبيه / الإعلان العام للمناديب والتجار:</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={announcementBanner}
                  onChange={(e) => setAnnouncementBanner(e.target.value)}
                  placeholder="مثال: يرجى تسليم جميع المرتجعات قبل الساعة 7 مساءً (اتركه فارغاً لإخفاء الشريط)"
                  className="flex-1 rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white"
                />
                {announcementBanner && (
                  <button type="button" onClick={() => setAnnouncementBanner('')} className="px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-red-400 font-bold">
                    مسح
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Section 2: Portals, Operation Type Labels, Currency & Receipts */}
        <div className="space-y-3 border-t border-zinc-800 pt-4">
          <h3 className="text-xs font-black text-amber-300 border-b border-zinc-800 pb-2">
            2. مسميات العمليات والبوابات والعملة وقوالب الإيصال والواتساب
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
            <div className="md:col-span-3 space-y-1">
              <label className="font-semibold text-zinc-300">مسمى البيك أب:</label>
              <input type="text" value={pickupLabel} onChange={(e) => setPickupLabel(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white" />
            </div>
            <div className="md:col-span-3 space-y-1">
              <label className="font-semibold text-zinc-300">مسمى سحب شحنة:</label>
              <input type="text" value={pullLabel} onChange={(e) => setPullLabel(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white" />
            </div>
            <div className="md:col-span-3 space-y-1">
              <label className="font-semibold text-zinc-300">مسمى المرتجع:</label>
              <input type="text" value={returnLabel} onChange={(e) => setReturnLabel(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white" />
            </div>
            <div className="md:col-span-3 space-y-1">
              <label className="font-semibold text-zinc-300">رمز العملة:</label>
              <input type="text" value={currencyLabel} onChange={(e) => setCurrencyLabel(e.target.value)} placeholder="ج.م / ر.س" className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-amber-300 font-bold" />
            </div>
            <div className="md:col-span-6 space-y-1">
              <label className="font-semibold text-zinc-300">عنوان تطبيق المندوب:</label>
              <input type="text" value={courierAppTitle} onChange={(e) => setCourierAppTitle(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white" />
            </div>
            <div className="md:col-span-6 space-y-1">
              <label className="font-semibold text-zinc-300">عنوان بوابة التاجر:</label>
              <input type="text" value={merchantPortalTitle} onChange={(e) => setMerchantPortalTitle(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white" />
            </div>
            <div className="md:col-span-6 space-y-1">
              <label className="font-semibold text-zinc-300">عنوان الإيصال الرسمي:</label>
              <input type="text" value={receiptHeaderText} onChange={(e) => setReceiptHeaderText(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white" />
            </div>
            <div className="md:col-span-6 space-y-1">
              <label className="font-semibold text-zinc-300">تذييل الإيصال:</label>
              <input type="text" value={receiptFooterText} onChange={(e) => setReceiptFooterText(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white" />
            </div>
            <div className="md:col-span-6 space-y-1">
              <label className="font-semibold text-zinc-300">ملاحظة التوجيه الافتراضية للمندوب:</label>
              <input type="text" value={dispatchNoteTemplate} onChange={(e) => setDispatchNoteTemplate(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white" />
            </div>
            <div className="md:col-span-6 space-y-1">
              <label className="font-semibold text-zinc-300">قالب رسالة واتساب (استخدم {'{company} {receipt} {count} {total}'}):</label>
              <input type="text" value={whatsappTemplate} onChange={(e) => setWhatsappTemplate(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white" />
            </div>
          </div>
        </div>

        {/* Section 3: Editable Lists (Reasons, Camera Shipment Conditions, Warehouse Zones) */}
        <div className="space-y-4 border-t border-zinc-800 pt-4">
          <h3 className="text-xs font-black text-amber-300 border-b border-zinc-800 pb-2">
            3. القوائم القابلة للتعديل (زيادة أو مسح)
          </h3>

          {/* Reasons */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-zinc-300 block">أسباب (كنسل / التاجر غير جاهز / تأجيل):</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newReason}
                onChange={(e) => setNewReason(e.target.value)}
                placeholder="إضافة سبب جديد..."
                className="flex-1 rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white"
              />
              <button type="button" onClick={handleAddReason} className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-black">
                <Plus className="h-3.5 w-3.5 inline ml-1" />
                زيادة
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {reasons.map((r, idx) => (
                <span key={idx} className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-black px-3 py-1.5 text-xs text-zinc-200">
                  <span>{r}</span>
                  <button type="button" onClick={() => setReasons((prev) => prev.filter((_, i) => i !== idx))} className="text-red-400 hover:text-red-300">
                    ✕
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Manual Camera Shipment Conditions */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-zinc-300 block">خيارات وصف حالة الشحنة بالكاميرا اليدوية:</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newCondition}
                onChange={(e) => setNewCondition(e.target.value)}
                placeholder="مثال: الشحنة مبللة أو مفتوحة ⚠️"
                className="flex-1 rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white"
              />
              <button type="button" onClick={handleAddCondition} className="rounded-xl bg-sky-400 px-4 py-2 text-xs font-black text-black">
                <Plus className="h-3.5 w-3.5 inline ml-1" />
                زيادة
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {conditions.map((c, idx) => (
                <span key={idx} className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-black px-3 py-1.5 text-xs text-sky-200">
                  <span>{c}</span>
                  <button type="button" onClick={() => setConditions((prev) => prev.filter((_, i) => i !== idx))} className="text-red-400 hover:text-red-300">
                    ✕
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Warehouse Zones */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-zinc-300 block">أرفف ومناطق التسكين بالمخزن:</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newZone}
                onChange={(e) => setNewZone(e.target.value)}
                placeholder="مثال: D-04 أو زون الأجهزة"
                className="flex-1 rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white"
              />
              <button type="button" onClick={handleAddZone} className="rounded-xl bg-emerald-400 px-4 py-2 text-xs font-black text-black">
                <Plus className="h-3.5 w-3.5 inline ml-1" />
                زيادة
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {zones.map((z, idx) => (
                <span key={idx} className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-black px-3 py-1.5 text-xs font-mono text-emerald-300">
                  <span>{z}</span>
                  <button type="button" onClick={() => setZones((prev) => prev.filter((_, i) => i !== idx))} className="text-red-400 hover:text-red-300">
                    ✕
                  </button>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Section 4: Numeric Parameters & Operational Controls */}
        <div className="space-y-4 border-t border-zinc-800 pt-4">
          <h3 className="text-xs font-black text-amber-300 border-b border-zinc-800 pb-2">
            4. قواعد التشغيل والتحكم في GPS والكاميرا والبوابات
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-zinc-300">العدد الافتراضي للطرود:</label>
              <input type="number" min={1} max={500} dir="ltr" value={defaultExpectedCount} onChange={(e) => setDefaultExpectedCount(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 font-mono text-white" />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-zinc-300">فاصل تحديث GPS (ثانية):</label>
              <input type="number" min={2} max={60} dir="ltr" value={gpsPollIntervalSec} onChange={(e) => setGpsPollIntervalSec(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 font-mono text-emerald-300" />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-zinc-300">الحد الأقصى للتحصيل COD:</label>
              <input type="number" min={0} max={500000} dir="ltr" value={maxCodLimit} onChange={(e) => setMaxCodLimit(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 font-mono text-amber-300" />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-zinc-300">لون التمييز المفضل:</label>
              <select value={accentTheme} onChange={(e) => setAccentTheme(e.target.value as SystemSettings['accentTheme'])} className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white">
                <option value="amber">الذهبي الكلاسيكي (الأسود والذهبي)</option>
                <option value="emerald">الزمردي الأخضر</option>
                <option value="sky">الأزرق السماوي</option>
                <option value="rose">الأحمر الياقوتي</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-black p-3 cursor-pointer">
              <input type="checkbox" checked={requireProductPhoto} onChange={(e) => setRequireProductPhoto(e.target.checked)} className="accent-amber-500" />
              <span>إلزام المندوب بتصوير حالة الشحنات يدوياً</span>
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-black p-3 cursor-pointer">
              <input type="checkbox" checked={requireSignature} onChange={(e) => setRequireSignature(e.target.checked)} className="accent-amber-500" />
              <span>إلزام توقيع التاجر باللمس عند الاستلام</span>
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-black p-3 cursor-pointer">
              <input type="checkbox" checked={enableWhatsAppShare} onChange={(e) => setEnableWhatsAppShare(e.target.checked)} className="accent-amber-500" />
              <span>تفعيل مشاركة الإيصال عبر واتساب</span>
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-black p-3 cursor-pointer">
              <input type="checkbox" checked={autoArchiveAfterHub} onChange={(e) => setAutoArchiveAfterHub(e.target.checked)} className="accent-amber-500" />
              <span>أرشفة تلقائية بعد التسكين بالمخزن</span>
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-black p-3 cursor-pointer">
              <input type="checkbox" checked={allowMerchantLocationLink} onChange={(e) => setAllowMerchantLocationLink(e.target.checked)} className="accent-amber-500" />
              <span>السماح للتاجر بإرسال لينك اللوكيشن عند الطلب</span>
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-black p-3 cursor-pointer">
              <input type="checkbox" checked={allowCourierQuickScan} onChange={(e) => setAllowCourierQuickScan(e.target.checked)} className="accent-amber-500" />
              <span>إتاحة السحب التلقائي المتواصل للبوالص لدى المندوب</span>
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-black p-3 cursor-pointer sm:col-span-2 lg:col-span-3">
              <input type="checkbox" checked={allowAutoWaybillCamera} onChange={(e) => setAllowAutoWaybillCamera(e.target.checked)} className="accent-amber-500" />
              <span>تفعيل قراءة التركات والبوالص تلقائياً عبر الكاميرا الذكية في الإدارة والمندوب</span>
            </label>
          </div>
        </div>

        <button type="submit" disabled={saving} className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-black text-xs flex items-center justify-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          <span>{saving ? 'جاري الحفظ...' : 'حفظ جميع الإعدادات وتطبيقها فوراً على كل الأجهزة'}</span>
        </button>
      </form>

      {/* Owner-Only Account Security, Backup & Factory Reset */}
      {user.role === 'admin' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleUpdateOwnerCredentials(e)}
            className="rounded-2xl border border-amber-500/35 bg-zinc-950 p-5 space-y-4"
          >
            <div className="flex items-center gap-2 text-sm font-black text-amber-300">
              <Lock className="h-4 w-4" />
              <span>إعدادات أمان حساب المالك (تغيير اسم المستخدم وكلمة المرور)</span>
            </div>
            <p className="text-xs text-zinc-400">
              عدّل اسم المستخدم أو كلمة المرور الخاصة بالمالك الرئيسي وسيتم تحديثهما فوراً في قاعدة البيانات وتجديد جلستك تلقائياً.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-zinc-300">الاسم الظاهر للمالك:</label>
                <input
                  type="text"
                  required
                  value={ownerFullName}
                  onChange={(e) => setOwnerFullName(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white outline-none focus:border-amber-500"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-zinc-300">اسم المستخدم الجديد (Username):</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={ownerUsername}
                  onChange={(e) => setOwnerUsername(e.target.value)}
                  placeholder="admin"
                  className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 font-mono text-amber-300 outline-none focus:border-amber-500"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-zinc-300">كلمة المرور الحالية (مطلوبة للتأكيد):</label>
                <input
                  type="password"
                  required
                  dir="ltr"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 font-mono text-white outline-none focus:border-amber-500"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-zinc-300">كلمة المرور الجديدة (6 أحرف+، اختياري):</label>
                <input
                  type="password"
                  minLength={6}
                  dir="ltr"
                  value={newOwnerPassword}
                  onChange={(e) => setNewOwnerPassword(e.target.value)}
                  placeholder="اتركه فارغاً للإبقاء على الحالية"
                  className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 font-mono text-white outline-none focus:border-amber-500"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-zinc-300">تأكيد كلمة المرور الجديدة:</label>
                <input
                  type="password"
                  dir="ltr"
                  value={confirmOwnerPassword}
                  onChange={(e) => setConfirmOwnerPassword(e.target.value)}
                  placeholder="أعد كتابة كلمة المرور الجديدة"
                  className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 font-mono text-white outline-none focus:border-amber-500"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={updatingOwnerCreds}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-black text-xs disabled:opacity-50"
                >
                  {updatingOwnerCreds ? 'جاري التحديث...' : 'حفظ اسم المستخدم وكلمة المرور 🔐'}
                </button>
              </div>
            </div>
          </form>

          <div className="rounded-2xl border border-emerald-500/30 bg-zinc-950 p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-black text-emerald-300">
              <Cloud className="h-4 w-4" />
              <span>النسخ الاحتياطي واستعادة البيانات (للمالك فقط)</span>
            </div>
            <p className="text-xs text-zinc-400">
              يتم الحفظ التلقائي على السحابة وقرص الخادم باستمرار، ويمكنك تنزيل نسخة احتياطية كاملة أو استعادتها يدوياً هنا.
            </p>
            <div className="flex flex-wrap gap-3 items-center text-xs">
              <button
                type="button"
                disabled={backupBusy}
                onClick={() => void handleDownloadBackup()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 hover:bg-emerald-500/30 px-4 py-2 font-black text-emerald-300"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{backupBusy ? 'جاري التحضير...' : 'تنزيل نسخة احتياطية كاملة (JSON)'}</span>
              </button>
              <label className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-amber-500/50 px-4 py-2 font-bold text-amber-300 cursor-pointer">
                <RefreshCw className="h-3.5 w-3.5" />
                <span>استعادة من ملف نسخة احتياطية</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  disabled={backupBusy}
                  onChange={(e) => void handleRestoreBackupFile(e)}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="rounded-2xl border border-red-500/30 bg-zinc-950 p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-black text-red-400">
              <RotateCcw className="h-4 w-4" />
              <span>ضبط المصنع (إعادة تهيئة النظام — للمالك فقط)</span>
            </div>
            <p className="text-xs text-zinc-400">
              يمكنك مسح العمليات اليومية فقط مع الإبقاء على المستخدمين والإعدادات، أو إعادة ضبط شامل للمنظومة.
            </p>
            <div className="flex flex-wrap gap-3 items-center text-xs">
              <select
                value={resetScope}
                onChange={(e) => setResetScope(e.target.value as 'operations' | 'full')}
                className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white"
              >
                <option value="operations">تصفير المهام والشحنات وسجل الحضور فقط</option>
                <option value="full">ضبط مصنع شامل (مسح العمليات والمستخدمين والإعدادات)</option>
              </select>
              <input
                type="text"
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                placeholder='اكتب كلمة "تأكيد"'
                className="rounded-xl border border-zinc-800 bg-black px-3 py-2 text-white"
              />
              <button
                type="button"
                disabled={resetting}
                onClick={() => void handleFactoryReset()}
                className="rounded-xl bg-red-600 hover:bg-red-500 px-4 py-2 text-xs font-black text-white"
              >
                <ShieldAlert className="h-3.5 w-3.5 inline ml-1" />
                {resetting ? 'جاري التصفير...' : 'تنفيذ ضبط المصنع'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
