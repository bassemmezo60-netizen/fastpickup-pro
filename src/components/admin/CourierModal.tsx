import React, { useState } from 'react';
import { usePickup } from '../../context/PickupContext';
import { Courier, VehicleType } from '../../types';
import { COVERAGE_ZONES } from '../../data/mockData';
import { X, Truck, UserPlus, Phone, KeyRound, User, Edit3, ShieldAlert } from 'lucide-react';

interface CourierModalProps {
  onClose: () => void;
  initialCourier?: Courier | null;
}

export const CourierModal: React.FC<CourierModalProps> = ({ onClose, initialCourier }) => {
  const { addCourier, updateCourier, playAudioBeep } = usePickup();
  const isEditing = Boolean(initialCourier);

  const [name, setName] = useState(initialCourier?.name || '');
  const [phone, setPhone] = useState(initialCourier?.phone || '');
  const [username, setUsername] = useState(initialCourier?.username || '');
  const [password, setPassword] = useState(initialCourier?.password || '123');
  const [vehicleType, setVehicleType] = useState<VehicleType>(initialCourier?.vehicleType || 'motorcycle');
  const [vehiclePlate, setVehiclePlate] = useState(initialCourier?.vehiclePlate || '');
  const [zone, setZone] = useState(initialCourier?.zone || COVERAGE_ZONES[0]);
  const [status, setStatus] = useState<'active' | 'busy' | 'offline'>(initialCourier?.status || 'active');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !vehiclePlate.trim()) {
      alert('يرجى ملء جميع البيانات الأساسية للمندوب');
      return;
    }

    const cleanUsername = username.trim().toLowerCase() || `c${Math.floor(100 + Math.random() * 900)}`;

    if (isEditing && initialCourier) {
      updateCourier(initialCourier.id, {
        name,
        phone,
        username: cleanUsername,
        password: password.trim() || '123',
        vehicleType,
        vehiclePlate,
        zone,
        status
      });
    } else {
      const initial = name.trim().replace(/^كابتن\s+/i, '').charAt(0) || 'C';
      const svgAvatar = `data:image/svg+xml;utf8,${encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#059669"/><stop offset="100%" stop-color="#0284c7"/></linearGradient></defs><rect width="120" height="120" rx="24" fill="url(#g)"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Cairo, Arial, sans-serif" font-size="48" font-weight="bold">${initial}</text></svg>`
      )}`;

      addCourier({
        name,
        phone,
        username: cleanUsername,
        password: password.trim() || '123',
        avatar: svgAvatar,
        vehicleType,
        vehiclePlate,
        zone,
        status,
        currentLocationName: `قطاع ${zone}`,
        batteryLevel: 95
      });
    }

    playAudioBeep('success');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/70">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/40">
              {isEditing ? <Edit3 className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="font-bold text-base text-white">
                {isEditing ? `تعديل بيانات الكابتن: ${initialCourier?.name}` : 'إضافة مندوب جديد وتعيين حسابه'}
              </h3>
              <p className="text-xs text-slate-400">
                تسجيل بيانات كابتن التوصيل، مركبته، وبيانات الدخول لتطبيقه
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-4 flex-1">
          {/* Section: Basic info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-slate-300 font-medium">اسم المندوب (الكابتن) *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: كابتن حسام محمود"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-300 font-medium">رقم الهاتف الشخصي *</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01099887766"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500"
                required
              />
            </div>
          </div>

          {/* Section: Login Credentials for the Courier */}
          <div className="p-4 rounded-xl bg-slate-950/90 border border-cyan-800/40 space-y-3">
            <div className="flex items-center gap-2 text-cyan-400 text-xs font-bold">
              <KeyRound className="w-4 h-4" />
              <span>بيانات تسجيل دخول المندوب لتطبيقه (Login Credentials):</span>
            </div>
            <p className="text-[11px] text-slate-400">
              يستخدم المندوب اسم المستخدم وكلمة المرور هذه لتسجيل الدخول إلى تطبيق الهاتف الخاص به لمتابعة شحناته المسندة إليه فقط.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-slate-300 font-medium">اسم المستخدم (Username) *</label>
                <div className="relative">
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="مثال: c106 أو ahmed_sami"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-cyan-500 font-mono"
                  />
                  <User className="w-3.5 h-3.5 absolute right-3 top-3 text-slate-500" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300 font-medium">كلمة المرور / الرمز السري (PIN) *</label>
                <div className="relative">
                  <input
                    type="text"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="123"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-cyan-500 font-mono tracking-wider"
                    required
                  />
                  <KeyRound className="w-3.5 h-3.5 absolute right-3 top-3 text-slate-500" />
                </div>
              </div>
            </div>
          </div>

          {/* Section: Vehicle & Zone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-slate-300 font-medium">نوع المركبة *</label>
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500"
              >
                <option value="motorcycle">موتوسيكل (سريع وخفيف)</option>
                <option value="van">فان مقفولة (شحنات كبيرة)</option>
                <option value="car">سيارة ملاكي</option>
                <option value="bicycle">سكوتر / دراجة</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-300 font-medium">رقم لوحة المركبة *</label>
              <input
                type="text"
                value={vehiclePlate}
                onChange={(e) => setVehiclePlate(e.target.value)}
                placeholder="أ ب ج 1234"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-slate-300 font-medium">قطاع التغطية الأساسي *</label>
              <select
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500"
              >
                {COVERAGE_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-300 font-medium">حالة المندوب</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'active' | 'busy' | 'offline')}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500"
              >
                <option value="active">🟢 متاح ونشط</option>
                <option value="busy">🟡 مشغول في مهمة</option>
                <option value="offline">⚪ غير متصل / إجازة</option>
              </select>
            </div>
          </div>

          <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-medium border border-slate-700 transition"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md transition"
            >
              {isEditing ? 'حفظ التعديلات' : 'إضافة المندوب وحفظ حسابه'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
