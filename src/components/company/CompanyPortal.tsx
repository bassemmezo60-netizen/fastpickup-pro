import React, { useMemo, useRef, useState } from 'react';
import { usePickup } from '../../context/PickupContext';
import { COVERAGE_ZONES } from '../../data/mockData';
import { Shipment } from '../../types';
import {
  SHIPMENT_STATUS_LABELS,
  exportShipmentsToExcel,
  exportTableToPDF,
  parseShipmentsSpreadsheet
} from '../../utils/exportUtils';
import { PrintWaybillModal } from '../shared/PrintWaybillModal';
import {
  Building2,
  Package,
  Plus,
  Printer,
  FileSpreadsheet,
  FileDown,
  Upload,
  Search,
  CheckSquare,
  Square,
  Truck,
  CheckCircle2,
  Clock,
  X
} from 'lucide-react';

export const CompanyPortal: React.FC = () => {
  const { currentSession, companies, shipments, addShipment, bulkAddShipments } = usePickup();

  const company = useMemo(
    () => companies.find((c) => c.id === currentSession.companyId) || null,
    [companies, currentSession.companyId]
  );

  // Strict company isolation: company sees ONLY its own shipments
  const companyShipments = useMemo(
    () => shipments.filter((s) => s.companyId === currentSession.companyId),
    [shipments, currentSession.companyId]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [printShipments, setPrintShipments] = useState<Shipment[] | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Add Shipment form state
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
  const [notes, setNotes] = useState('');

  const filteredShipments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return companyShipments.filter((s) => {
      const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
      const matchesSearch =
        !q ||
        s.trackingNumber.toLowerCase().includes(q) ||
        s.recipientName.toLowerCase().includes(q) ||
        s.recipientPhone.includes(q) ||
        s.recipientAddress.toLowerCase().includes(q) ||
        s.zone.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [companyShipments, searchQuery, statusFilter]);

  const nextAutoTracking = company
    ? `${company.trackingPrefix}${company.nextSequence}`
    : `${currentSession.trackingPrefix || 'SHP-'}10001`;

  const totalCod = companyShipments.reduce((acc, s) => acc + (Number(s.codAmount) || 0), 0);
  const deliveredCount = companyShipments.filter((s) => s.status === 'delivered').length;
  const inTransitCount = companyShipments.filter(
    (s) => s.status === 'picked_up' || s.status === 'in_warehouse' || s.status === 'out_for_delivery'
  ).length;
  const pendingCount = companyShipments.filter((s) => s.status === 'pending_pickup').length;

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

  const handleCreateShipment = (e: React.FormEvent) => {
    e.preventDefault();
    addShipment({
      companyId: currentSession.companyId,
      senderName: company?.name || currentSession.displayName,
      senderPhone: company?.phone || '',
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
      notes
    });

    setRecipientName('');
    setRecipientPhone('');
    setRecipientAddress('');
    setProductDescription('');
    setNotes('');
    setShowAddModal(false);
  };

  const handleImportSpreadsheet = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseShipmentsSpreadsheet(file);
      if (parsed.length === 0) {
        setImportFeedback('لم يتم العثور على صفوف صالحة داخل الملف.');
      } else {
        const created = bulkAddShipments(
          parsed.map((row) => ({
            ...row,
            // Force company auto-prefixed tracking number
            trackingNumber: undefined,
            companyId: currentSession.companyId,
            senderName: company?.name || currentSession.displayName,
            senderPhone: company?.phone || ''
          }))
        );
        setImportFeedback(`تم استيراد ${created.length} شحنة بنجاح ببادئة التراك (${company?.trackingPrefix || currentSession.trackingPrefix}).`);
      }
    } catch {
      setImportFeedback('تعذر قراءة الملف. يرجى التأكد من صيغة Excel (.xlsx) أو CSV.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExportPdf = async () => {
    await exportTableToPDF(
      `تقرير شحنات: ${company?.name || currentSession.displayName}`,
      `إجمالي الشحنات: ${filteredShipments.length} | بادئة التراك: ${company?.trackingPrefix || '-'}`,
      ['#', 'رقم التراك', 'المستلم', 'الهاتف', 'العنوان', 'المنطقة', 'التحصيل', 'الحالة'],
      filteredShipments.map((s, idx) => [
        idx + 1,
        s.trackingNumber,
        s.recipientName,
        s.recipientPhone,
        s.recipientAddress,
        s.zone,
        `${s.codAmount} ج.م`,
        SHIPMENT_STATUS_LABELS[s.status] || s.status
      ]),
      `company-shipments-${company?.username || 'report'}`
    );
  };

  const handleBulkPrint = () => {
    const targets =
      selectedIds.length > 0
        ? filteredShipments.filter((s) => selectedIds.includes(s.id))
        : filteredShipments;
    if (targets.length > 0) {
      setPrintShipments(targets);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-lg">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-black text-white">
                {company?.name || currentSession.displayName}
              </h1>
              <span className="px-2.5 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 font-mono text-xs font-bold">
                بادئة التراك: {company?.trackingPrefix || currentSession.trackingPrefix || 'SHP-'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              بوابة الشركة الخاصة • كل شحنة جديدة تبدأ تلقائياً برقم التراك:{' '}
              <span className="font-mono text-emerald-400 font-bold">{nextAutoTracking}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleImportSpreadsheet}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-xs font-bold transition"
          >
            <Upload className="w-4 h-4" />
            <span>استيراد Excel / CSV</span>
          </button>

          <button
            type="button"
            onClick={() =>
              exportShipmentsToExcel(filteredShipments, `shipments-${company?.username || 'company'}`)
            }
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

          <button
            type="button"
            onClick={handleBulkPrint}
            disabled={filteredShipments.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md transition disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            <span>
              {selectedIds.length > 0
                ? `طباعة بوالص المحدد (${selectedIds.length})`
                : 'طباعة جميع البوالص'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-lg shadow-emerald-700/30 transition"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة شحنة جديدة</span>
          </button>
        </div>
      </div>

      {importFeedback && (
        <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-700/50 text-emerald-200 text-xs flex items-center justify-between">
          <span>{importFeedback}</span>
          <button type="button" onClick={() => setImportFeedback('')} className="text-emerald-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>إجمالي شحنات الشركة</span>
            <Package className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-black text-white font-mono mt-2">{companyShipments.length}</div>
          <div className="text-[11px] text-slate-400 mt-1">إجمالي COD: {totalCod.toLocaleString('en-US')} ج.م</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-amber-400">
            <span>بانتظار البيك أب</span>
            <Clock className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-amber-300 font-mono mt-2">{pendingCount}</div>
          <div className="text-[11px] text-slate-400 mt-1">جاهزة للسحب من المندوب</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-cyan-400">
            <span>بالمخزن / قيد التوصيل</span>
            <Truck className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-cyan-300 font-mono mt-2">{inTransitCount}</div>
          <div className="text-[11px] text-slate-400 mt-1">تحت التشغيل والمتابعة</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-emerald-400">
            <span>تم التسليم بنجاح</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-emerald-400 font-mono mt-2">{deliveredCount}</div>
          <div className="text-[11px] text-slate-400 mt-1">مكتملة التحصيل</div>
        </div>
      </div>

      {/* Filters & Shipments Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث برقم التراك، اسم العميل، الهاتف، أو المنطقة..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl pr-9 pl-3 py-2 text-xs text-white outline-none focus:border-amber-500"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 outline-none focus:border-amber-500"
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
        </div>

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
                <th className="p-3">رقم التراك</th>
                <th className="p-3">العميل المستلم</th>
                <th className="p-3">العنوان والمنطقة</th>
                <th className="p-3">التحصيل (COD)</th>
                <th className="p-3">المحتوى</th>
                <th className="p-3">الحالة</th>
                <th className="p-3 text-center">بوليصة الشحن</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filteredShipments.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-500">
                    لا توجد شحنات مسجلة لهذه الشركة حتى الآن. اضغط "إضافة شحنة جديدة" للبدء.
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
                    <td className="p-3 font-mono font-bold text-amber-300">{s.trackingNumber}</td>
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
                    <td className="p-3 text-[11px] text-slate-300">
                      <span>{s.productDescription}</span>
                      <span className="block text-slate-500 font-mono">
                        {s.piecesCount} قطعة • {s.weightKg} كجم
                      </span>
                    </td>
                    <td className="p-3">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-cyan-300 border border-slate-700">
                        {SHIPMENT_STATUS_LABELS[s.status] || s.status}
                      </span>
                    </td>
                    <td className="p-3 text-center">
                      <button
                        type="button"
                        onClick={() => setPrintShipments([s])}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-950/70 hover:bg-indigo-900 text-indigo-300 border border-indigo-700/60 text-[11px] font-bold transition"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>بوليصة</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add New Shipment Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden text-slate-100">
            <div className="px-5 py-4 border-b border-slate-800 bg-slate-950 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-white">إضافة شحنة جديدة للشركة</h3>
                <p className="text-[11px] text-amber-300 font-mono mt-0.5">
                  التراك التلقائي التالي: {nextAutoTracking}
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

            <form onSubmit={handleCreateShipment} className="p-5 space-y-3 text-xs max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">اسم المستلم *</label>
                  <input
                    type="text"
                    required
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="اسم العميل"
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
                    placeholder="01xxxxxxxxx"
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
                  placeholder="الشارع، رقم العقار، الدور، علامة مميزة"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  <label className="block text-slate-300 mb-1">المحافظة</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="block text-slate-300 mb-1">التحصيل (COD)</label>
                  <input
                    type="number"
                    value={codAmount}
                    onChange={(e) => setCodAmount(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">الشحن</label>
                  <input
                    type="number"
                    value={shippingFee}
                    onChange={(e) => setShippingFee(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">القطع</label>
                  <input
                    type="number"
                    min="1"
                    value={piecesCount}
                    onChange={(e) => setPiecesCount(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">الوزن (كجم)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">وصف المحتوى</label>
                <input
                  type="text"
                  value={productDescription}
                  onChange={(e) => setProductDescription(e.target.value)}
                  placeholder="مثال: ملابس / إلكترونيات"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1">ملاحظات</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="تعليمات خاصة للمندوب"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-emerald-500"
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
                  حفظ وتوليد التراك ({nextAutoTracking})
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Waybill Print Modal */}
      {printShipments && (
        <PrintWaybillModal shipments={printShipments} onClose={() => setPrintShipments(null)} />
      )}
    </div>
  );
};
