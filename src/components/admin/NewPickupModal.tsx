import React, { useState } from 'react';
import { usePickup } from '../../context/PickupContext';
import { PriorityLevel } from '../../types';
import { COVERAGE_ZONES } from '../../data/mockData';
import { X, Send, MapPin, Truck, Calendar, Package, AlertCircle } from 'lucide-react';

interface NewPickupModalProps {
  onClose: () => void;
}

export const NewPickupModal: React.FC<NewPickupModalProps> = ({ onClose }) => {
  const { merchants, couriers, addNewPickup } = usePickup();

  const [useExistingMerchant, setUseExistingMerchant] = useState<boolean>(true);
  const [merchantId, setMerchantId] = useState<string>(merchants[0]?.id || '');

  // New merchant fields
  const [storeName, setStoreName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [zone, setZone] = useState(COVERAGE_ZONES[0]);
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [category, setCategory] = useState('ملابس وأزياء');

  // Task details
  const [courierId, setCourierId] = useState<string>(couriers[0]?.id || '');
  const [scheduledTime, setScheduledTime] = useState('اليوم: خلال ساعتين');
  const [priority, setPriority] = useState<PriorityLevel>('normal');
  const [expectedParcels, setExpectedParcels] = useState<number>(10);
  const [notes, setNotes] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (useExistingMerchant) {
      if (!merchantId) return;
      addNewPickup({
        merchantId,
        courierId: courierId || null,
        scheduledTime,
        priority,
        expectedParcelsCount: Number(expectedParcels) || 1,
        notes
      });
    } else {
      if (!storeName.trim() || !address.trim()) {
        alert('يرجى ملء اسم المتجر والعنوان');
        return;
      }
      addNewPickup({
        newMerchant: {
          name: contactName || storeName,
          storeName,
          phone,
          city: 'القاهرة',
          zone,
          address,
          landmark,
          category,
          notes
        },
        courierId: courierId || null,
        scheduledTime,
        priority,
        expectedParcelsCount: Number(expectedParcels) || 1,
        notes
      });
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/70">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-600 flex items-center justify-center text-white">
              <Send className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">إنشاء وإسناد أمر بيك أب جديد</h3>
              <p className="text-xs text-slate-400">توجيه عنوان التاجر إلى هاتف المندوب للمتابعة الحية</p>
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
          {/* Merchant Type Selector */}
          <div className="flex p-1 bg-slate-950 rounded-xl border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setUseExistingMerchant(true)}
              className={`flex-1 py-2 rounded-lg font-bold transition ${
                useExistingMerchant ? 'bg-slate-800 text-emerald-400 shadow-sm' : 'text-slate-400'
              }`}
            >
              اختيار تاجر مسجل بقاعدة البيانات
            </button>
            <button
              type="button"
              onClick={() => setUseExistingMerchant(false)}
              className={`flex-1 py-2 rounded-lg font-bold transition ${
                !useExistingMerchant ? 'bg-slate-800 text-emerald-400 shadow-sm' : 'text-slate-400'
              }`}
            >
              + إدخال عنوان وبيانات تاجر جديد
            </button>
          </div>

          {useExistingMerchant ? (
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300 block">اختر التاجر:</label>
              <select
                value={merchantId}
                onChange={(e) => setMerchantId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-white outline-none focus:border-emerald-500"
              >
                {merchants.map((m) => (
                  <option key={m.id} value={m.id} className="bg-slate-900">
                    {m.storeName} - {m.name} | {m.zone} ({m.phone})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-3 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-slate-300 block font-medium">اسم المتجر / البراند:</label>
                  <input
                    type="text"
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="مثال: تريند كولكشن"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500"
                    required={!useExistingMerchant}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-slate-300 block font-medium">اسم المسؤول بالمتجر:</label>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="أ/ أحمد كمال"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-slate-300 block font-medium">رقم الهاتف / الواتساب:</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01012345678"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-slate-300 block font-medium">المنطقة الجغرافية:</label>
                  <select
                    value={zone}
                    onChange={(e) => setZone(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500"
                  >
                    {COVERAGE_ZONES.map((z) => (
                      <option key={z} value={z} className="bg-slate-900">
                        {z}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300 block font-medium">العنوان التفصيلي:</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="الشارع، رقم العمارة، رقم المحل أو الشقة..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500"
                  required={!useExistingMerchant}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300 block font-medium">علامة مميزة (Landmark):</label>
                <input
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="بجوار صيدلية أو بنك أو محطة مترو..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          )}

          {/* Courier Assignment */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300 block">إسناد البيك أب للمندوب:</label>
            <select
              value={courierId}
              onChange={(e) => setCourierId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-white outline-none focus:border-emerald-500"
            >
              {couriers.map((c) => (
                <option key={c.id} value={c.id} className="bg-slate-900">
                  {c.name} ({c.zone}) - معه حالياً {c.activeTasksCount} مهام
                </option>
              ))}
            </select>
          </div>

          {/* Details row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-slate-300 block font-medium">عدد الطرود المتوقعة:</label>
              <input
                type="number"
                min={1}
                value={expectedParcels}
                onChange={(e) => setExpectedParcels(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white font-mono outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-300 block font-medium">الوقت المجدول للاستلام:</label>
              <input
                type="text"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                placeholder="اليوم: 02:00 م - 04:00 م"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-300 block font-medium">درجة الأولوية:</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500"
              >
                <option value="normal" className="bg-slate-900">عادي (Normal)</option>
                <option value="high" className="bg-slate-900">أولوية مرتفعة (High)</option>
                <option value="urgent" className="bg-slate-900">عاجل وفوري (Urgent)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-slate-300 block font-medium">تعليمات وملاحظات للمندوب:</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مثال: الشحنات زجاجية، التواصل مع أ/ ياسمين قبل الوصول بربع ساعة..."
              rows={2}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500 resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-medium border border-slate-700 transition"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-700/30 transition flex items-center gap-2"
            >
              <Send className="w-4 h-4" />
              <span>إسناد المهمة وإرسال العنوان للمندوب</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
