import React, { useState } from 'react';
import { usePickup } from '../context/PickupContext';
import { PWAInstallModal } from './PWAInstallModal';
import { LoginModal } from './auth/LoginModal';
import {
  Truck,
  Smartphone,
  LayoutDashboard,
  Volume2,
  VolumeX,
  RotateCcw,
  Maximize2,
  Minimize2,
  UserCheck,
  ShieldCheck,
  Package,
  Download,
  ExternalLink,
  LogOut,
  KeyRound,
  Building2
} from 'lucide-react';

export const Navbar: React.FC = () => {
  const {
    activeRole,
    setActiveRole,
    couriers,
    selectedCourierId,
    setSelectedCourierId,
    mobileViewMode,
    setMobileViewMode,
    soundEnabled,
    setSoundEnabled,
    resetToDefaultData,
    pickups,
    currentSession,
    logout
  } = usePickup();

  const [showInstallModal, setShowInstallModal] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);

  const activeCourier = couriers.find((c) => c.id === selectedCourierId);

  // Quick stats for top bar
  const pendingCount = pickups.filter((p) => p.status === 'pending' || p.status === 'assigned').length;
  const inProgressCount = pickups.filter(
    (p) => p.status === 'on_way' || p.status === 'arrived' || p.status === 'counting'
  ).length;
  const completedToday = pickups.filter((p) => p.status === 'picked_up' || p.status === 'delivered_to_hub').length;

  return (
    <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 text-white shadow-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* Logo & Brand */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 via-teal-600 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-500/20 ring-1 ring-emerald-400/30">
              <Truck className="w-5 h-5 text-white animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-xl tracking-tight bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
                  FastPickup
                </span>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                  لوجستيات البيك أب
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">
                منظومة سحب البيك أب من التجار ومتابعة المناديب لحظياً
              </p>
            </div>
          </div>

          {/* Quick Stats Pill */}
          <div className="hidden xl:flex items-center gap-4 bg-slate-800/80 px-3.5 py-1.5 rounded-xl border border-slate-700/60 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>
              <span className="text-slate-400">في الانتظار:</span>
              <span className="font-bold text-amber-300">{pendingCount}</span>
            </div>
            <div className="w-px h-3.5 bg-slate-700"></div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse"></span>
              <span className="text-slate-400">قيد السحب الآن:</span>
              <span className="font-bold text-blue-300">{inProgressCount}</span>
            </div>
            <div className="w-px h-3.5 bg-slate-700"></div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              <span className="text-slate-400">تم السحب اليوم:</span>
              <span className="font-bold text-emerald-300">{completedToday}</span>
            </div>
          </div>

          {/* Active User Account Badge & Switcher */}
          <div className="flex items-center gap-2">
            {currentSession.role === 'admin' ? (
              <>
                <div className="flex p-1 bg-slate-950/80 rounded-xl border border-slate-700/80 shadow-inner">
                  <button
                    type="button"
                    onClick={() => setActiveRole('admin')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                      activeRole === 'admin'
                        ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-700/30'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-300" />
                    <span>لوحة المالك</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveRole('courier')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all relative whitespace-nowrap shrink-0 ${
                      activeRole === 'courier'
                        ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md shadow-cyan-700/30'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                    }`}
                  >
                    <Smartphone className="w-4 h-4 text-cyan-300" />
                    <span>تطبيق المندوب</span>
                    {activeCourier && (
                      <span className="hidden md:inline text-[10px] font-normal px-1.5 py-0.2 bg-white/20 rounded font-mono">
                        {activeCourier.code}
                      </span>
                    )}
                  </button>
                </div>

                {/* Owner previewing Courier mode: allow picking any courier profile */}
                {activeRole === 'courier' && (
                  <div className="hidden sm:flex items-center gap-1.5 bg-slate-800/80 p-1 rounded-xl border border-slate-700">
                    <select
                      value={selectedCourierId}
                      onChange={(e) => setSelectedCourierId(e.target.value)}
                      className="bg-slate-900 border border-slate-700 text-cyan-300 text-xs rounded-lg px-2 py-1 outline-none font-medium cursor-pointer"
                      title="اختر المندوب لمعاينة حسابه"
                    >
                      {couriers.map((c) => (
                        <option key={c.id} value={c.id} className="bg-slate-900 text-slate-100">
                          {c.name} ({c.code})
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setMobileViewMode(mobileViewMode === 'phone_frame' ? 'fullscreen' : 'phone_frame')}
                      className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition"
                      title={mobileViewMode === 'phone_frame' ? 'التبديل إلى ملء الشاشة' : 'التبديل إلى إطار الموبايل'}
                    >
                      {mobileViewMode === 'phone_frame' ? (
                        <Maximize2 className="w-3.5 h-3.5" />
                      ) : (
                        <Minimize2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}
              </>
            ) : currentSession.role === 'company' ? (
              /* Logged in as Company: isolated company portal */
              <div className="flex items-center gap-2 bg-amber-950/60 border border-amber-700/60 px-3 py-1.5 rounded-xl text-xs">
                <Building2 className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="font-bold text-white whitespace-nowrap truncate max-w-[140px]">
                  {currentSession.displayName}
                </span>
                {currentSession.trackingPrefix && (
                  <span className="font-mono text-[11px] text-amber-300 bg-amber-900/50 px-1.5 rounded">
                    {currentSession.trackingPrefix}
                  </span>
                )}
              </div>
            ) : (
              /* Logged in as specific Courier: isolated courier browser mode */
              <div className="flex items-center gap-2 bg-cyan-950/60 border border-cyan-800/60 px-3 py-1.5 rounded-xl text-xs">
                <UserCheck className="w-4 h-4 text-cyan-400 shrink-0" />
                <span className="font-bold text-white whitespace-nowrap">{currentSession.displayName}</span>
                {activeCourier && (
                  <span className="font-mono text-[11px] text-cyan-300">{activeCourier.code}</span>
                )}
              </div>
            )}

            {/* Portal Switch / Login Button */}
            <button
              type="button"
              onClick={() => setShowLoginModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition shadow-sm whitespace-nowrap shrink-0"
              title="تسجيل الدخول أو تبديل الحساب"
            >
              <KeyRound className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">تبديل الحساب</span>
            </button>

            <button
              type="button"
              onClick={logout}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-700 text-slate-300 hover:text-rose-300 hover:bg-rose-950/40 hover:border-rose-800/60 text-xs font-bold transition shrink-0"
              title="تسجيل الخروج"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج</span>
            </button>

            {/* Install PWA Button */}
            <button
              type="button"
              onClick={() => setShowInstallModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-500 hover:from-emerald-500 hover:to-teal-400 text-white font-bold text-xs shadow-lg shadow-emerald-700/30 ring-2 ring-emerald-400/50 transition active:scale-95 shrink-0"
              title="تنزيل وتثبيت التطبيق على الموبايل أو اللابتوب"
            >
              <Download className="w-4 h-4 animate-bounce text-emerald-100" />
              <span className="font-extrabold hidden sm:inline">تثبيت التطبيق 📲</span>
            </button>

            {/* Sound toggle */}
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`p-2 rounded-xl border text-xs transition ${
                soundEnabled
                  ? 'border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800'
                  : 'border-rose-900/40 text-rose-400 bg-rose-950/20'
              }`}
              title={soundEnabled ? 'كتم التنبيهات الصوتية' : 'تفعيل التنبيهات الصوتية'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {/* Reset Data */}
            <button
              type="button"
              onClick={() => {
                if (confirm('هل ترغب في إعادة ضبط بيانات البيك أب والمناديب والتجار للوضع الافتراضي؟')) {
                  resetToDefaultData();
                }
              }}
              className="p-2 rounded-xl border border-slate-700 text-slate-400 hover:text-white hover:bg-slate-800 text-xs transition"
              title="إعادة ضبط البيانات التجريبية"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Login & Portal Switch Modal */}
      <LoginModal isOpen={showLoginModal} onClose={() => setShowLoginModal(false)} />

      {/* PWA Install Guide Modal */}
      {showInstallModal && <PWAInstallModal onClose={() => setShowInstallModal(false)} />}
    </header>
  );
};
