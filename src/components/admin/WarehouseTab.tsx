import React, { useMemo, useState } from 'react';
import { usePickup } from '../../context/PickupContext';
import { Shipment } from '../../types';
import { SHIPMENT_STATUS_LABELS, exportShipmentsToExcel, exportTableToPDF } from '../../utils/exportUtils';
import { PrintWaybillModal } from '../shared/PrintWaybillModal';
import { Building2, Search, PackageCheck, Truck, FileSpreadsheet, FileDown, Printer } from 'lucide-react';

export const WarehouseTab: React.FC = () => {
  const { shipments, pickups, couriers, updateShipment, deliverTaskToHub } = usePickup();
  const [searchQuery, setSearchQuery] = useState('');
  const [printShipments, setPrintShipments] = useState<Shipment[] | null>(null);

  const hubShipments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return shipments
      .filter((s) => s.status === 'in_warehouse' || s.status === 'picked_up' || s.status === 'out_for_delivery')
      .filter(
        (s) =>
          !q ||
          s.trackingNumber.toLowerCase().includes(q) ||
          s.recipientName.toLowerCase().includes(q) ||
          (s.warehouseBin || '').toLowerCase().includes(q) ||
          s.zone.toLowerCase().includes(q)
      );
  }, [shipments, searchQuery]);

  const readyToInboundPickups = useMemo(
    () => pickups.filter((p) => p.status === 'picked_up'),
    [pickups]
  );

  const inWarehouseCount = shipments.filter((s) => s.status === 'in_warehouse').length;
  const outForDeliveryCount = shipments.filter((s) => s.status === 'out_for_delivery').length;

  const handleExportPdf = async () => {
    await exportTableToPDF(
      'جرد مخزن الهاب الرئيسي (Warehouse Inventory)',
      `الشحنات داخل المخزن وخارج التوزيع: ${hubShipments.length}`,
      ['#', 'رقم التراك', 'الشركة', 'رف التخزين', 'المستلم', 'المنطقة', 'المندوب', 'الحالة'],
      hubShipments.map((s, idx) => [
        idx + 1,
        s.trackingNumber,
        s.companyName || 'مباشر',
        s.warehouseBin || 'غير محدد',
        s.recipientName,
        s.zone,
        s.courierName || 'غير مسند',
        SHIPMENT_STATUS_LABELS[s.status] || s.status
      ]),
      'warehouse-inventory'
    );
  };

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-teal-400 flex items-center justify-between">
            <span>شحنات داخل المخزن الآن</span>
            <Building2 className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black font-mono text-white mt-2">{inWarehouseCount}</div>
          <div className="text-[11px] text-slate-400 mt-1">مفروزة على أرفف التخزين</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-cyan-400 flex items-center justify-between">
            <span>خرجت مع المناديب للتسليم</span>
            <Truck className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black font-mono text-cyan-300 mt-2">{outForDeliveryCount}</div>
          <div className="text-[11px] text-slate-400 mt-1">قيد التوصيل للعملاء</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-amber-400 flex items-center justify-between">
            <span>بيك أب جاهز للتوريد للهاب</span>
            <PackageCheck className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black font-mono text-amber-300 mt-2">{readyToInboundPickups.length}</div>
          <div className="text-[11px] text-slate-400 mt-1">تم سحبها من التجار وبانتظار الجرد</div>
        </div>
      </div>

      {/* Pending Inbound Pickups */}
      {readyToInboundPickups.length > 0 && (
        <div className="bg-slate-900 border border-teal-800/50 rounded-2xl p-4 space-y-3">
          <h4 className="font-bold text-xs text-teal-300">
            مهام بيك أب وصلت من التجار وبانتظار استلام أمين المخزن ({readyToInboundPickups.length})
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {readyToInboundPickups.map((task) => (
              <div
                key={task.id}
                className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-cyan-300">{task.code}</span>
                  <div className="font-bold text-white">{task.merchant.storeName}</div>
                  <div className="text-[11px] text-slate-400">
                    {task.actualParcelsCount} طرد • {task.courier?.name}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => deliverTaskToHub(task.id)}
                  className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold text-[11px] transition shrink-0"
                >
                  تأكيد توريد للهاب
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Hub Shipments Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث برقم التراك، رقم الرف (Bin)، المنطقة، أو العميل..."
              className="w-full bg-slate-950 border border-slate-700 rounded-xl pr-9 pl-3 py-2 text-xs text-white outline-none focus:border-teal-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportShipmentsToExcel(hubShipments, 'warehouse-inventory')}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 text-xs font-bold transition"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>تصدير Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-rose-300 border border-slate-700 text-xs font-bold transition"
            >
              <FileDown className="w-4 h-4" />
              <span>تصدير PDF</span>
            </button>
          </div>
        </div>

        <div className="border border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-950 text-slate-400 font-bold border-b border-slate-800">
              <tr>
                <th className="p-3">التراك</th>
                <th className="p-3">الشركة</th>
                <th className="p-3">المستلم والمنطقة</th>
                <th className="p-3">رف التخزين (Bin)</th>
                <th className="p-3">مندوب التوصيل</th>
                <th className="p-3">الحالة بالمخزن</th>
                <th className="p-3 text-center">بوليصة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {hubShipments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    لا توجد شحنات في المخزن حالياً
                  </td>
                </tr>
              ) : (
                hubShipments.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-800/40 transition">
                    <td className="p-3 font-mono font-bold text-cyan-300">{s.trackingNumber}</td>
                    <td className="p-3 text-amber-300 text-[11px] font-semibold">{s.companyName || 'مباشر'}</td>
                    <td className="p-3">
                      <span className="font-bold text-white block">{s.recipientName}</span>
                      <span className="text-[11px] text-slate-400">{s.zone}</span>
                    </td>
                    <td className="p-3">
                      <input
                        type="text"
                        value={s.warehouseBin || ''}
                        onChange={(e) => updateShipment(s.id, { warehouseBin: e.target.value })}
                        placeholder="مثال: A-12"
                        className="w-24 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-emerald-300 outline-none focus:border-teal-500"
                      />
                    </td>
                    <td className="p-3">
                      <select
                        value={s.courierId || ''}
                        onChange={(e) => updateShipment(s.id, { courierId: e.target.value || null })}
                        className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-100 outline-none"
                      >
                        <option value="">بدون مندوب</option>
                        {couriers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-1.5">
                        {s.status !== 'in_warehouse' ? (
                          <button
                            type="button"
                            onClick={() => updateShipment(s.id, { status: 'in_warehouse' })}
                            className="px-2.5 py-1 rounded-lg bg-teal-950/80 hover:bg-teal-900 text-teal-300 border border-teal-700/60 text-[11px] font-bold"
                          >
                            إدخال للمخزن
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => updateShipment(s.id, { status: 'out_for_delivery' })}
                            className="px-2.5 py-1 rounded-lg bg-cyan-950/80 hover:bg-cyan-900 text-cyan-300 border border-cyan-700/60 text-[11px] font-bold"
                          >
                            إخراج للتوصيل
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="p-3 text-center">
                      <button
                        type="button"
                        onClick={() => setPrintShipments([s])}
                        className="p-1.5 rounded-lg bg-indigo-950/70 hover:bg-indigo-900 text-indigo-300 border border-indigo-700/60 transition"
                        title="طباعة بوليصة"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {printShipments && (
        <PrintWaybillModal shipments={printShipments} onClose={() => setPrintShipments(null)} />
      )}
    </div>
  );
};
