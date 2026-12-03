import React, { useState } from 'react';
import { Lock, Search, ShieldCheck, Store, Truck, User, Users } from 'lucide-react';
import { apiRequest, formatCurrencyEGP, formatTimeArabic } from '../lib/api.ts';
import type { AuthUser, SystemSettings } from '../types.ts';
import { PWAInstallButton } from './PWAControls.tsx';

interface LoginScreenProps {
  adminClaimed: boolean;
  settings: SystemSettings;
  authNotice?: string | null;
  onAuthenticated: (token: string, user: AuthUser) => void;
}

type PortalTab = 'staff' | 'courier' | 'merchant' | 'track';

interface TrackLookupResult {
  trackCode: string;
  merchantName: string;
  missions: Array<{
    id: string;
    missionCode: string;
    missionType: string;
    status: string;
    statusReason?: string;
    warehouseRack?: string;
    merchantName: string;
    address: string;
    expectedCount: number;
    shipmentsCount: number;
    totalCod: number;
    receiptCode?: string;
    courierName: string;
    driverName: string;
    vehiclePlate: string;
    createdAt: string;
    completedAt?: string;
  }>;
  deliveries: Array<{
    id: string;
    trackingNumber: string;
    customerName: string;
    address: string;
    codAmount: number;
    status: string;
    statusReason?: string;
    courierName: string;
    createdAt: string;
  }>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  adminClaimed,
  settings,
  authNotice = null,
  onAuthenticated,
}) => {
  const [portal, setPortal] = useState<PortalTab>('staff');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('المالك ومدير العمليات');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Track Account / Waybill lookup state
  const [trackCodeInput, setTrackCodeInput] = useState('');
  const [trackResult, setTrackResult] = useState<TrackLookupResult | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [isTracking, setIsTracking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (portal === 'track') return;
    setError(null);
    setIsLoading(true);

    try {
      const endpoint = !adminClaimed && portal === 'staff' ? '/api/auth/claim-admin' : '/api/auth/login';
      const payload =
        !adminClaimed && portal === 'staff'
          ? { username, password, fullName }
          : { username, password, portal };

      const res = await apiRequest<{ token: string; user: AuthUser }>(endpoint, {
        method: 'POST',
        body: payload,
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleTrackLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackCodeInput.trim()) return;
    setTrackError(null);
    setTrackResult(null);
    setIsTracking(true);
    try {
      const res = await apiRequest<TrackLookupResult>(
        `/api/track/${encodeURIComponent(trackCodeInput.trim())}`,
      );
      setTrackResult(res);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'لم يتم العثور على شحنات لهذا الكود.');
    } finally {
      setIsTracking(false);
    }
  };

  const statusArabic: Record<string, string> = {
    pending: 'في الانتظار',
    assigned: 'مسند للمندوب',
    en_route: 'في الطريق للتاجر',
    arrived: 'عند مقر التاجر',
    completed: 'تم السحب',
    delivered_to_hub: 'وصل الهاب',
    warehouse_stocked: 'تم التسكين بالمخزن',
    cancelled: 'ملغي / كنسل',
    merchant_not_ready: 'التاجر غير جاهز',
    postponed: 'مؤجل',
    out_for_delivery: 'خرج للتسليم',
    delivered: 'تم التسليم',
    returned: 'مرتجع',
  };

  return (
    <div className="min-h-screen bg-black text-zinc-100 flex flex-col justify-between antialiased">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-zinc-950/95 backdrop-blur-md border-b border-amber-500/20 text-white shadow-xl">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 via-yellow-500 to-amber-400 flex items-center justify-center text-xl shadow-lg shadow-amber-500/20">
              {settings.companyLogoEmoji || '🚚'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 bg-clip-text text-transparent">
                  {settings.companyName || 'FastPickup'}
                </span>
              </div>
              <p className="text-xs text-zinc-400 hidden sm:block">
                {settings.companySubtitle || 'منظومة سحب البيك أب ومتابعة المناديب لحظياً'}
              </p>
            </div>
          </div>

          <PWAInstallButton companyName={settings.companyName} />
        </div>
      </header>

      <main className="mx-auto my-6 w-full max-w-lg px-4">
        <div className="rounded-2xl border border-amber-500/25 bg-zinc-950 p-5 sm:p-7 shadow-2xl space-y-5">
          {authNotice && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2.5 text-xs font-bold text-amber-200 text-center">
              ⚠️ {authNotice}
            </div>
          )}
          {/* Separate Portal Switcher */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-xl bg-black p-1.5 border border-zinc-800">
            <button
              type="button"
              onClick={() => {
                setPortal('staff');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-bold transition whitespace-nowrap ${
                portal === 'staff'
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-black shadow'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Users className="h-3.5 w-3.5 shrink-0" />
              <span>المالك والموظف</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPortal('courier');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-bold transition whitespace-nowrap ${
                portal === 'courier'
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-black shadow'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Truck className="h-3.5 w-3.5 shrink-0" />
              <span>بوابة المندوب</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPortal('merchant');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-bold transition whitespace-nowrap ${
                portal === 'merchant'
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-black shadow'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Store className="h-3.5 w-3.5 shrink-0" />
              <span>{settings.merchantPortalTitle || 'بوابة التاجر'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPortal('track');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-bold transition whitespace-nowrap ${
                portal === 'track'
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-black shadow'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span>حساب تراك</span>
            </button>
          </div>

          {portal === 'track' ? (
            <div className="space-y-4">
              <div className="text-center space-y-1">
                <h1 className="text-lg font-black text-white">متابعة أكونت تراك / بوليصة</h1>
                <p className="text-xs text-zinc-400">
                  أدخل كود التراك الخاص بالتاجر (مثل TRK-1001) أو رقم البوليصة أو كود البيك أب
                </p>
              </div>

              <form onSubmit={(e) => void handleTrackLookup(e)} className="flex gap-2">
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={trackCodeInput}
                  onChange={(e) => setTrackCodeInput(e.target.value)}
                  placeholder="TRK-1001 / PK-1081 / SHP-..."
                  className="flex-1 rounded-xl border border-zinc-800 bg-black px-3.5 py-2.5 text-sm font-mono text-white focus:border-amber-500 focus:outline-none min-h-[44px]"
                />
                <button
                  type="submit"
                  disabled={isTracking}
                  className="rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 px-4 py-2.5 text-xs font-black text-black disabled:opacity-50"
                >
                  {isTracking ? 'بحث...' : 'تتبع'}
                </button>
              </form>

              {trackError && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs font-semibold text-red-300">
                  {trackError}
                </div>
              )}

              {trackResult && (
                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  <div className="flex items-center justify-between text-xs border-b border-zinc-800 pb-2">
                    <span className="font-bold text-amber-300">{trackResult.merchantName || 'نتائج التتبع'}</span>
                    <span className="font-mono text-zinc-400">{trackResult.trackCode}</span>
                  </div>
                  {trackResult.missions.map((m) => (
                    <div key={m.id} className="rounded-xl border border-zinc-800 bg-black p-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-amber-400">{m.missionCode}</span>
                        <span className="font-bold text-emerald-400">{statusArabic[m.status] || m.status}</span>
                      </div>
                      <p className="text-zinc-300">{m.address}</p>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-zinc-400">
                        <span>المندوب: {m.courierName || 'لم يُسند'}</span>
                        {m.driverName && <span>السائق: {m.driverName}</span>}
                        {m.vehiclePlate && <span>العربية: {m.vehiclePlate}</span>}
                        {m.warehouseRack && <span className="text-amber-300">رف المخزن: {m.warehouseRack}</span>}
                      </div>
                      {m.statusReason && (
                        <p className="text-[11px] text-red-300">ملاحظة الحالة: {m.statusReason}</p>
                      )}
                      <div className="text-[11px] text-zinc-500 font-mono">
                        {formatTimeArabic(m.createdAt)} · {formatCurrencyEGP(m.totalCod, settings.currencyLabel)}
                      </div>
                    </div>
                  ))}
                  {trackResult.deliveries.map((d) => (
                    <div key={d.id} className="rounded-xl border border-zinc-800 bg-black p-3 space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-amber-400">{d.trackingNumber}</span>
                        <span className="font-bold text-emerald-400">{statusArabic[d.status] || d.status}</span>
                      </div>
                      <p className="text-white font-semibold">{d.customerName}</p>
                      <p className="text-zinc-400">{d.address}</p>
                      <p className="text-[11px] text-amber-300 font-mono">{formatCurrencyEGP(d.codAmount, settings.currencyLabel)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-1.5 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-400 text-black font-bold text-xl shadow-lg shadow-amber-500/20">
                  {!adminClaimed && portal === 'staff' ? (
                    <ShieldCheck className="h-6 w-6" />
                  ) : portal === 'courier' ? (
                    '🚚'
                  ) : portal === 'merchant' ? (
                    '🏪'
                  ) : (
                    '🔐'
                  )}
                </div>
                <h1 className="text-lg font-black text-white">
                  {!adminClaimed && portal === 'staff'
                    ? 'إعداد حساب المالك الأول'
                    : portal === 'staff'
                    ? settings.loginWelcomeTitle || 'بوابة المالك والموظفين'
                    : portal === 'courier'
                    ? settings.courierAppTitle || 'بوابة دخول المندوب'
                    : settings.merchantPortalTitle || 'بوابة دخول التاجر'}
                </h1>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  {!adminClaimed && portal === 'staff'
                    ? 'أنشئ بيانات المالك الرئيسية لمرة واحدة، وبعدها تُدار حسابات الموظفين والمناديب والتجار من الداخل.'
                    : portal === 'staff'
                    ? settings.loginWelcomeSubtitle || 'بوابة موحدة للمالك والموظفين — كل مستخدم يدخل بيوزر وصلاحيات مخصصة.'
                    : portal === 'courier'
                    ? 'دخول المندوب لمتابعة مهام السحب والتسليم وتصوير البوالص لحظياً.'
                    : 'دخول التاجر لمتابعة الشحنات وأوامر البيك أب وإيصالات التحصيل.'}
                </p>
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                {!adminClaimed && portal === 'staff' && (
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                      الاسم الكامل للمالك:
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-xl border border-zinc-800 bg-black px-3.5 py-2.5 text-sm text-white placeholder-zinc-600 focus:border-amber-500 focus:outline-none min-h-[44px]"
                      placeholder="مثال: باسم محمد"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    اسم المستخدم:
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-400/70" />
                    <input
                      type="text"
                      required
                      dir="ltr"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full rounded-xl border border-zinc-800 bg-black pr-10 pl-3.5 py-2.5 text-sm font-mono text-white placeholder-zinc-600 focus:border-amber-500 focus:outline-none min-h-[44px]"
                      placeholder={
                        portal === 'staff'
                          ? 'admin / employee'
                          : portal === 'courier'
                          ? 'courier_username'
                          : 'merchant_username'
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    كلمة المرور:
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-400/70" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      dir="ltr"
                      autoComplete={adminClaimed ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl border border-zinc-800 bg-black pr-10 pl-3.5 py-2.5 text-sm font-mono text-white placeholder-zinc-600 focus:border-amber-500 focus:outline-none min-h-[44px]"
                      placeholder="••••••••"
                    />
                  </div>
                </div>

                {error && (
                  <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs font-semibold text-red-300">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full rounded-xl bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-400 hover:from-amber-400 hover:to-yellow-400 px-4 py-3 text-sm font-black text-black shadow-lg shadow-amber-500/20 transition active:scale-[0.99] disabled:opacity-50 min-h-[48px]"
                >
                  {isLoading
                    ? 'جاري التحقق...'
                    : !adminClaimed && portal === 'staff'
                    ? 'تفعيل حساب المالك والدخول 🚀'
                    : 'دخول للبوابة 🚀'}
                </button>
              </form>
            </>
          )}

          <div className="border-t border-zinc-800 pt-3 text-center text-[11px] text-zinc-500">
            التسجيل العام معطل — تُنشأ حسابات الموظفين والمناديب والتجار من إدارة المستخدمين فقط.
          </div>
        </div>
      </main>

      <footer className="text-center text-xs text-zinc-600 py-3">
        {settings.companyName || 'FastPickup'} · منظومة التشغيل اللحظي
      </footer>
    </div>
  );
};
