import React, { useMemo, useRef, useState } from 'react';
import { usePickup } from '../../context/PickupContext';
import { COVERAGE_ZONES } from '../../data/mockData';
import { Shipment, ShipmentStatus } from '../../types';
import {
  SHIPMENT_STATUS_LABELS,
  exportShipmentsToExcel,
  exportTableToPDF,
  parseShipmentsSpreadsheet
} from '../../utils/exportUtils';
import { PrintWaybillModal } from '../shared/PrintWaybillModal';
import {
  Package,
  Plus,
  Search,
  Printer,
  FileSpreadsheet,
  FileDown,
  Upload,
  Trash2,
  CheckSquare,
  Square,
  X
} from 'lucide-react';

export const ShipmentsTab: React.FC = () => {
  const {
    shipments,
    companies,
    couriers,
    addShipment,
    bulkAddShipments,
    updateShipment,
    deleteShipment
  } = usePickup();

  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [printShipments, setPrintShipments] = useState<Shipment[] | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [importCompanyId, setImportCompanyId] = useState<string>(companies[0]?.id || '');
  const [importMsg, setImportMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Add Shipment Form
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(companies[0]?.id || '');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [recipientAddress, setRecipientAddress] = useState('');
  const [zone, setZone] = useState(COVERAGE_ZONES[0]);
  const [city, setCity] = useState('القاهرة');
  const [codAmount, setCodAmount] = useState('500');
  const [shippingFee, setShippingFee] = useState('60');
  const [weightKg, setWeightKg] = useState('1');
  const [piecesCount, setPiecesCount] = useState('1');
  const [productDescription, setProductDescription] = useState('');
  const [courierId, setCourierId] = useState('');
  const [warehouseBin, setWarehouseBin] = useState('');
  const [notes, setNotes] = useState('');

  const selectedCompany = companies.find((c) => c.id === selectedCompanyId);
  const previewTracking = selectedCompany
    ? `${selectedCompany.trackingPrefix}${selectedCompany.nextSequence}`
    : `FP-${10000 + shipments.length + 1}`;

  const filteredShipments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return shipments.filter((s) => {
      const matchCompany = companyFilter === 'all' || s.companyId === companyFilter;
      const matchStatus = statusFilter === 'all' || s.status === statusFilter;
      const matchSearch =
        !q ||
        s.trackingNumber.toLowerCase().includes(q) ||
        s.recipientName.toLowerCase().includes(q) ||
        s.recipientPhone.includes(q) ||
        (s.companyName || '').toLowerCase().includes(q) ||
        s.recipientAddress.toLowerCase().includes(q);
      return matchCompany && matchStatus && matchSearch;
    });
  }, [shipments, searchQuery, companyFilter, statusFilter]);

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleToggleAll = () => {
    if (selectedIds.length === filteredShipments.length && filteredShipments.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredShipments.map((s) => s.id));
    }
  };

  const handleAddShipment = (e: React.FormEvent) => {
    e.preventDefault();
    addShipment({
      companyId: selectedCompanyId || null,
      recipientName,
      recipientPhone,
      recipientAddress,
      zone,
      city,
      codAmount: Number(codAmount) || 0,
      shippingFee: Number(shippingFee) || 60,
      weightKg: Number(weightKg) || 1,
      piecesCount: Number(piecesCount) || 1,
      productDescription: productDescription || 'شحنة تجارية',
      courierId: courierId || null,
      warehouseBin,
      notes
    });

    setRecipientName('');
    setRecipientPhone('');
    setRecipientAddress('');
    setProductDescription('');
    setWarehouseBin('');
    setNotes('');
    setShowAddModal(false);
  };

  const handleImportSpreadsheet = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseShipmentsSpreadsheet(file);
      if (rows.length === 0) {
        setImportMsg('لم يتم العثور على شحنات صالحة داخل الملف.');
      } else {
        const targetCompId = importCompanyId || null;
        const created = bulkAddShipments(
          rows.map((r) => ({
            ...r,
            companyId: targetCompId
          }))
        );
        setImportMsg(`تم استيراد ${created.length} شحنة بنجاح وحفظها في قاعدة البيانات.`);
      }
    } catch {
      setImportMsg('تعذر قراءة الملف. يرجى استخدام ملف Excel (.xlsx) أو CSV.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExportPdf = async () => {
    await exportTableToPDF(
      'تقرير الشحنات وبوالص التوصيل',
      `عدد الشحنات: ${filteredShipments.length}`,
      ['#', 'رقم التراك', 'الشركة', 'المستلم', 'الهاتف', 'المنطقة', 'التحصيل', 'المندوب', 'الحالة'],
      filteredShipments.map((s, idx) => [
        idx + 1,
        s.trackingNumber,
        s.companyName || 'مباشر',
        s.recipientName,
        s.recipientPhone,
        s.zone,
        `${s.codAmount} ج.م`,
        s.courierName || 'غير مسند',
        SHIPMENT_STATUS_LABELS[s.status] || s.status
      ]),
      'shipments-report'
    );
  };

  const handleBulkPrint = () => {
    const list =
      selectedIds.length > 0
        ? filteredShipments.filter((s) => selectedIds.includes(s.id))
        : filteredShipments;
    if (list.length > 0) setPrintShipments(list);
  };

  return (
    <div className="bg-slate-900 rounded-2xl border border-slate-800 p-4 sm:p-5 space-y-4 shadow-xl">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm text-white flex items-center gap-2">
            <Package className="w-4 h-4 text-emerald-400" />
            <span>إدارة الشحنات وطباعة البوالص ({shipments.length})</span>
          </h3>
          <p className="text-[11px] text-slate-400">
            ربط مباشر ببادئة التراك الخاصة بكل شركة • استيراد وتصدير Excel و PDF • طباعة حرارية و A4
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleImportSpreadsheet}
            className="hidden"
          />

          <div className="flex items-center gap-1 bg-slate-950 border border-slate-700 rounded-xl px-2 py-1">
            <select
              value={importCompanyId}
              onChange={(e) => setImportCompanyId(e.target.value)}
              className="bg-transparent text-[11px] text-amber-300 outline-none cursor-pointer"
              title="الشركة المستورد لها الملف"
            >
              <option value="" className="bg-slate-900">
                شحنات عامة (FP-)
              </option>
              {companies.map((c) => (
                <option key={c.id} value={c.id} className="bg-slate-900">
                  {c.name} ({c.trackingPrefix})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-950 hover:bg-cyan-900 text-cyan-300 text-[11px] font-bold transition"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>استيراد Excel</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => exportShipmentsToExcel(filteredShipments)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 text-xs font-bold transition"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-rose-300 border border-slate-700 text-xs font-bold transition"
          >
            <FileDown className="w-4 h-4" />
            <span>PDF</span>
          </button>

          <button
            type="button"
            onClick={handleBulkPrint}
            disabled={filteredShipments.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow transition disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            <span>
              {selectedIds.length > 0 ? `طباعة بوالص (${selectedIds.length})` : 'طباعة بوليصة شحن'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-700/30 transition"
          >
            <Plus className="w-4 h-4" />
            <span>+ إضافة شحنة</span>
          </button>
        </div>
      </div>

      {importMsg && (
        <div className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-700/50 text-emerald-200 text-xs flex items-center justify-between">
          <span>{importMsg}</span>
          <button type="button" onClick={() => setImportMsg('')} className="text-emerald-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث برقم التراك، الشركة، اسم المستلم، الهاتف، أو العنوان..."
            className="w-full bg-slate-950 border border-slate-700 rounded-xl pr-9 pl-3 py-2 text-xs text-white outline-none focus:border-cyan-500"
          />
        </div>

        <select
          value={companyFilter}
          onChange={(e) => setCompanyFilter(e.target.value)}
          className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 outline-none focus:border-cyan-500"
        >
          <option value="all">جميع الشركات</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.trackingPrefix})
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 outline-none focus:border-cyan-500"
        >
          <option value="all">جميع الحالات</option>
          <option value="pending_pickup">بانتظار البيك أب</option>
          <option value="picked_up">تم السحب من التاجر</option>
          <option value="in_warehouse">في المخزن (الهاب)</option>
          <option value="out_for_delivery">خرج للتسليم</option>
          <option value="delivered">تم التسليم</option>
          <option value="returned">مرتجع</option>
        </select>
      </div>

      {/* Table */}
      <div className="border border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-right text-xs">
          <thead className="bg-slate-950 text-slate-400 font-bold border-b border-slate-800">
            <tr>
              <th className="p-3 w-10 text-center">
                <button type="button" onClick={handleToggleAll} className="text-slate-300 hover:text-white">
                  {selectedIds.length === filteredShipments.length && filteredShipments.length > 0 ? (
                    <CheckSquare className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Square className="w-4 h-4" />
                  )}
                </button>
              </th>
              <th className="p-3">التراك</th>
              <th className="p-3">الشركة</th>
              <th className="p-3">المستلم والهاتف</th>
              <th className="p-3">المنطقة والعنوان</th>
              <th className="p-3">التحصيل (COD)</th>
              <th className="p-3">المندوب</th>
              <th className="p-3">الحالة</th>
              <th className="p-3 text-center">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {filteredShipments.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-8 text-center text-slate-500">
                  لا توجد شحنات تطابق الفلتر الحالي
                </td>
              </tr>
            ) : (
              filteredShipments.map((s) => (
                <tr key={s.id} className="hover:bg-slate-800/40 transition">
                  <td className="p-3 text-center">
                    <button
                      type="button"
                      onClick={() => handleToggleSelect(s.id)}
                      className="text-slate-400 hover:text-white"
                    >
                      {selectedIds.includes(s.id) ? (
                        <CheckSquare className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </td>
                  <td className="p-3 font-mono font-bold text-cyan-300">{s.trackingNumber}</td>
                  <td className="p-3 text-[11px] font-semibold text-amber-300">
                    {s.companyName || 'مباشر'}
                  </td>
                  <td className="p-3">
                    <span className="font-bold text-white block">{s.recipientName}</span>
                    <span className="font-mono text-[11px] text-slate-400">{s.recipientPhone}</span>
                  </td>
                  <td className="p-3 text-[11px]">
                    <span className="text-slate-200 block">{s.recipientAddress}</span>
                    <span className="text-cyan-400">{s.zone}</span>
                  </td>
                  <td className="p-3 font-mono font-bold text-emerald-400">
                    {Number(s.codAmount).toLocaleString('en-US')} ج.م
                  </td>
                  <td className="p-3">
                    <select
                      value={s.courierId || ''}
                      onChange={(e) => updateShipment(s.id, { courierId: e.target.value || null })}
                      className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-100 outline-none"
                    >
                      <option value="">غير مسند</option>
                      {couriers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="p-3">
                    <select
                      value={s.status}
                      onChange={(e) => updateShipment(s.id, { status: e.target.value as ShipmentStatus })}
                      className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-cyan-300 font-semibold outline-none"
                    >
                      <option value="pending_pickup">بانتظار البيك أب</option>
                      <option value="picked_up">تم السحب من التاجر</option>
                      <option value="in_warehouse">في المخزن (الهاب)</option>
                      <option value="out_for_delivery">خرج للتسليم</option>
                      <option value="delivered">تم التسليم</option>
                      <option value="returned">مرتجع</option>
                    </select>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPrintShipments([s])}
                        className="p-1.5 rounded-lg bg-indigo-950/70 hover:bg-indigo-900 text-indigo-300 border border-indigo-700/60 transition"
                        title="طباعة بوليصة شحن"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`هل أنت متأكد من حذف الشحنة ${s.trackingNumber}؟`)) {
                            deleteShipment(s.id);
                          }
                        }}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-400 hover:text-rose-400 border border-slate-700 transition"
                        title="حذف الشحنة"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add Shipment Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden text-slate-100">
            <div className="px-5 py-4 border-b border-slate-800 bg-slate-950 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-white">تسجيل شحنة جديدة</h3>
                <p className="text-[11px] text-emerald-400 font-mono mt-0.5">
                  رقم التراك المتولد تلقائياً: {previewTracking}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddShipment} className="p-5 space-y-3 text-xs max-h-[80vh] overflow-y-auto">
              <div>
                <label className="block text-slate-300 mb-1">الشركة التابع لها الشحنة</label>
                <select
                  value={selectedCompanyId}
                  onChange={(e) => setSelectedCompanyId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-amber-300 font-bold outline-none focus:border-emerald-500"
                >
                  <option value="">شحنة عامة (تبدأ بـ FP-)</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — بادئة ({c.trackingPrefix})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">اسم المستلم *</label>
                  <input
                    type="text"
                    required
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">هاتف المستلم *</label>
                  <input
                    type="text"
                    required
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">العنوان بالتفصيل *</label>
                <input
                  type="text"
                  required
                  value={recipientAddress}
                  onChange={(e) => setRecipientAddress(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">المنطقة</label>
                  <select
                    value={zone}
                    onChange={(e) => setZone(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-emerald-500"
                  >
                    {COVERAGE_ZONES.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">إسناد لمندوب (اختياري)</label>
                  <select
                    value={courierId}
                    onChange={(e) => setCourierId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-emerald-500"
                  >
                    <option value="">غير مسند حالياً</option>
                    {couriers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="block text-slate-300 mb-1">التحصيل (COD)</label>
                  <input
                    type="number"
                    value={codAmount}
                    onChange={(e) => setCodAmount(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">الشحن</label>
                  <input
                    type="number"
                    value={shippingFee}
                    onChange={(e) => setShippingFee(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">القطع</label>
                  <input
                    type="number"
                    min="1"
                    value={piecesCount}
                    onChange={(e) => setPiecesCount(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">رف المخزن</label>
                  <input
                    type="text"
                    value={warehouseBin}
                    onChange={(e) => setWarehouseBin(e.target.value)}
                    placeholder="A-01"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">وصف المحتوى</label>
                <input
                  type="text"
                  value={productDescription}
                  onChange={(e) => setProductDescription(e.target.value)}
                  placeholder="وصف المنتجات"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1">ملاحظات</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shadow-lg"
                >
                  حفظ الشحنة ({previewTracking})
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {printShipments && (
        <PrintWaybillModal shipments={printShipments} onClose={() => setPrintShipments(null)} />
      )}
    </div>
  );
};
