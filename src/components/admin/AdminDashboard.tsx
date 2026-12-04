import React, { useState } from 'react';
import { usePickup } from '../../context/PickupContext';
import { PickupTask, PickupStatus, Courier, Merchant } from '../../types';
import { QuickDispatchBar } from './QuickDispatchBar';
import { CourierRadarMap } from './CourierRadarMap';
import { NewPickupModal } from './NewPickupModal';
import { MerchantModal } from './MerchantModal';
import { CourierModal } from './CourierModal';
import { PrintManifestModal } from './PrintManifestModal';
import { BulkUploadModal } from './BulkUploadModal';
import { ReceiptModal } from '../courier/ReceiptModal';
import { ShipmentsTab } from './ShipmentsTab';
import { CompaniesTab } from './CompaniesTab';
import { WarehouseTab } from './WarehouseTab';
import { AttendanceTab } from './AttendanceTab';
import { UsersTab } from './UsersTab';
import { PrintWaybillModal } from '../shared/PrintWaybillModal';
import { exportPickupsToExcel, exportTableToPDF } from '../../utils/exportUtils';
import {
  Truck,
  Package,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Users,
  Store,
  MapPin,
  Phone,
  Search,
  Filter,
  Download,
  Printer,
  Plus,
  Send,
  Radio,
  Compass,
  ArrowRight,
  ExternalLink,
  Smartphone,
  Eye,
  FileSpreadsheet,
  Edit3,
  Trash2,
  KeyRound,
  UserCheck,
  Shield,
  FileDown
} from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const {
    pickups,
    couriers,
    merchants,
    activityLog,
    companies,
    shipments,
    attendanceRecords,
    appUsers,
    assignCourierToPickup,
    updatePickupStatus,
    deliverTaskToHub,
    setSelectedCourierId,
    setActiveRole,
    deleteMerchant,
    deleteCourier
  } = usePickup();

  // Active view tab
  const [activeTab, setActiveTab] = useState<
    | 'kanban'
    | 'map'
    | 'table'
    | 'shipments'
    | 'companies'
    | 'warehouse'
    | 'attendance'
    | 'users'
    | 'merchants'
    | 'couriers'
    | 'activity'
  >('kanban');

  // Modals state
  const [showNewPickupModal, setShowNewPickupModal] = useState(false);
  const [showMerchantModal, setShowMerchantModal] = useState(false);
  const [editingMerchant, setEditingMerchant] = useState<Merchant | null>(null);
  const [showCourierModal, setShowCourierModal] = useState(false);
  const [editingCourier, setEditingCourier] = useState<Courier | null>(null);
  const [showManifestModal, setShowManifestModal] = useState(false);
  const [showBulkUploadModal, setShowBulkUploadModal] = useState(false);
  const [showWaybillModal, setShowWaybillModal] = useState(false);
  const [viewingReceiptTask, setViewingReceiptTask] = useState<PickupTask | null>(null);

  // Table filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [courierFilter, setCourierFilter] = useState<string>('all');

  // Stats
  const totalPickups = pickups.length;
  const pendingCount = pickups.filter((p) => p.status === 'pending').length;
  const inProgressCount = pickups.filter(
    (p) => p.status === 'assigned' || p.status === 'on_way' || p.status === 'arrived' || p.status === 'counting'
  ).length;
  const pickedUpCount = pickups.filter((p) => p.status === 'picked_up').length;
  const deliveredHubCount = pickups.filter((p) => p.status === 'delivered_to_hub').length;
  const cancelledCount = pickups.filter((p) => p.status === 'cancelled').length;

  const totalExpectedParcels = pickups.reduce((acc, p) => acc + (p.expectedParcelsCount || 0), 0);
  const totalCollectedParcels = pickups.reduce((acc, p) => acc + (p.actualParcelsCount || 0), 0);
  const activeCouriersCount = couriers.filter((c) => c.status === 'active' || c.status === 'busy').length;

  // Filtered pickups for table
  const filteredPickups = pickups.filter((p) => {
    const matchesSearch =
      p.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.merchant.storeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.merchant.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.merchant.phone.includes(searchQuery) ||
      p.merchant.zone.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.courier && p.courier.name.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
    const matchesCourier = courierFilter === 'all' || p.courierId === courierFilter;

    return matchesSearch && matchesStatus && matchesCourier;
  });

  // Export to CSV
  const handleExportCSV = () => {
    const headers = ['كود البيك أب', 'اسم المتجر', 'اسم التاجر', 'الهاتف', 'المنطقة', 'العنوان', 'المندوب', 'الحالة', 'الطرود المتوقعة', 'الطرود الفعلية', 'رقم الإيصال'];
    const rows = filteredPickups.map((p) => [
      p.code,
      `"${p.merchant.storeName}"`,
      `"${p.merchant.name}"`,
      p.merchant.phone,
      `"${p.merchant.zone}"`,
      `"${p.merchant.address}"`,
      `"${p.courier?.name || 'غير مسند'}"`,
      p.status,
      p.expectedParcelsCount,
      p.actualParcelsCount,
      p.receiptNumber || '-'
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `fastpickup-report-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Banner & Action Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2.5">
            <span>لوحة التحكم المركزية وسحب البيك أب</span>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
          </h1>
          <p className="text-xs text-slate-400">
            مراقبة خطوط سير المناديب على الأرض، إسناد وتوزيع عناوين التجار، ومتابعة توريد الطرود لحظة بلحظة
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowWaybillModal(true)}
            disabled={shipments.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-950/80 hover:bg-indigo-900 text-indigo-200 border border-indigo-700/60 text-xs font-semibold transition disabled:opacity-50"
          >
            <Printer className="w-4 h-4 text-indigo-400" />
            <span>طباعة بوليصة شحن</span>
          </button>

          <button
            type="button"
            onClick={() => setShowManifestModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition"
          >
            <Printer className="w-4 h-4 text-cyan-400" />
            <span>طباعة المنافيست اليومي</span>
          </button>

          <button
            type="button"
            onClick={() => setShowMerchantModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition"
          >
            <Store className="w-4 h-4 text-emerald-400" />
            <span>+ إضافة تاجر</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCourierModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition"
          >
            <Users className="w-4 h-4 text-blue-400" />
            <span>+ إضافة مندوب</span>
          </button>

          <button
            type="button"
            onClick={() => setShowBulkUploadModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition"
          >
            <FileSpreadsheet className="w-4 h-4 text-amber-400" />
            <span>رفع CSV مجمع</span>
          </button>

          <button
            type="button"
            onClick={() => setShowNewPickupModal(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-lg shadow-emerald-700/30 transition active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>إسناد بيك أب مفصل</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Total Tasks */}
        <div className="bg-slate-900/90 rounded-2xl p-3.5 border border-slate-800 shadow-md">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>إجمالي البيك أب</span>
            <Clock className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-black text-white font-mono">{totalPickups}</span>
            <span className="text-[10px] text-slate-500">عملية</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-1 font-mono">
            {totalExpectedParcels} طرد مطلوب سحبه
          </div>
        </div>

        {/* Pending */}
        <div className="bg-slate-900/90 rounded-2xl p-3.5 border border-slate-800 shadow-md">
          <div className="flex items-center justify-between text-xs text-amber-400">
            <span>في انتظار الإسناد</span>
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-black text-amber-300 font-mono">{pendingCount}</span>
            <span className="text-[10px] text-slate-500">تاجر</span>
          </div>
          <div className="text-[10px] text-amber-400/80 mt-1">يحتاج توجيه لمندوب</div>
        </div>

        {/* In Progress */}
        <div className="bg-slate-900/90 rounded-2xl p-3.5 border border-slate-800 shadow-md">
          <div className="flex items-center justify-between text-xs text-cyan-400">
            <span>قيد السحب الآن</span>
            <Truck className="w-4 h-4 text-cyan-400 animate-pulse" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-black text-cyan-300 font-mono">{inProgressCount}</span>
            <span className="text-[10px] text-slate-500">في الطريق/وصل</span>
          </div>
          <div className="text-[10px] text-cyan-400/80 mt-1">{activeCouriersCount} مناديب على الأرض</div>
        </div>

        {/* Collected */}
        <div className="bg-slate-900/90 rounded-2xl p-3.5 border border-slate-800 shadow-md">
          <div className="flex items-center justify-between text-xs text-emerald-400">
            <span>تم السحب بالمركبة</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-black text-emerald-400 font-mono">{pickedUpCount}</span>
            <span className="text-[10px] text-slate-500">تاجر</span>
          </div>
          <div className="text-[10px] text-emerald-400/80 mt-1 font-mono">{totalCollectedParcels} طرد ممسوح</div>
        </div>

        {/* Delivered to Hub */}
        <div className="bg-slate-900/90 rounded-2xl p-3.5 border border-slate-800 shadow-md">
          <div className="flex items-center justify-between text-xs text-teal-400">
            <span>وُرّدت للمخزن</span>
            <Building2 className="w-4 h-4 text-teal-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-black text-teal-300 font-mono">{deliveredHubCount}</span>
            <span className="text-[10px] text-slate-500">في الهاب</span>
          </div>
          <div className="text-[10px] text-teal-400/80 mt-1">جاهزة للتوزيع بالمحافظات</div>
        </div>

        {/* Issues / Cancelled */}
        <div className="bg-slate-900/90 rounded-2xl p-3.5 border border-slate-800 shadow-md">
          <div className="flex items-center justify-between text-xs text-rose-400">
            <span>تعذر / ملغي</span>
            <AlertTriangle className="w-4 h-4 text-rose-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-black text-rose-400 font-mono">{cancelledCount}</span>
            <span className="text-[10px] text-slate-500">مشكلة</span>
          </div>
          <div className="text-[10px] text-rose-400/80 mt-1">مغلق أو مؤجل</div>
        </div>
      </div>

      {/* Prominent Quick Dispatch Widget: "ارمي ليهم العناوين" */}
      <QuickDispatchBar onOpenFullModal={() => setShowNewPickupModal(true)} />

      {/* Main Tab Switcher */}
      <div className="flex border-b border-slate-800 bg-slate-950/60 p-1.5 rounded-2xl gap-1 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('kanban')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'kanban'
              ? 'bg-slate-800 text-emerald-400 shadow-sm border border-slate-700'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>مراحل البيك أب الحية (Pipeline)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('map')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'map'
              ? 'bg-slate-800 text-cyan-400 shadow-sm border border-slate-700'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Radio className="w-4 h-4" />
          <span>رادار وتتبع المناديب والتجار (Map Radar)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('table')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'table'
              ? 'bg-slate-800 text-cyan-400 shadow-sm border border-slate-700'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>جدول العمليات والفلترة ({pickups.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('merchants')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'merchants'
              ? 'bg-slate-800 text-cyan-400 shadow-sm border border-slate-700'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Store className="w-4 h-4" />
          <span>دليل التجار ({merchants.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('couriers')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'couriers'
              ? 'bg-slate-800 text-cyan-400 shadow-sm border border-slate-700'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Truck className="w-4 h-4" />
          <span>فريق المناديب ({couriers.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('shipments')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'shipments'
              ? 'bg-slate-800 text-emerald-400 shadow-sm border border-slate-700'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>الشحنات والبوالص ({shipments.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('companies')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'companies'
              ? 'bg-slate-800 text-amber-400 shadow-sm border border-slate-700'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>الشركات ({companies.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('warehouse')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'warehouse'
              ? 'bg-slate-800 text-teal-400 shadow-sm border border-slate-700'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>المخزن (الهاب)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('attendance')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'attendance'
              ? 'bg-slate-800 text-emerald-400 shadow-sm border border-slate-700'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>الحضور ({attendanceRecords.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'users'
              ? 'bg-slate-800 text-cyan-400 shadow-sm border border-slate-700'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>المستخدمين ({appUsers.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('activity')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'activity'
              ? 'bg-slate-800 text-cyan-400 shadow-sm border border-slate-700'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
          <span>سجل العمليات اللحظي ({activityLog.length})</span>
        </button>
      </div>

      {/* TAB 1: KANBAN LIVE PIPELINE */}
      {activeTab === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Column 1: Pending (في الانتظار) */}
          <div className="bg-slate-900/70 rounded-2xl border border-slate-800 p-3 space-y-3 flex flex-col">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>
                <span>في الانتظار (لم يُسند)</span>
              </span>
              <span className="text-xs font-mono font-bold text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full">
                {pickups.filter((p) => p.status === 'pending').length}
              </span>
            </div>

            <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[600px] pr-1">
              {pickups
                .filter((p) => p.status === 'pending')
                .map((task) => (
                  <div
                    key={task.id}
                    className="bg-slate-950 p-3 rounded-xl border border-slate-800 hover:border-amber-500/50 transition space-y-2.5 shadow-sm"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-cyan-300">{task.code}</span>
                      <span className="font-mono text-[10px] text-slate-400">{task.scheduledTime}</span>
                    </div>

                    <div>
                      <h4 className="font-bold text-xs text-white">{task.merchant.storeName}</h4>
                      <p className="text-[11px] text-slate-400">{task.merchant.address}</p>
                      <span className="text-[10px] text-cyan-400 font-medium block mt-0.5">
                        📍 {task.merchant.zone}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-900">
                      <span className="text-[11px] text-slate-400">
                        الطرود: <b className="text-white font-mono">{task.expectedParcelsCount}</b>
                      </span>

                      {/* Quick Assign Dropdown */}
                      <select
                        onChange={(e) => {
                          if (e.target.value) assignCourierToPickup(task.id, e.target.value);
                        }}
                        defaultValue=""
                        className="bg-slate-800 text-[11px] text-amber-300 border border-slate-700 rounded-lg px-2 py-1 outline-none font-medium cursor-pointer"
                      >
                        <option value="" disabled>
                          + إسناد لمندوب
                        </option>
                        {couriers.map((c) => (
                          <option key={c.id} value={c.id} className="bg-slate-900 text-white">
                            {c.name} ({c.zone})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          {/* Column 2: Assigned & En Route (في الطريق) */}
          <div className="bg-slate-900/70 rounded-2xl border border-slate-800 p-3 space-y-3 flex flex-col">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <span className="text-xs font-bold text-blue-300 flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-400 animate-pulse"></span>
                <span>مسند / في الطريق 🚗</span>
              </span>
              <span className="text-xs font-mono font-bold text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full">
                {pickups.filter((p) => p.status === 'assigned' || p.status === 'on_way').length}
              </span>
            </div>

            <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[600px] pr-1">
              {pickups
                .filter((p) => p.status === 'assigned' || p.status === 'on_way')
                .map((task) => (
                  <div
                    key={task.id}
                    className="bg-slate-950 p-3 rounded-xl border border-blue-900/40 hover:border-blue-500/50 transition space-y-2.5 shadow-sm"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-cyan-300">{task.code}</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                          task.status === 'on_way'
                            ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40 animate-pulse'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {task.status === 'on_way' ? 'في الطريق الآن 🚗' : 'تم الإسناد'}
                      </span>
                    </div>

                    <div>
                      <h4 className="font-bold text-xs text-white">{task.merchant.storeName}</h4>
                      <p className="text-[11px] text-slate-400">{task.merchant.address}</p>
                    </div>

                    {/* Assigned Courier cardlet */}
                    <div className="bg-slate-900/90 p-2 rounded-lg border border-slate-800 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <img
                          src={task.courier?.avatar}
                          alt={task.courier?.name}
                          className="w-6 h-6 rounded-full object-cover"
                        />
                        <span className="font-bold text-white text-[11px]">{task.courier?.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (task.courierId) setSelectedCourierId(task.courierId);
                          setActiveRole('courier');
                        }}
                        className="text-[10px] text-cyan-400 hover:underline flex items-center gap-0.5"
                      >
                        <span>موبايله</span>
                        <Smartphone className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          {/* Column 3: At Merchant / Counting (عند التاجر جاري الفحص) */}
          <div className="bg-slate-900/70 rounded-2xl border border-slate-800 p-3 space-y-3 flex flex-col">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <span className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-400 animate-ping"></span>
                <span>عند التاجر / فحص 📦</span>
              </span>
              <span className="text-xs font-mono font-bold text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full">
                {pickups.filter((p) => p.status === 'arrived' || p.status === 'counting').length}
              </span>
            </div>

            <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[600px] pr-1">
              {pickups
                .filter((p) => p.status === 'arrived' || p.status === 'counting')
                .map((task) => (
                  <div
                    key={task.id}
                    className="bg-slate-950 p-3 rounded-xl border border-purple-900/50 hover:border-purple-500/60 transition space-y-2.5 shadow-sm"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-cyan-300">{task.code}</span>
                      <span className="text-[10px] font-bold text-purple-300 bg-purple-500/20 px-2 py-0.5 rounded-full border border-purple-500/30">
                        {task.status === 'counting' ? 'جاري المسح 🔍' : 'وصل للمقر 📍'}
                      </span>
                    </div>

                    <div>
                      <h4 className="font-bold text-xs text-white">{task.merchant.storeName}</h4>
                      <p className="text-[11px] text-slate-400">{task.merchant.address}</p>
                    </div>

                    <div className="bg-slate-900 p-2 rounded-lg border border-slate-800 text-xs flex items-center justify-between">
                      <span className="text-slate-400 text-[11px]">المندوب: {task.courier?.name}</span>
                      <span className="font-mono text-cyan-300 font-bold text-[11px]">
                        {task.scannedBarcodes.length} / {task.expectedParcelsCount} طرد
                      </span>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          {/* Column 4: Picked Up (تم السحب بنجاح) */}
          <div className="bg-slate-900/70 rounded-2xl border border-slate-800 p-3 space-y-3 flex flex-col">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
                <span>تم السحب بالمركبة ✅</span>
              </span>
              <span className="text-xs font-mono font-bold text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full">
                {pickups.filter((p) => p.status === 'picked_up').length}
              </span>
            </div>

            <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[600px] pr-1">
              {pickups
                .filter((p) => p.status === 'picked_up')
                .map((task) => (
                  <div
                    key={task.id}
                    className="bg-slate-950 p-3 rounded-xl border border-emerald-900/40 hover:border-emerald-500/50 transition space-y-2.5 shadow-sm"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-cyan-300">{task.code}</span>
                      <span className="font-mono text-[10px] text-emerald-400 font-bold">
                        {task.receiptNumber || 'REC'}
                      </span>
                    </div>

                    <div>
                      <h4 className="font-bold text-xs text-white">{task.merchant.storeName}</h4>
                      <p className="text-[11px] text-slate-400">{task.merchant.address}</p>
                    </div>

                    <div className="bg-emerald-950/30 p-2 rounded-lg border border-emerald-500/30 text-xs flex items-center justify-between">
                      <span className="text-emerald-300 text-[11px] font-bold">
                        {task.actualParcelsCount} شحنة مستلمة
                      </span>
                      <button
                        type="button"
                        onClick={() => setViewingReceiptTask(task)}
                        className="text-[10px] text-cyan-300 hover:underline font-medium"
                      >
                        عرض الإيصال 🧾
                      </button>
                    </div>

                    {/* Deliver to Hub button */}
                    <button
                      type="button"
                      onClick={() => deliverTaskToHub(task.id)}
                      className="w-full py-1.5 rounded-lg bg-teal-600/30 hover:bg-teal-600/50 text-teal-300 border border-teal-500/40 text-[11px] font-bold transition flex items-center justify-center gap-1"
                    >
                      <Building2 className="w-3 h-3" />
                      <span>تأكيد توريد الشحنات لمخزن الشركة</span>
                    </button>
                  </div>
                ))}
            </div>
          </div>

          {/* Column 5: Delivered to Hub (تم التوريد للمخزن) */}
          <div className="bg-slate-900/70 rounded-2xl border border-slate-800 p-3 space-y-3 flex flex-col">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <span className="text-xs font-bold text-teal-300 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-teal-400" />
                <span>تم التوريد للمخزن 🏬</span>
              </span>
              <span className="text-xs font-mono font-bold text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full">
                {pickups.filter((p) => p.status === 'delivered_to_hub').length}
              </span>
            </div>

            <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[600px] pr-1">
              {pickups
                .filter((p) => p.status === 'delivered_to_hub')
                .map((task) => (
                  <div
                    key={task.id}
                    className="bg-slate-950 p-3 rounded-xl border border-teal-900/40 space-y-2 shadow-sm opacity-90"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-cyan-300">{task.code}</span>
                      <span className="text-[10px] text-teal-400 font-semibold font-mono">
                        {task.deliveredToHubAt || 'تم التوريد'}
                      </span>
                    </div>

                    <div>
                      <h4 className="font-bold text-xs text-white">{task.merchant.storeName}</h4>
                      <span className="text-[11px] text-slate-400 block font-mono">
                        {task.actualParcelsCount} طرد جاهزة للفرز والتسليم
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-900 text-xs">
                      <span className="text-[10px] text-slate-500">المندوب: {task.courier?.name}</span>
                      <button
                        type="button"
                        onClick={() => setViewingReceiptTask(task)}
                        className="text-[10px] text-cyan-400 hover:underline"
                      >
                        الإيصال
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LIVE MAP RADAR */}
      {activeTab === 'map' && <CourierRadarMap />}

      {/* TAB 3: ALL TASKS TABLE & FILTER */}
      {activeTab === 'table' && (
        <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-xl space-y-4 p-4 sm:p-5">
          {/* Search & Filter Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 max-w-xl">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث بكود البيك أب، اسم المتجر، المندوب، المنطقة، رقم الهاتف..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl pr-9 pl-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-500"
                />
              </div>

              {/* Status Filter */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 outline-none focus:border-cyan-500"
              >
                <option value="all">جميع الحالات</option>
                <option value="pending">في الانتظار</option>
                <option value="assigned">مسند للمندوب</option>
                <option value="on_way">في الطريق للتاجر</option>
                <option value="arrived">وصل للتاجر</option>
                <option value="picked_up">تم الاستلام بنجاح</option>
                <option value="delivered_to_hub">تم التوريد للمخزن</option>
                <option value="cancelled">تعذر الاستلام</option>
              </select>

              {/* Courier Filter */}
              <select
                value={courierFilter}
                onChange={(e) => setCourierFilter(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 outline-none focus:border-cyan-500"
              >
                <option value="all">جميع المناديب</option>
                {couriers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowBulkUploadModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-950/60 hover:bg-cyan-900/60 text-cyan-300 text-xs font-semibold border border-cyan-800/60 transition"
              >
                <FileSpreadsheet className="w-4 h-4 text-cyan-400" />
                <span>لصق / رفع CSV مجمع</span>
              </button>

              <button
                type="button"
                onClick={handleExportCSV}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition"
              >
                <Download className="w-4 h-4 text-emerald-400" />
                <span>تصدير CSV</span>
              </button>

              <button
                type="button"
                onClick={() => exportPickupsToExcel(filteredPickups)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-semibold border border-slate-700 transition"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Excel (.xlsx)</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  exportTableToPDF(
                    'تقرير عمليات البيك أب',
                    `إجمالي العمليات: ${filteredPickups.length}`,
                    ['كود', 'المتجر', 'التاجر', 'الهاتف', 'المنطقة', 'المندوب', 'المتوقع', 'الفعلي', 'الحالة'],
                    filteredPickups.map((p) => [
                      p.code,
                      p.merchant.storeName,
                      p.merchant.name,
                      p.merchant.phone,
                      p.merchant.zone,
                      p.courier?.name || 'غير مسند',
                      p.expectedParcelsCount,
                      p.actualParcelsCount,
                      p.status
                    ]),
                    'pickups-report'
                  )
                }
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-rose-300 text-xs font-semibold border border-slate-700 transition"
              >
                <FileDown className="w-4 h-4" />
                <span>PDF</span>
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="border border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-950 text-slate-400 font-bold border-b border-slate-800">
                <tr>
                  <th className="p-3">الكود</th>
                  <th className="p-3">التاجر / المتجر</th>
                  <th className="p-3">العنوان والمنطقة</th>
                  <th className="p-3">المندوب</th>
                  <th className="p-3 text-center">الطرود</th>
                  <th className="p-3">الحالة الحالية</th>
                  <th className="p-3">وقت الإنشاء</th>
                  <th className="p-3 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredPickups.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-slate-500">
                      لا توجد عمليات بيك أب تطابق معايير البحث
                    </td>
                  </tr>
                ) : (
                  filteredPickups.map((task) => (
                    <tr key={task.id} className="hover:bg-slate-800/40 transition">
                      <td className="p-3 font-mono font-bold text-cyan-300">{task.code}</td>
                      <td className="p-3">
                        <span className="font-bold text-white block">{task.merchant.storeName}</span>
                        <span className="text-[11px] text-slate-400">
                          {task.merchant.name} - {task.merchant.phone}
                        </span>
                      </td>
                      <td className="p-3 text-[11px]">
                        <span className="text-slate-200 block">{task.merchant.address}</span>
                        <span className="text-cyan-400 block font-medium">{task.merchant.zone}</span>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          {task.courier && (
                            <img
                              src={task.courier.avatar}
                              alt={task.courier.name}
                              referrerPolicy="no-referrer"
                              className="w-6 h-6 rounded-full object-cover shrink-0"
                            />
                          )}
                          <select
                            value={task.courierId || ''}
                            onChange={(e) => {
                              if (e.target.value) assignCourierToPickup(task.id, e.target.value);
                            }}
                            disabled={task.status === 'picked_up' || task.status === 'delivered_to_hub'}
                            className="bg-slate-800 text-[11px] text-slate-100 border border-slate-700 rounded-lg px-2 py-1 outline-none disabled:opacity-60"
                          >
                            <option value="" disabled>
                              + إسناد لمندوب
                            </option>
                            {couriers.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name} ({c.code})
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                      <td className="p-3 text-center font-mono">
                        <span className="text-slate-300 font-bold">{task.actualParcelsCount || task.expectedParcelsCount}</span>
                        <span className="text-[10px] text-slate-500 block">
                          (متوقع {task.expectedParcelsCount})
                        </span>
                      </td>
                      <td className="p-3">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            task.status === 'picked_up'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : task.status === 'delivered_to_hub'
                              ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                              : task.status === 'on_way'
                              ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30 animate-pulse'
                              : task.status === 'arrived'
                              ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                              : task.status === 'cancelled'
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          }`}
                        >
                          {task.status === 'picked_up'
                            ? 'تم الاستلام'
                            : task.status === 'delivered_to_hub'
                            ? 'بالمخزن'
                            : task.status === 'on_way'
                            ? 'في الطريق'
                            : task.status === 'arrived'
                            ? 'وصل للتاجر'
                            : task.status === 'cancelled'
                            ? 'تعذر'
                            : 'في الانتظار'}
                        </span>
                      </td>
                      <td className="p-3 text-slate-400 font-mono text-[11px]">{task.createdAt}</td>
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {task.status === 'picked_up' || task.status === 'delivered_to_hub' ? (
                            <button
                              type="button"
                              onClick={() => setViewingReceiptTask(task)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-950/60 text-emerald-400 hover:bg-emerald-900 border border-emerald-800 text-[11px] font-semibold transition"
                            >
                              الإيصال
                            </button>
                          ) : null}

                          {task.status === 'picked_up' && (
                            <button
                              type="button"
                              onClick={() => deliverTaskToHub(task.id)}
                              className="px-2.5 py-1 rounded-lg bg-teal-950/60 text-teal-300 hover:bg-teal-900 border border-teal-800 text-[11px] font-semibold transition"
                              title="توريد للمخزن"
                            >
                              توريد
                            </button>
                          )}

                          {task.courierId && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCourierId(task.courierId!);
                                setActiveRole('courier');
                              }}
                              className="p-1 rounded-lg bg-slate-800 text-cyan-300 hover:bg-slate-700 border border-slate-700 transition"
                              title="فتح شاشة المندوب لهذا التكليف"
                            >
                              <Smartphone className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: MERCHANTS DIRECTORY */}
      {activeTab === 'merchants' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-white">دليل التجار وعناوينهم ومواقعهم المثبتة</h3>
            <button
              type="button"
              onClick={() => {
                setEditingMerchant(null);
                setShowMerchantModal(true);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition shadow-md shadow-cyan-700/30"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة تاجر جديد وتثبيت موقعه</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {merchants.map((merchant) => (
              <div
                key={merchant.id}
                className="bg-slate-900 rounded-2xl p-4 border border-slate-800 hover:border-slate-700 transition space-y-3 shadow-md flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="font-mono text-[10px] text-cyan-400 bg-cyan-950 px-2 py-0.5 rounded border border-cyan-800">
                        {merchant.code}
                      </span>
                      <h4 className="font-bold text-sm text-white mt-1">{merchant.storeName}</h4>
                      <p className="text-xs text-slate-300">{merchant.name} ({merchant.category})</p>
                    </div>
                    <span className="text-[10px] text-emerald-400 bg-emerald-950 px-2 py-0.5 rounded border border-emerald-800 font-mono">
                      {merchant.totalPickupsCompleted} بيك أب
                    </span>
                  </div>

                  <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800 text-xs space-y-1.5 mt-3">
                    <div className="flex items-start gap-1.5 text-slate-300">
                      <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                      <span>{merchant.address}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 pr-5">منطقة: {merchant.zone}</p>
                    {merchant.landmark && (
                      <p className="text-[11px] text-slate-500 pr-5">علامة مميزة: {merchant.landmark}</p>
                    )}

                    {/* Pinned Coordinates */}
                    <div className="pt-1 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-mono">
                      <span className="text-cyan-300">
                        📍 الإحداثيات: {merchant.lat || 30.0566}, {merchant.lng || 31.3361}
                      </span>
                      <a
                        href={`https://www.google.com/maps?q=${merchant.lat || 30.0566},${merchant.lng || 31.3361}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-cyan-400 hover:underline flex items-center gap-0.5"
                      >
                        <span>خرائط جوجل</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <div className="flex items-center justify-between text-xs">
                    <a
                      href={`tel:${merchant.phone}`}
                      className="flex items-center gap-1 text-slate-300 hover:text-white"
                    >
                      <Phone className="w-3 h-3 text-emerald-400" />
                      <span>{merchant.phone}</span>
                    </a>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMerchant(merchant);
                          setShowMerchantModal(true);
                        }}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs transition border border-slate-700"
                        title="تعديل بيانات التاجر وتثبيت الخريطة"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`هل أنت متأكد من حذف متجر "${merchant.storeName}"؟`)) {
                            deleteMerchant(merchant.id);
                          }
                        }}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-400 hover:text-rose-400 text-xs transition border border-slate-700 hover:border-rose-800"
                        title="حذف التاجر"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setShowNewPickupModal(true);
                    }}
                    className="w-full py-1.5 rounded-xl bg-emerald-950/60 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/60 text-xs font-bold transition flex items-center justify-center gap-1.5"
                  >
                    <span>طلب بيك أب فوري لهذا التاجر</span>
                    <ArrowRight className="w-3 h-3 rotate-180" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: COURIERS FLEET */}
      {activeTab === 'couriers' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-white">فريق المناديب وبيانات دخولهم</h3>
            <button
              type="button"
              onClick={() => {
                setEditingCourier(null);
                setShowCourierModal(true);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition shadow-md shadow-cyan-700/30"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة مندوب وتعيين حسابه</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {couriers.map((courier) => (
              <div
                key={courier.id}
                className="bg-slate-900 rounded-2xl p-4 border border-slate-800 hover:border-slate-700 transition space-y-3 shadow-md flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <img
                      src={courier.avatar}
                      alt={courier.name}
                      className="w-12 h-12 rounded-2xl object-cover ring-2 ring-cyan-500/40"
                    />
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-sm text-white">{courier.name}</h4>
                        <span className="font-mono text-xs text-cyan-400">{courier.code}</span>
                      </div>
                      <p className="text-xs text-slate-400 flex items-center gap-1">
                        <Truck className="w-3 h-3 text-cyan-400" />
                        <span>{courier.vehiclePlate} ({courier.vehicleType === 'motorcycle' ? 'موتوسيكل' : 'فان'})</span>
                      </p>
                      <span className="text-[11px] text-emerald-400 font-semibold">{courier.zone}</span>
                    </div>
                  </div>

                  {/* Courier Login Credentials Badge */}
                  <div className="mt-2.5 p-2 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 flex items-center justify-between">
                    <span className="flex items-center gap-1 text-cyan-400">
                      <KeyRound className="w-3 h-3" />
                      <span>يوزر: {courier.username || courier.code}</span>
                    </span>
                    <span className="text-amber-400">PIN: {courier.password || '123'}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-center text-xs mt-2.5">
                    <div className="bg-slate-950 p-2 rounded-xl border border-slate-800">
                      <span className="text-slate-400 text-[10px] block">مهام قيد السحب الآن</span>
                      <span className="font-mono font-bold text-amber-400 text-base">{courier.activeTasksCount}</span>
                    </div>
                    <div className="bg-slate-950 p-2 rounded-xl border border-slate-800">
                      <span className="text-slate-400 text-[10px] block">تم إنجازه اليوم</span>
                      <span className="font-mono font-bold text-emerald-400 text-base">{courier.completedTodayCount}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <div className="flex items-center justify-between text-xs">
                    <a
                      href={`tel:${courier.phone}`}
                      className="flex items-center gap-1 text-slate-300 hover:text-white"
                    >
                      <Phone className="w-3 h-3 text-emerald-400" />
                      <span>{courier.phone}</span>
                    </a>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCourier(courier);
                          setShowCourierModal(true);
                        }}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs transition border border-slate-700"
                        title="تعديل بيانات المندوب ورمز الدخول"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`هل ترغب في حذف المندوب "${courier.name}"؟`)) {
                            deleteCourier(courier.id);
                          }
                        }}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-400 hover:text-rose-400 text-xs transition border border-slate-700 hover:border-rose-800"
                        title="حذف المندوب"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCourierId(courier.id);
                      setActiveRole('courier');
                    }}
                    className="w-full py-1.5 rounded-xl bg-cyan-950/60 hover:bg-cyan-900/60 text-cyan-300 border border-cyan-800/60 text-xs font-bold transition flex items-center justify-center gap-1.5"
                  >
                    <span>فتح هاتف المندوب 📱</span>
                    <ArrowRight className="w-3 h-3 rotate-180" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: LIVE ACTIVITY STREAM */}
      {activeTab === 'activity' && (
        <div className="bg-slate-900 rounded-2xl border border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-white flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"></span>
              <span>سجل الحركات والأحداث الحية لحظياً</span>
            </h3>
            <span className="text-xs text-slate-400 font-mono">آخر 50 حركة مسجلة</span>
          </div>

          <div className="space-y-3">
            {activityLog.map((act) => (
              <div
                key={act.id}
                className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 flex items-start justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-xs font-bold ${
                      act.type === 'completed'
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                        : act.type === 'dispatch'
                        ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40'
                        : act.type === 'cancelled'
                        ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                        : 'bg-blue-500/20 text-blue-400 border border-blue-500/40'
                    }`}
                  >
                    {act.type === 'completed' ? '✓' : act.type === 'dispatch' ? '🚀' : act.type === 'cancelled' ? '⚠️' : '📍'}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-xs text-white">{act.title}</h4>
                      <span className="font-mono text-[10px] text-cyan-400 bg-slate-900 px-1.5 py-0.2 rounded border border-slate-800">
                        {act.taskCode}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5">{act.details}</p>
                    <span className="text-[10px] text-slate-500 block mt-1">
                      التاجر: {act.merchantName} {act.courierName ? `• المندوب: ${act.courierName}` : ''}
                    </span>
                  </div>
                </div>

                <span className="text-[11px] text-slate-400 font-mono shrink-0">{act.timestamp}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 7: SHIPMENTS & WAYBILLS */}
      {activeTab === 'shipments' && <ShipmentsTab />}

      {/* TAB 8: COMPANIES MANAGEMENT */}
      {activeTab === 'companies' && <CompaniesTab />}

      {/* TAB 9: WAREHOUSE / HUB */}
      {activeTab === 'warehouse' && <WarehouseTab />}

      {/* TAB 10: ATTENDANCE */}
      {activeTab === 'attendance' && <AttendanceTab />}

      {/* TAB 11: APP USERS */}
      {activeTab === 'users' && <UsersTab />}

      {/* Modals */}
      {showNewPickupModal && <NewPickupModal onClose={() => setShowNewPickupModal(false)} />}
      {showMerchantModal && (
        <MerchantModal
          initialMerchant={editingMerchant}
          onClose={() => {
            setShowMerchantModal(false);
            setEditingMerchant(null);
          }}
        />
      )}
      {showCourierModal && (
        <CourierModal
          initialCourier={editingCourier}
          onClose={() => {
            setShowCourierModal(false);
            setEditingCourier(null);
          }}
        />
      )}
      {showManifestModal && (
        <PrintManifestModal pickups={pickups} onClose={() => setShowManifestModal(false)} />
      )}
      {showBulkUploadModal && (
        <BulkUploadModal onClose={() => setShowBulkUploadModal(false)} />
      )}
      {showWaybillModal && shipments.length > 0 && (
        <PrintWaybillModal shipments={shipments} onClose={() => setShowWaybillModal(false)} />
      )}
      {viewingReceiptTask && (
        <ReceiptModal task={viewingReceiptTask} onClose={() => setViewingReceiptTask(null)} />
      )}
    </div>
  );
};
