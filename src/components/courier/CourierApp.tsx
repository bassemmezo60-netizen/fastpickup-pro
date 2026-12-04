import React, { useState } from 'react';
import { usePickup } from '../../context/PickupContext';
import { PickupTask, PickupStatus } from '../../types';
import { PickupExecutionModal } from './PickupExecutionModal';
import { ReceiptModal } from './ReceiptModal';
import { ReportIssueModal } from './ReportIssueModal';
import { CourierRouteMap } from './CourierRouteMap';
import {
  MapPin,
  Phone,
  MessageCircle,
  Navigation,
  Clock,
  Package,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  BatteryCharging,
  Truck,
  Sparkles,
  Maximize2,
  Minimize2,
  Building2,
  ShieldCheck,
  Calendar,
  Layers,
  Map as MapIcon
} from 'lucide-react';

export const CourierApp: React.FC = () => {
  const {
    couriers,
    selectedCourierId,
    setSelectedCourierId,
    pickups,
    updatePickupStatus,
    deliverTaskToHub,
    mobileViewMode,
    setMobileViewMode,
    currentSession
  } = usePickup();

  const lockedCourierId =
    currentSession.role === 'courier' && currentSession.courierId
      ? currentSession.courierId
      : selectedCourierId;
  const currentCourier = couriers.find((c) => c.id === lockedCourierId) || couriers[0];

  const [activeTab, setActiveTab] = useState<'tasks' | 'collected' | 'stats'>('tasks');
  const [filterMode, setFilterMode] = useState<'active' | 'completed' | 'all'>('active');
  const [showRouteMap, setShowRouteMap] = useState<boolean>(true);

  // Modals
  const [executingTask, setExecutingTask] = useState<PickupTask | null>(null);
  const [viewingReceiptTask, setViewingReceiptTask] = useState<PickupTask | null>(null);
  const [reportingIssueTask, setReportingIssueTask] = useState<PickupTask | null>(null);

  // Filter tasks assigned to this courier
  const myTasks = pickups.filter((p) => p.courierId === currentCourier.id);

  const activeTasks = myTasks.filter(
    (p) => p.status === 'assigned' || p.status === 'on_way' || p.status === 'arrived' || p.status === 'counting'
  );

  const pickedUpTasks = myTasks.filter((p) => p.status === 'picked_up');
  const deliveredHubTasks = myTasks.filter((p) => p.status === 'delivered_to_hub');
  const completedTodayTasks = [...pickedUpTasks, ...deliveredHubTasks];

  const totalCollectedParcels = pickedUpTasks.reduce((sum, p) => sum + (p.actualParcelsCount || 0), 0);

  const displayedTasks = myTasks.filter((p) => {
    if (filterMode === 'active') {
      return p.status === 'assigned' || p.status === 'on_way' || p.status === 'arrived' || p.status === 'counting';
    }
    if (filterMode === 'completed') {
      return p.status === 'picked_up' || p.status === 'delivered_to_hub';
    }
    return true;
  });

  // Action flow trigger
  const handlePrimaryAction = (task: PickupTask) => {
    if (task.status === 'assigned') {
      updatePickupStatus(task.id, 'on_way', 'المندوب بدأ التحرك للتاجر');
    } else if (task.status === 'on_way') {
      updatePickupStatus(task.id, 'arrived', 'المندوب وصل لمقر التاجر');
    } else if (task.status === 'arrived' || task.status === 'counting') {
      setExecutingTask(task);
    } else if (task.status === 'picked_up') {
      setViewingReceiptTask(task);
    }
  };

  const getStatusBadge = (status: PickupStatus) => {
    switch (status) {
      case 'assigned':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">جديد في انتظار التحرك</span>;
      case 'on_way':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30 animate-pulse">في الطريق 🚗</span>;
      case 'arrived':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">وصلت لمقر التاجر 📍</span>;
      case 'counting':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">جاري الفحص والمسح 📦</span>;
      case 'picked_up':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">تم الاستلام بنجاح ✅</span>;
      case 'delivered_to_hub':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-500/20 text-teal-300 border border-teal-500/30">تم التوريد للمخزن 🏬</span>;
      case 'cancelled':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">تعذر الاستلام ⚠️</span>;
      default:
        return null;
    }
  };

  // Deliver all picked-up parcels to hub
  const handleDeliverAllToHub = () => {
    if (pickedUpTasks.length === 0) return;
    if (confirm(`هل ترغب في تأكيد تسليم جميع الشحنات (${totalCollectedParcels} طرد) لمقر/مخزن الشركة؟`)) {
      pickedUpTasks.forEach((t) => deliverTaskToHub(t.id));
    }
  };

  return (
    <div className={`min-h-[calc(100vh-4rem)] flex items-center justify-center p-2 sm:p-4 transition-all ${
      mobileViewMode === 'phone_frame' ? 'bg-slate-950/70' : 'bg-slate-900 w-full'
    }`}>
      {/* Phone container */}
      <div
        className={`w-full transition-all duration-300 flex flex-col ${
          mobileViewMode === 'phone_frame'
            ? 'max-w-[420px] rounded-[38px] border-[10px] border-slate-800 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.7)] bg-slate-900 overflow-hidden ring-1 ring-slate-700/60 my-2'
            : 'max-w-4xl mx-auto rounded-2xl bg-slate-900 border border-slate-800 shadow-xl'
        }`}
      >
        {/* Smartphone top camera notch simulation in phone_frame mode */}
        {mobileViewMode === 'phone_frame' && (
          <div className="bg-slate-950 pt-2 pb-1.5 px-6 flex items-center justify-between text-[11px] text-slate-400 border-b border-slate-800/80">
            <span className="font-mono text-slate-300 font-semibold">03:45</span>
            <div className="w-20 h-4 bg-slate-900 rounded-full mx-auto border border-slate-800 flex items-center justify-center">
              <span className="w-2 h-2 rounded-full bg-slate-950"></span>
            </div>
            <div className="flex items-center gap-1.5 text-slate-300">
              <span className="text-[10px] font-mono">{currentCourier.batteryLevel || 85}%</span>
              <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
            </div>
          </div>
        )}

        {/* Courier Profile Header Banner */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 p-4 border-b border-slate-800 relative">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="relative">
                <img
                  src={currentCourier.avatar}
                  alt={currentCourier.name}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-2xl object-cover ring-2 ring-cyan-500/40 shadow-md"
                />
                <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-emerald-500 rounded-full border-2 border-slate-900"></span>
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className="font-bold text-sm text-white">{currentCourier.name}</h2>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-cyan-950/80 text-cyan-400 border border-cyan-800">
                    {currentCourier.code}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 flex items-center gap-1">
                  <Truck className="w-3 h-3 text-cyan-400" />
                  <span>{currentCourier.vehiclePlate}</span>
                  <span className="text-slate-600">•</span>
                  <span className="text-slate-300 font-medium">{currentCourier.zone}</span>
                </p>
              </div>
            </div>

            {/* Quick Courier Switcher (only visible when Owner previews Courier mode) */}
            <div className="flex flex-col items-end gap-1">
              {currentSession.role === 'admin' && (
                <select
                  value={selectedCourierId}
                  onChange={(e) => setSelectedCourierId(e.target.value)}
                  className="bg-slate-800 text-[11px] text-cyan-300 border border-slate-700 rounded-lg px-2 py-1 outline-none font-medium cursor-pointer max-w-[130px] truncate"
                >
                  {couriers.map((c) => (
                    <option key={c.id} value={c.id} className="bg-slate-900 text-white">
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
              <a
                href="tel:01000000000"
                className="text-[10px] text-slate-400 hover:text-white flex items-center gap-1 bg-slate-800/60 px-2 py-0.5 rounded border border-slate-700/60"
              >
                <Phone className="w-2.5 h-2.5 text-emerald-400" />
                <span>اتصال بالإدارة</span>
              </a>
            </div>
          </div>

          {/* Quick Counter Strip */}
          <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-800/80 text-center">
            <div className="bg-slate-800/50 p-1.5 rounded-xl border border-slate-700/40">
              <span className="text-[10px] text-slate-400 block">مهام قيد السحب</span>
              <span className="font-mono text-base font-bold text-amber-400">{activeTasks.length}</span>
            </div>
            <div className="bg-slate-800/50 p-1.5 rounded-xl border border-slate-700/40">
              <span className="text-[10px] text-slate-400 block">شحنات بالمركبة</span>
              <span className="font-mono text-base font-bold text-cyan-400">{totalCollectedParcels}</span>
            </div>
            <div className="bg-slate-800/50 p-1.5 rounded-xl border border-slate-700/40">
              <span className="text-[10px] text-slate-400 block">أنجزت اليوم</span>
              <span className="font-mono text-base font-bold text-emerald-400">{completedTodayTasks.length}</span>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 bg-slate-950/60 px-3 py-2 gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('tasks')}
            className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
              activeTab === 'tasks'
                ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md shadow-cyan-700/20'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>مهام البيك أب</span>
            {activeTasks.length > 0 && (
              <span className="w-4 h-4 rounded-full bg-amber-400 text-slate-950 font-mono text-[10px] font-black flex items-center justify-center">
                {activeTasks.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('collected')}
            className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
              activeTab === 'collected'
                ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md shadow-cyan-700/20'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>عهدتي بالمركبة ({totalCollectedParcels})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('stats')}
            className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
              activeTab === 'stats'
                ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md shadow-cyan-700/20'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>أدائي اليوم</span>
          </button>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-[420px] max-h-[640px]">
          {activeTab === 'tasks' && (
            <div className="space-y-3">
              {/* Interactive Route Map between Merchant Locations */}
              {showRouteMap && (
                <CourierRouteMap
                  courier={currentCourier}
                  tasks={myTasks}
                  onSelectTask={(task) => {
                    // Highlight or scroll to task if needed
                  }}
                  onStartTrip={(task) => {
                    handlePrimaryAction(task);
                  }}
                />
              )}

              {/* Filter pills and map toggle */}
              <div className="flex items-center justify-between gap-1.5 pb-1">
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setFilterMode('active')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition shrink-0 ${
                      filterMode === 'active'
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                        : 'text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    النشطة ({activeTasks.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('completed')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition shrink-0 ${
                      filterMode === 'completed'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    المستلمة اليوم ({completedTodayTasks.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('all')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition shrink-0 ${
                      filterMode === 'all'
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    الكل ({myTasks.length})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowRouteMap(!showRouteMap)}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition shrink-0 ${
                    showRouteMap
                      ? 'bg-cyan-950/60 text-cyan-300 border-cyan-700/60'
                      : 'bg-slate-800 text-slate-400 hover:text-white border-slate-700'
                  }`}
                  title={showRouteMap ? 'إخفاء الخريطة' : 'عرض خريطة المسار'}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>{showRouteMap ? 'الخريطة 🗺️' : 'إظهار الخريطة'}</span>
                </button>
              </div>

              {/* Task list */}
              {displayedTasks.length === 0 ? (
                <div className="p-8 text-center space-y-2 rounded-2xl border border-dashed border-slate-800 bg-slate-950/40">
                  <div className="w-12 h-12 rounded-full bg-slate-800/80 text-slate-400 flex items-center justify-center mx-auto">
                    <Package className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-300">لا توجد مهام بيك أب في هذه القائمة</h4>
                  <p className="text-xs text-slate-500">
                    عندما تقوم الإدارة بإسناد عناوين تجار جديدة لك ستظهر هنا مباشرة على هاتفك مع تنبيه صوتي.
                  </p>
                </div>
              ) : (
                displayedTasks.map((task) => {
                  const merchantPhone = task.merchant.phone.replace(/[^0-9]/g, '');
                  const cleanPhone = merchantPhone.startsWith('0') ? '2' + merchantPhone : merchantPhone;
                  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    task.merchant.address + ' ' + task.merchant.city
                  )}`;

                  const isFinished = task.status === 'picked_up' || task.status === 'delivered_to_hub';

                  return (
                    <div
                      key={task.id}
                      className={`rounded-2xl border transition-all p-3.5 space-y-3 relative overflow-hidden ${
                        task.status === 'on_way'
                          ? 'bg-gradient-to-br from-blue-950/40 via-slate-900 to-slate-900 border-blue-500/50 shadow-lg shadow-blue-950/50'
                          : task.status === 'arrived' || task.status === 'counting'
                          ? 'bg-gradient-to-br from-purple-950/40 via-slate-900 to-slate-900 border-purple-500/50 shadow-lg shadow-purple-950/50'
                          : isFinished
                          ? 'bg-slate-900/60 border-slate-800/80 opacity-90'
                          : 'bg-slate-900/95 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {/* Priority strip */}
                      {task.priority === 'urgent' && (
                        <div className="absolute top-0 right-0 bg-rose-600 text-white text-[9px] font-bold px-2 py-0.5 rounded-bl-lg">
                          🚨 بيك أب عاجل
                        </div>
                      )}

                      {/* Header with status badge & code */}
                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-300 bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                            {task.code}
                          </span>
                          {getStatusBadge(task.status)}
                        </div>
                        <span className="text-[11px] text-slate-400 flex items-center gap-1 font-mono">
                          <Clock className="w-3 h-3 text-cyan-400" />
                          <span>{task.scheduledTime}</span>
                        </span>
                      </div>

                      {/* Merchant Information */}
                      <div className="space-y-1">
                        <div className="flex items-baseline justify-between">
                          <h3 className="font-bold text-sm text-white">{task.merchant.storeName}</h3>
                          <span className="text-xs font-mono font-bold text-cyan-300 bg-cyan-950/80 px-2 py-0.5 rounded border border-cyan-800/60">
                            {task.expectedParcelsCount} طرد متوقع
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 font-medium">
                          المسؤول: {task.merchant.name} ({task.merchant.category})
                        </p>
                      </div>

                      {/* Address & Landmark */}
                      <div className="bg-slate-950/70 p-2.5 rounded-xl border border-slate-800 space-y-1 text-xs">
                        <div className="flex items-start gap-1.5 text-slate-200">
                          <MapPin className="w-3.5 h-3.5 text-cyan-400 mt-0.5 shrink-0" />
                          <span>{task.merchant.address}</span>
                        </div>
                        {task.merchant.landmark && (
                          <p className="text-[11px] text-slate-400 pr-5">
                            علامة مميزة: {task.merchant.landmark}
                          </p>
                        )}
                        {task.notes && (
                          <p className="text-[11px] text-amber-300/90 pr-5 border-t border-slate-800/80 pt-1 mt-1">
                            ملاحظة الإدارة: {task.notes}
                          </p>
                        )}
                      </div>

                      {/* Quick Contact & Navigation Buttons */}
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        {/* Call */}
                        <a
                          href={`tel:${task.merchant.phone}`}
                          className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold border border-slate-700 transition active:scale-95"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>اتصال</span>
                        </a>

                        {/* WhatsApp */}
                        <a
                          href={`https://wa.me/${cleanPhone}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-400 font-semibold border border-slate-700 transition active:scale-95"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>واتساب</span>
                        </a>

                        {/* Google Maps navigation */}
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 font-semibold border border-slate-700 transition active:scale-95"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>الخريطة</span>
                        </a>
                      </div>

                      {/* Workflow Primary Action Button */}
                      <div className="pt-1 flex items-center gap-2">
                        {task.status === 'assigned' && (
                          <button
                            type="button"
                            onClick={() => handlePrimaryAction(task)}
                            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white font-bold text-xs shadow-lg shadow-blue-700/30 transition active:scale-98"
                          >
                            <span>🚗 أنا في الطريق للتاجر (تحرك)</span>
                          </button>
                        )}

                        {task.status === 'on_way' && (
                          <button
                            type="button"
                            onClick={() => handlePrimaryAction(task)}
                            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs shadow-lg shadow-purple-700/30 transition active:scale-98 animate-pulse"
                          >
                            <span>📍 وصلت لمقر التاجر الآن</span>
                          </button>
                        )}

                        {(task.status === 'arrived' || task.status === 'counting') && (
                          <button
                            type="button"
                            onClick={() => handlePrimaryAction(task)}
                            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs shadow-lg shadow-emerald-700/30 transition active:scale-98"
                          >
                            <Package className="w-4 h-4" />
                            <span>📦 فحص وعد واستلام الشحنات</span>
                          </button>
                        )}

                        {task.status === 'picked_up' && (
                          <button
                            type="button"
                            onClick={() => setViewingReceiptTask(task)}
                            className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl bg-emerald-950/60 hover:bg-emerald-900/60 text-emerald-300 font-bold text-xs border border-emerald-700/60 transition"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>عرض الإيصال الرسمي ({task.actualParcelsCount} طرد)</span>
                          </button>
                        )}

                        {task.status === 'delivered_to_hub' && (
                          <div className="flex-1 py-1.5 px-3 rounded-xl bg-slate-950 text-teal-400 font-semibold text-xs border border-teal-900 text-center flex items-center justify-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5" />
                            <span>تم التسليم لمخزن الشركة الرئيسي</span>
                          </div>
                        )}

                        {/* Report Issue button if not finished */}
                        {!isFinished && task.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => setReportingIssueTask(task)}
                            className="p-2.5 rounded-xl bg-slate-800/80 hover:bg-rose-950/50 text-slate-400 hover:text-rose-400 border border-slate-700 hover:border-rose-800 transition"
                            title="تعذر الاستلام / إبلاغ بمشكلة"
                          >
                            <AlertTriangle className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Collected In Vehicle Tab */}
          {activeTab === 'collected' && (
            <div className="space-y-4">
              <div className="bg-gradient-to-r from-cyan-950/60 via-slate-900 to-slate-950 p-4 rounded-2xl border border-cyan-800/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs text-slate-400 block">إجمالي الشحنات التي سحبتها بالمركبة</span>
                    <span className="text-2xl font-black text-cyan-300 font-mono">
                      {totalCollectedParcels}{' '}
                      <span className="text-xs font-normal text-slate-300">شحنة / طرد</span>
                    </span>
                  </div>
                  <div className="w-12 h-12 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
                    <Truck className="w-6 h-6" />
                  </div>
                </div>

                {pickedUpTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={handleDeliverAllToHub}
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white font-bold text-xs shadow-lg shadow-teal-700/30 transition active:scale-98"
                  >
                    <Building2 className="w-4 h-4" />
                    <span>🏬 تسليم جميع الشحنات لمخزن/هاب الشركة</span>
                  </button>
                )}
              </div>

              {/* List of picked-up merchants */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-300 block">
                  تفاصيل الشحنات المسحوبة حسب التجار ({pickedUpTasks.length} تاجر):
                </span>
                {pickedUpTasks.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-4 bg-slate-950/40 rounded-xl border border-slate-800">
                    لا توجد شحنات في عهدتك حالياً.
                  </p>
                ) : (
                  pickedUpTasks.map((t) => (
                    <div
                      key={t.id}
                      className="bg-slate-900 p-3 rounded-xl border border-slate-800 flex items-center justify-between"
                    >
                      <div>
                        <h4 className="font-bold text-xs text-white">{t.merchant.storeName}</h4>
                        <span className="text-[11px] text-slate-400 block">
                          كود البيك أب: {t.code} • إيصال: {t.receiptNumber}
                        </span>
                      </div>
                      <div className="text-left">
                        <span className="font-mono font-bold text-cyan-400 text-sm block">
                          {t.actualParcelsCount} طرد
                        </span>
                        <button
                          type="button"
                          onClick={() => setViewingReceiptTask(t)}
                          className="text-[10px] text-emerald-400 hover:underline"
                        >
                          عرض الإيصال
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Performance Stats Tab */}
          {activeTab === 'stats' && (
            <div className="space-y-4">
              <div className="bg-slate-900 rounded-2xl p-4 border border-slate-800 space-y-4">
                <div className="flex items-center gap-3">
                  <img
                    src={currentCourier.avatar}
                    alt={currentCourier.name}
                    className="w-14 h-14 rounded-2xl object-cover ring-2 ring-emerald-500/50"
                  />
                  <div>
                    <h3 className="font-bold text-base text-white">{currentCourier.name}</h3>
                    <p className="text-xs text-slate-400">تقييم الأداء: ⭐ 4.9 / 5.0 (ممتاز)</p>
                    <span className="text-[11px] text-emerald-400 font-semibold">
                      مندوب معتمد - قطاع {currentCourier.zone}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                    <span className="text-[11px] text-slate-400 block">البيك أب المنجز اليوم</span>
                    <span className="text-xl font-bold text-emerald-400 font-mono">
                      {currentCourier.completedTodayCount} عمليات
                    </span>
                  </div>
                  <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                    <span className="text-[11px] text-slate-400 block">المركبة ولوحة الترخيص</span>
                    <span className="text-xs font-bold text-cyan-300 font-mono block mt-1">
                      {currentCourier.vehiclePlate}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-slate-950/80 p-4 rounded-2xl border border-slate-800 text-xs text-slate-300 space-y-2">
                <span className="font-bold text-white block">تعليمات سحب البيك أب للمندوب:</span>
                <ul className="space-y-1.5 text-slate-400 list-disc list-inside text-[11px]">
                  <li>الاتصال بالتاجر قبل الوصول بـ 15 دقيقة للتأكد من جاهزية الشحنات.</li>
                  <li>فحص ومسح الباركودات بدقة والتأكد من مطابقة عدد الطرود.</li>
                  <li>الحصول على توقيع التاجر الإلكتروني عبر هاتفك قبل المغادرة.</li>
                  <li>مشاركة إيصال الاستلام الفوري مع التاجر عبر الواتساب.</li>
                  <li>توريد الشحنات لمخزن الهاب الرئيسي فور انتهاء خط السير.</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Bottom bar for mode toggle reminder */}
        <div className="p-3 bg-slate-950/80 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
          <span>هذا ما يراه المندوب على هاتفه المحمول</span>
          <button
            type="button"
            onClick={() => setMobileViewMode(mobileViewMode === 'phone_frame' ? 'fullscreen' : 'phone_frame')}
            className="flex items-center gap-1 text-cyan-400 hover:text-cyan-300"
          >
            {mobileViewMode === 'phone_frame' ? (
              <>
                <Maximize2 className="w-3 h-3" />
                <span>ملء الشاشة</span>
              </>
            ) : (
              <>
                <Minimize2 className="w-3 h-3" />
                <span>إطار الموبايل</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Execution Modal */}
      {executingTask && (
        <PickupExecutionModal
          task={executingTask}
          onClose={() => setExecutingTask(null)}
          onSuccess={(updated) => {
            setExecutingTask(null);
            setViewingReceiptTask(updated);
          }}
        />
      )}

      {/* Receipt Modal */}
      {viewingReceiptTask && (
        <ReceiptModal task={viewingReceiptTask} onClose={() => setViewingReceiptTask(null)} />
      )}

      {/* Report Issue Modal */}
      {reportingIssueTask && (
        <ReportIssueModal
          task={reportingIssueTask}
          onConfirm={(reason) => {
            updatePickupStatus(reportingIssueTask.id, 'cancelled', reason);
            setReportingIssueTask(null);
          }}
          onClose={() => setReportingIssueTask(null)}
        />
      )}
    </div>
  );
};
