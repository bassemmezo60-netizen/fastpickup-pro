import React, { useState } from 'react';
import { usePickup } from '../../context/PickupContext';
import {
  ShieldCheck,
  Smartphone,
  User,
  KeyRound,
  Truck,
  ArrowLeft,
  X,
  Sparkles,
  AlertCircle,
  Building2
} from 'lucide-react';

interface LoginModalProps {
  isOpen: boolean;
  onClose?: () => void;
  canClose?: boolean;
}

export const LoginModal: React.FC<LoginModalProps> = ({ isOpen, onClose, canClose = true }) => {
  const { currentSession, loginAsOwner, loginAsCourier, loginAsCompany, couriers, companies } = usePickup();

  const [activeTab, setActiveTab] = useState<'owner' | 'courier' | 'company'>(
    currentSession.role === 'courier'
      ? 'courier'
      : currentSession.role === 'company'
      ? 'company'
      : 'owner'
  );

  // Owner / Staff form
  const [ownerUsername, setOwnerUsername] = useState('admin');
  const [ownerPassword, setOwnerPassword] = useState('1234');
  const [ownerError, setOwnerError] = useState('');

  // Courier form
  const [courierIdentifier, setCourierIdentifier] = useState('c101');
  const [courierPin, setCourierPin] = useState('123');
  const [courierError, setCourierError] = useState('');

  // Company form
  const [companyUsername, setCompanyUsername] = useState(companies[0]?.username || 'amazon');
  const [companyPassword, setCompanyPassword] = useState('123');
  const [companyError, setCompanyError] = useState('');

  if (!isOpen) return null;

  const handleOwnerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setOwnerError('');
    const success = loginAsOwner(ownerPassword, ownerUsername);
    if (success) {
      if (onClose) onClose();
    } else {
      setOwnerError('اسم المستخدم أو رمز المرور غير صحيح. جرب admin / 1234');
    }
  };

  const handleCourierSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCourierError('');
    const success = loginAsCourier(courierIdentifier, courierPin);
    if (success) {
      if (onClose) onClose();
    } else {
      setCourierError('اسم المستخدم أو رمز الدخول غير صحيح. يمكنك اختيار مندوب من القائمة السريعة أدناه.');
    }
  };

  const handleCompanySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCompanyError('');
    const success = loginAsCompany(companyUsername, companyPassword);
    if (success) {
      if (onClose) onClose();
    } else {
      setCompanyError('بيانات دخول الشركة غير صحيحة أو الحساب غير مفعل.');
    }
  };

  const selectCourierPreset = (username: string, pin: string) => {
    setCourierIdentifier(username);
    setCourierPin(pin);
    const success = loginAsCourier(username, pin);
    if (success && onClose) {
      onClose();
    }
  };

  const selectCompanyPreset = (username: string, password: string) => {
    setCompanyUsername(username);
    setCompanyPassword(password);
    const success = loginAsCompany(username, password);
    if (success && onClose) {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-md rounded-3xl shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[95vh] overflow-y-auto">
        {/* Header */}
        <div className="p-6 bg-gradient-to-b from-slate-950 to-slate-900 border-b border-slate-800 text-center relative">
          {canClose && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="absolute left-4 top-4 p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition"
              title="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          )}

          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-emerald-500 via-teal-600 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-500/20 mb-3 ring-2 ring-emerald-400/30">
            <Truck className="w-7 h-7 text-white" />
          </div>

          <h2 className="text-xl font-black text-white">بوابة تسجيل الدخول</h2>
          <p className="text-xs text-slate-400 mt-1">
            اختر نوع الحساب لتسجيل الدخول الدائم في نظام FastPickup
          </p>

          {/* Portal Switcher Tabs (3 Portals) */}
          <div className="grid grid-cols-3 p-1 mt-5 bg-slate-950 rounded-2xl border border-slate-800 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('owner')}
              className={`py-2 px-2 rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1.5 ${
                activeTab === 'owner'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-700/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>الإدارة</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('courier')}
              className={`py-2 px-2 rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1.5 ${
                activeTab === 'courier'
                  ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md shadow-cyan-700/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>المندوب</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('company')}
              className={`py-2 px-2 rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1.5 ${
                activeTab === 'company'
                  ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-md shadow-amber-700/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>الشركات</span>
            </button>
          </div>
        </div>

        {/* Tab Content */}
        <div className="p-6">
          {activeTab === 'owner' && (
            <form onSubmit={handleOwnerSubmit} className="space-y-4">
              <div className="bg-emerald-950/40 border border-emerald-800/40 rounded-xl p-3 text-xs text-emerald-300 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-emerald-400" />
                <div>
                  <p className="font-bold">صلاحيات المالك وفريق التشغيل:</p>
                  <p className="text-[11px] text-emerald-300/80 mt-0.5">
                    إدارة الشحنات، الشركات، المخزن، الحضور، المناديب، التجار، وطباعة البوالص والمنافستات.
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300 font-medium">اسم المستخدم</label>
                <div className="relative">
                  <input
                    type="text"
                    value={ownerUsername}
                    onChange={(e) => setOwnerUsername(e.target.value)}
                    placeholder="admin"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl pr-9 pl-3 py-2.5 text-xs text-white font-mono outline-none focus:border-emerald-500"
                    required
                  />
                  <User className="w-4 h-4 absolute right-3 top-3 text-slate-500" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300 font-medium">رمز الدخول أو PIN *</label>
                <div className="relative">
                  <input
                    type="password"
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    placeholder="أدخل رمز الدخول (افتراضي: 1234)"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500 font-mono tracking-widest text-center"
                    required
                  />
                  <KeyRound className="w-4 h-4 absolute right-3 top-3 text-slate-500" />
                </div>
                <p className="text-[10px] text-slate-400">الجلسة محفوظة تلقائياً ولا تنتهي إلا عند الضغط على خروج</p>
              </div>

              {ownerError && (
                <div className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-800/50 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{ownerError}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs shadow-lg shadow-emerald-700/30 transition flex items-center justify-center gap-2"
              >
                <span>دخول لوحة تحكم المالك 👑</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            </form>
          )}

          {activeTab === 'courier' && (
            <form onSubmit={handleCourierSubmit} className="space-y-4">
              <div className="bg-cyan-950/40 border border-cyan-800/40 rounded-xl p-3 text-xs text-cyan-300 flex items-start gap-2">
                <Smartphone className="w-4 h-4 mt-0.5 shrink-0 text-cyan-400" />
                <div>
                  <p className="font-bold">بوابة المندوب المخصصة:</p>
                  <p className="text-[11px] text-cyan-300/80 mt-0.5">
                    يدخل كل مندوب بحسابه الخاص لعرض عناوين البيك أب المسندة إليه فقط ومسح الباركودات وتوقيع التجار.
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300 font-medium">اسم المستخدم أو كود المندوب *</label>
                <div className="relative">
                  <input
                    type="text"
                    value={courierIdentifier}
                    onChange={(e) => setCourierIdentifier(e.target.value)}
                    placeholder="مثال: c101 أو C-101 أو رقم الهاتف"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl pr-9 pl-3 py-2.5 text-xs text-white outline-none focus:border-cyan-500 font-mono"
                    required
                  />
                  <User className="w-4 h-4 absolute right-3 top-3 text-slate-500" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300 font-medium">كلمة المرور / الرمز السري (PIN) *</label>
                <div className="relative">
                  <input
                    type="password"
                    value={courierPin}
                    onChange={(e) => setCourierPin(e.target.value)}
                    placeholder="أدخل كلمة المرور (افتراضي: 123)"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none focus:border-cyan-500 font-mono tracking-widest text-center"
                    required
                  />
                  <KeyRound className="w-4 h-4 absolute right-3 top-3 text-slate-500" />
                </div>
                <p className="text-[10px] text-slate-400">الرمز السري الافتراضي للمناديب: 123</p>
              </div>

              {courierError && (
                <div className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-800/50 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{courierError}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-xs shadow-lg shadow-cyan-700/30 transition flex items-center justify-center gap-2"
              >
                <span>دخول تطبيق المندوب 📲</span>
                <ArrowLeft className="w-4 h-4" />
              </button>

              {/* Quick Select Courier */}
              <div className="pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] text-slate-400 font-medium">اختيار سريع لمندوب للتجربة:</span>
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                </div>
                <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                  {couriers.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        selectCourierPreset(c.username || c.code.toLowerCase().replace('-', ''), c.password || '123')
                      }
                      className="text-right p-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/50 text-[11px] transition flex flex-col"
                    >
                      <span className="font-bold text-white truncate">{c.name}</span>
                      <span className="text-[10px] text-cyan-400 font-mono">
                        يوزر: {c.username || c.code} (PIN: {c.password || '123'})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </form>
          )}

          {activeTab === 'company' && (
            <form onSubmit={handleCompanySubmit} className="space-y-4">
              <div className="bg-amber-950/40 border border-amber-800/40 rounded-xl p-3 text-xs text-amber-200 flex items-start gap-2">
                <Building2 className="w-4 h-4 mt-0.5 shrink-0 text-amber-400" />
                <div>
                  <p className="font-bold">بوابة الشركات والعملاء المتعاقدين:</p>
                  <p className="text-[11px] text-amber-200/80 mt-0.5">
                    ترى الشركة شحناتها فقط، وعند إضافة شحنة جديدة يبدأ التراك تلقائياً بالكود المخصص لها.
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300 font-medium">اسم المستخدم أو رقم الهاتف *</label>
                <div className="relative">
                  <input
                    type="text"
                    value={companyUsername}
                    onChange={(e) => setCompanyUsername(e.target.value)}
                    placeholder="مثال: amazon أو shipfast"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl pr-9 pl-3 py-2.5 text-xs text-white outline-none focus:border-amber-500 font-mono"
                    required
                  />
                  <Building2 className="w-4 h-4 absolute right-3 top-3 text-slate-500" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300 font-medium">كلمة المرور *</label>
                <div className="relative">
                  <input
                    type="password"
                    value={companyPassword}
                    onChange={(e) => setCompanyPassword(e.target.value)}
                    placeholder="كلمة مرور حساب الشركة"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none focus:border-amber-500 font-mono tracking-widest text-center"
                    required
                  />
                  <KeyRound className="w-4 h-4 absolute right-3 top-3 text-slate-500" />
                </div>
              </div>

              {companyError && (
                <div className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-800/50 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{companyError}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-bold text-xs shadow-lg shadow-amber-700/30 transition flex items-center justify-center gap-2"
              >
                <span>دخول بوابة الشركة 🏢</span>
                <ArrowLeft className="w-4 h-4" />
              </button>

              {companies.length > 0 && (
                <div className="pt-2 border-t border-slate-800">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] text-slate-400 font-medium">دخول سريع لشركة مسجلة:</span>
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                    {companies
                      .filter((c) => c.isActive)
                      .map((comp) => (
                        <button
                          key={comp.id}
                          type="button"
                          onClick={() => selectCompanyPreset(comp.username, comp.password)}
                          className="text-right p-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/50 text-[11px] transition flex items-center justify-between"
                        >
                          <span className="font-bold text-white truncate">{comp.name}</span>
                          <span className="text-[10px] text-amber-400 font-mono shrink-0 mr-2">
                            {comp.username} | {comp.trackingPrefix}
                          </span>
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
