import React, { useState } from 'react';
import { usePickup } from '../../context/PickupContext';
import { Send, MapPin, Truck, Package, PlusCircle, Sparkles } from 'lucide-react';
import { COVERAGE_ZONES } from '../../data/mockData';

interface QuickDispatchBarProps {
  onOpenFullModal: () => void;
}

export const QuickDispatchBar: React.FC<QuickDispatchBarProps> = ({ onOpenFullModal }) => {
  const { merchants, couriers, addNewPickup, playAudioBeep } = usePickup();

  const [mode, setMode] = useState<'existing' | 'new'>('existing');
  const [selectedMerchantId, setSelectedMerchantId] = useState<string>(merchants[0]?.id || '');
  const [newStoreName, setNewStoreName] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newZone, setNewZone] = useState(COVERAGE_ZONES[0]);
  const [selectedCourierId, setSelectedCourierId] = useState<string>(couriers[0]?.id || '');
  const [expectedParcels, setExpectedParcels] = useState<number>(5);

  const selectedMerchant = merchants.find((m) => m.id === selectedMerchantId);

  // Auto-recommend courier based on merchant's zone
  const recommendedCourier = couriers.find((c) => {
    const targetZone = mode === 'existing' ? selectedMerchant?.zone : newZone;
    return c.zone === targetZone && c.status !== 'offline';
  }) || couriers[0];

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (mode === 'existing') {
      if (!selectedMerchantId) return;
      addNewPickup({
        merchantId: selectedMerchantId,
        courierId: selectedCourierId || recommendedCourier.id,
        scheduledTime: 'اليوم خلال ساعتين',
        priority: 'high',
        expectedParcelsCount: expectedParcels,
        notes: 'إسناد سريع من لوحة المراقبة'
      });
    } else {
      if (!newStoreName.trim() || !newAddress.trim()) {
        alert('يرجى كتابة اسم متجر التاجر وعنوانه بالتفصيل');
        return;
      }
      addNewPickup({
        newMerchant: {
          name: newStoreName,
          storeName: newStoreName,
          phone: newPhone || '01000000000',
          city: 'القاهرة',
          zone: newZone,
          address: newAddress,
          notes: 'تاجر تم إضافته عبر الإسناد السريع'
        },
        courierId: selectedCourierId || recommendedCourier.id,
        scheduledTime: 'اليوم خلال ساعتين',
        priority: 'high',
        expectedParcelsCount: expectedParcels,
        notes: 'إسناد فوري لعنوان تاجر جديد'
      });

      // reset form
      setNewStoreName('');
      setNewAddress('');
      setNewPhone('');
    }
  };

  return (
    <div className="bg-gradient-to-r from-slate-900 via-slate-850 to-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-700/80 shadow-2xl relative overflow-hidden">
      {/* Decorative accent glow */}
      <div className="absolute top-0 right-0 w-64 h-32 bg-emerald-500/10 blur-3xl pointer-events-none rounded-full" />
      <div className="absolute bottom-0 left-0 w-64 h-32 bg-cyan-500/10 blur-3xl pointer-events-none rounded-full" />

      <div className="relative space-y-4">
        {/* Title & switch */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-md shadow-emerald-600/30">
              <Send className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-sm sm:text-base text-white flex items-center gap-2">
                <span>إسناد وتوجيه عنوان بيك أب سريع لمندوب</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  ارمي عنوان للمندوب ⚡
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                أدخل عنوان التاجر ووجهه مباشرة لهاتف المندوب مع إشعار صوتي فوري
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex p-0.5 bg-slate-950 rounded-xl border border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setMode('existing')}
                className={`px-3 py-1 rounded-lg font-bold transition ${
                  mode === 'existing'
                    ? 'bg-slate-800 text-cyan-300 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                تاجر مسجل مسبقاً
              </button>
              <button
                type="button"
                onClick={() => setMode('new')}
                className={`px-3 py-1 rounded-lg font-bold transition ${
                  mode === 'new'
                    ? 'bg-slate-800 text-cyan-300 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                + عنوان تاجر جديد
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenFullModal}
              className="text-xs text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-xl border border-slate-700 transition flex items-center gap-1"
            >
              <PlusCircle className="w-3.5 h-3.5 text-emerald-400" />
              <span>نموذج مفصل</span>
            </button>
          </div>
        </div>

        {/* Quick form */}
        <form onSubmit={handleQuickSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          {mode === 'existing' ? (
            <div className="md:col-span-4 space-y-1">
              <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                <span>اختر التاجر:</span>
                {selectedMerchant && (
                  <span className="text-[10px] text-cyan-400 font-mono">{selectedMerchant.zone}</span>
                )}
              </label>
              <select
                value={selectedMerchantId}
                onChange={(e) => {
                  setSelectedMerchantId(e.target.value);
                  const m = merchants.find((x) => x.id === e.target.value);
                  if (m) {
                    const match = couriers.find((c) => c.zone === m.zone);
                    if (match) setSelectedCourierId(match.id);
                  }
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white outline-none focus:border-emerald-500 font-medium"
              >
                {merchants.map((m) => (
                  <option key={m.id} value={m.id} className="bg-slate-900">
                    {m.storeName} - {m.name} ({m.zone})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <>
              <div className="md:col-span-2 space-y-1">
                <label className="text-xs font-semibold text-slate-300">اسم المتجر / البراند:</label>
                <input
                  type="text"
                  value={newStoreName}
                  onChange={(e) => setNewStoreName(e.target.value)}
                  placeholder="مثال: براند النور فاشن"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500"
                  required
                />
              </div>

              <div className="md:col-span-3 space-y-1">
                <label className="text-xs font-semibold text-slate-300">عنوان التاجر بالتفصيل:</label>
                <input
                  type="text"
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="شارع عباس العقاد عمارة 14 الدور 2"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500"
                  required
                />
              </div>

              <div className="md:col-span-2 space-y-1">
                <label className="text-xs font-semibold text-slate-300">المنطقة:</label>
                <select
                  value={newZone}
                  onChange={(e) => {
                    setNewZone(e.target.value);
                    const match = couriers.find((c) => c.zone === e.target.value);
                    if (match) setSelectedCourierId(match.id);
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2.5 text-xs text-white outline-none focus:border-emerald-500"
                >
                  {COVERAGE_ZONES.map((z) => (
                    <option key={z} value={z} className="bg-slate-900">
                      {z}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {/* Expected parcels */}
          <div className="md:col-span-2 space-y-1">
            <label className="text-xs font-semibold text-slate-300 flex items-center gap-1">
              <Package className="w-3.5 h-3.5 text-cyan-400" />
              <span>الطرود المتوقعة:</span>
            </label>
            <input
              type="number"
              min={1}
              max={500}
              value={expectedParcels}
              onChange={(e) => setExpectedParcels(Number(e.target.value))}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white font-mono font-bold outline-none focus:border-emerald-500"
            />
          </div>

          {/* Courier Selector */}
          <div className="md:col-span-3 space-y-1">
            <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
              <span className="flex items-center gap-1">
                <Truck className="w-3.5 h-3.5 text-emerald-400" />
                <span>إسناد للمندوب:</span>
              </span>
              <span className="text-[10px] text-emerald-400">
                {recommendedCourier && recommendedCourier.id === selectedCourierId ? '⭐ الأقرب للمنطقة' : ''}
              </span>
            </label>
            <select
              value={selectedCourierId}
              onChange={(e) => setSelectedCourierId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white font-medium outline-none focus:border-emerald-500"
            >
              {couriers.map((c) => (
                <option key={c.id} value={c.id} className="bg-slate-900">
                  {c.name} ({c.zone}) - معه {c.activeTasksCount} مهام
                </option>
              ))}
            </select>
          </div>

          {/* Dispatch Button */}
          <div className="md:col-span-2">
            <button
              type="submit"
              className="w-full h-[42px] rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white font-bold text-xs shadow-lg shadow-emerald-700/30 transition flex items-center justify-center gap-2 active:scale-95"
            >
              <Send className="w-4 h-4" />
              <span>إرسال العنوان الآن 🚀</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
