import React, { useState } from 'react';
import { PickupTask, Courier } from '../../types';
import { usePickup } from '../../context/PickupContext';
import { X, Printer, Package, Truck, CheckSquare, Filter, Building2, User } from 'lucide-react';

interface PrintManifestModalProps {
  pickups: PickupTask[];
  onClose: () => void;
}

export const PrintManifestModal: React.FC<PrintManifestModalProps> = ({ pickups, onClose }) => {
  const { couriers } = usePickup();
  const [selectedCourierId, setSelectedCourierId] = useState<string>('all');

  const currentDate = new Date().toLocaleDateString('ar-EG', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const currentTime = new Date().toLocaleTimeString('ar-EG', {
    hour: '2-digit',
    minute: '2-digit'
  });

  // Filter pickups by selected courier
  const displayedPickups = pickups.filter((p) => {
    if (selectedCourierId === 'all') return true;
    return p.courierId === selectedCourierId;
  });

  const selectedCourier = couriers.find((c) => c.id === selectedCourierId);

  const totalExpected = displayedPickups.reduce((acc, p) => acc + (p.expectedParcelsCount || 0), 0);
  const totalActual = displayedPickups.reduce((acc, p) => acc + (p.actualParcelsCount || 0), 0);

  const handlePrint = () => {
    window.print();
  };

  const manifestNumber = `MNF-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}${String(new Date().getDate()).padStart(2, '0')}-${selectedCourierId === 'all' ? 'ALL' : selectedCourier?.code || 'GEN'}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-5xl rounded-2xl shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[94vh]">
        {/* Modal Header (Hidden during Print) */}
        <div className="flex flex-wrap items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/80 gap-3 print:hidden">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/40">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">طباعة منافيست سحب البيك أب الرسمي (Pickup Manifest)</h3>
              <p className="text-xs text-slate-400">كشف رسمي معتمد بعمليات الاستلام، الباركودات، وتواقيع التجار والتوريد للمخزن</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Courier Filter */}
            <div className="flex items-center gap-1.5 bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-700 text-xs">
              <Filter className="w-3.5 h-3.5 text-cyan-400" />
              <span className="text-slate-400">تصفية المنافيست:</span>
              <select
                value={selectedCourierId}
                onChange={(e) => setSelectedCourierId(e.target.value)}
                className="bg-transparent text-white font-bold outline-none cursor-pointer"
              >
                <option value="all" className="bg-slate-900">جميع المناديب (منافيست عام)</option>
                {couriers.map((c) => (
                  <option key={c.id} value={c.id} className="bg-slate-900">
                    كابتن: {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-700/30 transition"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة المنافيست 🖨️</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Sheet */}
        <div className="overflow-y-auto p-8 space-y-6 bg-slate-950 text-slate-100 print:bg-white print:text-black print:p-6 print:overflow-visible">
          {/* Printable Company Letterhead */}
          <div className="flex items-center justify-between border-b-2 border-slate-700 pb-5 print:border-black">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-700 flex items-center justify-center print:border-black print:bg-white">
                <Truck className="w-8 h-8 text-emerald-400 print:text-black" />
              </div>
              <div>
                <h1 className="font-black text-2xl text-white print:text-black">
                  شركة فاست بيك أب لخدمات الشحن السريع (FastPickup Express)
                </h1>
                <p className="text-xs text-slate-400 print:text-gray-700 mt-0.5">
                  منظومة إدارة وسحب الشحنات • المقر الرئيسي: القاهرة الكبرى • خدمة العملاء: 01012345678
                </p>
                <p className="text-xs text-cyan-400 print:text-black font-semibold mt-1">
                  بيان استلام وتوريد شحنات بيك أب (Official Pickup Manifest)
                </p>
              </div>
            </div>

            <div className="text-left font-mono text-xs space-y-1">
              <div className="px-3 py-1 bg-slate-900 print:bg-gray-100 rounded-lg border border-slate-800 print:border-black text-center">
                <span className="font-bold text-sm block text-emerald-400 print:text-black">{manifestNumber}</span>
                <span className="text-[10px] text-slate-400 print:text-gray-600">رقم المنافيست المعتمد</span>
              </div>
              <p className="text-slate-400 print:text-gray-700 text-[11px]">
                تاريخ الإصدار: <span className="text-white print:text-black font-bold">{currentDate}</span>
              </p>
              <p className="text-slate-400 print:text-gray-700 text-[11px]">
                وقت الطباعة: <span className="text-white print:text-black font-bold">{currentTime}</span>
              </p>
            </div>
          </div>

          {/* Courier Info Box (if filtered) */}
          {selectedCourier && (
            <div className="p-4 bg-slate-900 print:bg-gray-100 rounded-xl border border-slate-800 print:border-gray-400 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-slate-400 print:text-gray-600 block">اسم الكابتن:</span>
                <span className="font-bold text-white print:text-black text-sm">{selectedCourier.name}</span>
              </div>
              <div>
                <span className="text-slate-400 print:text-gray-600 block">كود المندوب:</span>
                <span className="font-mono font-bold text-cyan-400 print:text-black text-sm">{selectedCourier.code}</span>
              </div>
              <div>
                <span className="text-slate-400 print:text-gray-600 block">رقم لوحة المركبة:</span>
                <span className="font-bold text-white print:text-black">{selectedCourier.vehiclePlate}</span>
              </div>
              <div>
                <span className="text-slate-400 print:text-gray-600 block">منطقة التغطية:</span>
                <span className="font-bold text-emerald-400 print:text-black">{selectedCourier.zone}</span>
              </div>
            </div>
          )}

          {/* Summary Strip */}
          <div className="grid grid-cols-4 gap-3 text-center bg-slate-900 print:bg-gray-100 p-4 rounded-xl border border-slate-800 print:border-gray-400 text-xs">
            <div>
              <span className="text-slate-400 print:text-gray-600 block">عدد المتاجر / المهام:</span>
              <span className="font-mono text-xl font-bold text-white print:text-black">{displayedPickups.length} مهام</span>
            </div>
            <div>
              <span className="text-slate-400 print:text-gray-600 block">إجمالي الطرود المتوقعة:</span>
              <span className="font-mono text-xl font-bold text-cyan-400 print:text-black">{totalExpected} طرد</span>
            </div>
            <div>
              <span className="text-slate-400 print:text-gray-600 block">الشحنات المستلمة فعلياً:</span>
              <span className="font-mono text-xl font-bold text-emerald-400 print:text-black">{totalActual} طرد</span>
            </div>
            <div>
              <span className="text-slate-400 print:text-gray-600 block">نسبة الإنجاز:</span>
              <span className="font-mono text-xl font-bold text-amber-400 print:text-black">
                {totalExpected > 0 ? Math.round((totalActual / totalExpected) * 100) : 0}%
              </span>
            </div>
          </div>

          {/* Pickups Table */}
          <div className="border border-slate-800 print:border-black rounded-xl overflow-hidden">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-900 print:bg-gray-200 text-slate-300 print:text-black border-b border-slate-800 print:border-black font-bold">
                <tr>
                  <th className="p-3 w-16">#</th>
                  <th className="p-3">كود البيك أب</th>
                  <th className="p-3">اسم المتجر والمسؤول</th>
                  <th className="p-3">العنوان بالتفصيل والمنطقة</th>
                  <th className="p-3">هاتف التاجر</th>
                  <th className="p-3 text-center">المتوقع</th>
                  <th className="p-3 text-center">المستلم</th>
                  <th className="p-3">حالة العملية</th>
                  <th className="p-3 w-32 text-center">توقيع واستلام التاجر</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 print:divide-gray-400">
                {displayedPickups.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-6 text-center text-slate-500 print:text-black">
                      لا توجد عمليات مسجلة لهذا المنافيست
                    </td>
                  </tr>
                ) : (
                  displayedPickups.map((task, idx) => (
                    <tr key={task.id} className="hover:bg-slate-900/50">
                      <td className="p-3 font-mono text-slate-400 print:text-black">{idx + 1}</td>
                      <td className="p-3 font-mono font-bold text-cyan-400 print:text-black">{task.code}</td>
                      <td className="p-3">
                        <span className="font-bold text-white print:text-black block">{task.merchant.storeName}</span>
                        <span className="text-[11px] text-slate-400 print:text-gray-600">{task.merchant.name}</span>
                      </td>
                      <td className="p-3 text-[11px]">
                        <span>{task.merchant.address}</span>
                        <span className="block text-slate-400 print:text-gray-600">({task.merchant.zone})</span>
                      </td>
                      <td className="p-3 font-mono text-[11px] print:text-black">{task.merchant.phone}</td>
                      <td className="p-3 text-center font-mono font-bold">{task.expectedParcelsCount}</td>
                      <td className="p-3 text-center font-mono font-bold text-emerald-400 print:text-black">
                        {task.actualParcelsCount || '-'}
                      </td>
                      <td className="p-3">
                        <span className="text-[11px] font-semibold">
                          {task.status === 'picked_up'
                            ? '✅ تم الاستلام'
                            : task.status === 'delivered_to_hub'
                            ? '🏬 بالمخزن'
                            : task.status === 'on_way'
                            ? '🚗 في الطريق'
                            : task.status === 'arrived'
                            ? '📍 وصل للتاجر'
                            : task.status === 'cancelled'
                            ? '⚠️ تعذر'
                            : 'في الانتظار'}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        {task.merchantSignature ? (
                          <span className="text-[10px] text-emerald-400 font-bold print:text-black">
                            ✓ تم التوقيع الإلكتروني
                          </span>
                        ) : (
                          <div className="w-24 h-7 border-b border-dashed border-slate-600 print:border-black mx-auto"></div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Official Signatures Footer */}
          <div className="grid grid-cols-3 gap-6 pt-6 border-t-2 border-slate-700 print:border-black text-xs">
            <div className="space-y-3">
              <span className="font-bold text-white print:text-black block">مسؤول التنسيق والتشغيل:</span>
              <div className="h-12 border-b border-dashed border-slate-600 print:border-black"></div>
              <span className="text-slate-400 print:text-gray-600 text-[11px] block">الاسم: ....................................... التوقيع: ..................</span>
            </div>

            <div className="space-y-3 text-center">
              <span className="font-bold text-white print:text-black block">مندوب السحب (الكابتن):</span>
              <div className="h-12 border-b border-dashed border-slate-600 print:border-black"></div>
              <span className="text-slate-400 print:text-gray-600 text-[11px] block">
                {selectedCourier ? selectedCourier.name : 'توقيع المندوب المستلم'}
              </span>
            </div>

            <div className="space-y-3 text-left">
              <span className="font-bold text-white print:text-black block">مسؤول استلام مخزن الهاب الرئيسي:</span>
              <div className="h-12 border-b border-dashed border-slate-600 print:border-black"></div>
              <span className="text-slate-400 print:text-gray-600 text-[11px] block">الاسم والتوقيع وتأكيد عدد الطرود الفعلي</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
