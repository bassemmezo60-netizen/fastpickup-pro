import React, { useMemo, useState } from 'react';
import { usePickup } from '../../context/PickupContext';
import { PriorityLevel } from '../../types';
import { COVERAGE_ZONES } from '../../data/mockData';
import {
  X,
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Send,
  Trash2,
  Info
} from 'lucide-react';

interface BulkUploadModalProps {
  onClose: () => void;
}

interface ParsedCsvRow {
  rowIndex: number;
  storeName: string;
  contactName: string;
  phone: string;
  zone: string;
  address: string;
  expectedParcelsCount: number;
  csvCourierHint: string;
  notes: string;
  resolvedCourierId: string | null;
  isValid: boolean;
  errorReason?: string;
}

const SAMPLE_CSV = `اسم المتجر,اسم المسؤول,الهاتف,المنطقة,العنوان,عدد الطرود,كود المندوب,ملاحظات
براند رويال ستايل,أ/ كريم حسن,01011223344,مدينة نصر ومصر الجديدة,14 شارع مصطفى النحاس الدور الثاني,12,C-101,استلام قبل الساعة 3 عصراً
سمارت تك ستور,م/ طارق نبيل,01122334455,الدقي والمهندسين والزمالك,22 شارع جامعة الدول العربية,7,C-103,أجهزة حساسة يرجى الحرص
بيوتي هاوس,أ/ نورهان علي,01233445566,المعادي والمقطم,شارع 9 المعادي أمام محطة مترو المعادي,18,C-102,طرود جاهزة ومغلفة
كايرو شوز,أ/ محمود فتحي,01544556677,القاهرة الجديدة والتجمع,شارع التسعين الجنوبي مول داون تاون,9,,الاتصال عند البوابة الرئيسية`;

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

export const BulkUploadModal: React.FC<BulkUploadModalProps> = ({ onClose }) => {
  const { couriers, bulkAssignPickups } = usePickup();

  const [csvText, setCsvText] = useState<string>('');
  const [assignmentMode, setAssignmentMode] = useState<'auto_zone' | 'specific' | 'pending'>('auto_zone');
  const [fallbackCourierId, setFallbackCourierId] = useState<string>(couriers[0]?.id || '');
  const [defaultPriority, setDefaultPriority] = useState<PriorityLevel>('normal');
  const [scheduledTime, setScheduledTime] = useState<string>('اليوم خلال ساعتين');
  const [submitResult, setSubmitResult] = useState<{ createdCount: number; newMerchantsCount: number } | null>(null);

  const matchZone = (rawZone: string): string => {
    const clean = rawZone.trim();
    if (!clean) return COVERAGE_ZONES[0];
    const exact = COVERAGE_ZONES.find((z) => z === clean);
    if (exact) return exact;
    const partial = COVERAGE_ZONES.find(
      (z) => z.includes(clean) || clean.split(/\s+/).some((word) => word.length >= 3 && z.includes(word))
    );
    return partial || clean;
  };

  const findCourierByHint = (hint: string, zone: string): string | null => {
    const cleanHint = hint.trim().toLowerCase();
    if (cleanHint) {
      const matched = couriers.find(
        (c) =>
          c.code.toLowerCase() === cleanHint ||
          c.username?.toLowerCase() === cleanHint ||
          c.name.toLowerCase().includes(cleanHint) ||
          c.phone === cleanHint
      );
      if (matched) return matched.id;
    }

    if (assignmentMode === 'specific') {
      return fallbackCourierId || null;
    }
    if (assignmentMode === 'auto_zone') {
      const byZone = couriers.find(
        (c) => c.status !== 'offline' && (c.zone === zone || c.zone.includes(zone) || zone.includes(c.zone))
      );
      return byZone?.id || fallbackCourierId || null;
    }
    return null;
  };

  const parsedRows: ParsedCsvRow[] = useMemo(() => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length === 0) return [];

    // Detect delimiter from first line
    const first = lines[0];
    const delimiter = first.includes('\t') ? '\t' : first.includes(';') ? ';' : ',';

    // Detect optional header row
    const firstCells = splitCsvLine(first, delimiter).map((c) => c.toLowerCase());
    const looksLikeHeader =
      firstCells.some((c) =>
        ['المتجر', 'اسم المتجر', 'التاجر', 'العنوان', 'store', 'storename', 'address', 'merchant', 'phone'].some((h) =>
          c.includes(h)
        )
      );

    const dataLines = looksLikeHeader ? lines.slice(1) : lines;

    return dataLines.map((line, idx) => {
      const cols = splitCsvLine(line, delimiter);

      // Support both 8-column full format and compact 4-5 column format
      // Full: storeName, contactName, phone, zone, address, parcels, courier, notes
      // Compact: storeName, phone, address, parcels (or storeName, address, parcels)
      let storeName = '';
      let contactName = '';
      let phone = '';
      let zone = COVERAGE_ZONES[0];
      let address = '';
      let parcels = 5;
      let csvCourierHint = '';
      let notes = '';

      if (cols.length >= 5) {
        storeName = cols[0] || '';
        contactName = cols[1] || '';
        phone = cols[2] || '';
        zone = matchZone(cols[3] || '');
        address = cols[4] || '';
        parcels = parseInt(cols[5] || '5', 10) || 5;
        csvCourierHint = cols[6] || '';
        notes = cols[7] || '';
      } else if (cols.length === 4) {
        storeName = cols[0] || '';
        phone = cols[1] || '';
        address = cols[2] || '';
        parcels = parseInt(cols[3] || '5', 10) || 5;
      } else {
        storeName = cols[0] || '';
        address = cols[1] || '';
        parcels = parseInt(cols[2] || '5', 10) || 5;
      }

      const resolvedCourierId = findCourierByHint(csvCourierHint, zone);
      const isValid = Boolean(storeName.trim() && address.trim());

      return {
        rowIndex: idx + 1,
        storeName: storeName.trim(),
        contactName: contactName.trim() || storeName.trim(),
        phone: phone.trim() || '01000000000',
        zone,
        address: address.trim(),
        expectedParcelsCount: Math.max(1, parcels),
        csvCourierHint,
        notes: notes.trim(),
        resolvedCourierId,
        isValid,
        errorReason: !storeName.trim()
          ? 'اسم المتجر مفقود'
          : !address.trim()
          ? 'العنوان التفصيلي مفقود'
          : undefined
      };
    });
  }, [csvText, assignmentMode, fallbackCourierId, couriers]);

  const validRows = parsedRows.filter((r) => r.isValid);
  const invalidRows = parsedRows.filter((r) => !r.isValid);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ''));
      setSubmitResult(null);
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleConfirmMassAssign = () => {
    if (validRows.length === 0) return;

    const result = bulkAssignPickups(
      validRows.map((row) => ({
        storeName: row.storeName,
        contactName: row.contactName,
        phone: row.phone,
        zone: row.zone,
        address: row.address,
        expectedParcelsCount: row.expectedParcelsCount,
        courierId: row.resolvedCourierId,
        priority: defaultPriority,
        scheduledTime,
        notes: row.notes || 'إسناد مجمع عبر قائمة CSV'
      }))
    );

    setSubmitResult(result);
    setTimeout(() => {
      onClose();
    }, 1100);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/40">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">
                رفع وإسناد مهام البيك أب المجمعة (CSV Bulk Upload)
              </h3>
              <p className="text-xs text-slate-400">
                الصق قائمة عناوين التجار بصيغة CSV أو ارفع ملف إكسيل CSV لإسناد عشرات المهام دفعة واحدة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-6 space-y-5 flex-1">
          {/* Format Hint & Quick Tools */}
          <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2 text-xs text-slate-300">
              <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-white">ترتيب الأعمدة المدعوم (مفصولة بفاصلة أو Tab):</p>
                <p className="font-mono text-[11px] text-cyan-300 mt-0.5">
                  اسم المتجر, اسم المسؤول, الهاتف, المنطقة, العنوان, عدد الطرود, كود المندوب (اختياري), ملاحظات
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCsvText(SAMPLE_CSV);
                  setSubmitResult(null);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-950/70 hover:bg-cyan-900 text-cyan-300 border border-cyan-800/60 text-xs font-bold transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>تعبئة مثال CSV تجريبي</span>
              </button>

              <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold cursor-pointer transition">
                <Upload className="w-3.5 h-3.5 text-emerald-400" />
                <span>رفع ملف CSV</span>
                <input type="file" accept=".csv,.txt" onChange={handleFileUpload} className="hidden" />
              </label>

              {csvText && (
                <button
                  type="button"
                  onClick={() => {
                    setCsvText('');
                    setSubmitResult(null);
                  }}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-400 hover:text-rose-400 border border-slate-700 transition"
                  title="مسح النص"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* CSV Paste Textarea */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 block">
              الصق بيانات التجار والعناوين هنا (سطر لكل عملية بيك أب):
            </label>
            <textarea
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setSubmitResult(null);
              }}
              rows={6}
              dir="rtl"
              placeholder={`مثال:\nبراند رويال,أ/ كريم,01011223344,مدينة نصر ومصر الجديدة,14 شارع مصطفى النحاس,12,C-101,استلام قبل 3 عصراً`}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 font-mono leading-relaxed outline-none focus:border-emerald-500"
            />
          </div>

          {/* Mass Assignment Options */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-950/70 p-4 rounded-xl border border-slate-800">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300 block">طريقة توزيع المناديب:</label>
              <select
                value={assignmentMode}
                onChange={(e) => setAssignmentMode(e.target.value as 'auto_zone' | 'specific' | 'pending')}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500"
              >
                <option value="auto_zone">توجيه تلقائي حسب المنطقة</option>
                <option value="specific">إسناد الكل لمندوب محدد</option>
                <option value="pending">إبقاء غير المحدد في الانتظار</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300 block">المندوب الافتراضي:</label>
              <select
                value={fallbackCourierId}
                onChange={(e) => setFallbackCourierId(e.target.value)}
                disabled={assignmentMode === 'pending'}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500 disabled:opacity-50"
              >
                {couriers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300 block">الأولوية الافتراضية:</label>
              <select
                value={defaultPriority}
                onChange={(e) => setDefaultPriority(e.target.value as PriorityLevel)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500"
              >
                <option value="normal">عادي (Normal)</option>
                <option value="high">مرتفع (High)</option>
                <option value="urgent">عاجل وفوري (Urgent)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300 block">الوقت المجدول:</label>
              <input
                type="text"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Parsed Preview Table */}
          {parsedRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white">
                  معاينة البيانات المستخرجة ({parsedRows.length} سطر)
                </span>
                <div className="flex items-center gap-3 font-mono">
                  <span className="text-emerald-400">صالح للإسناد: {validRows.length}</span>
                  {invalidRows.length > 0 && (
                    <span className="text-rose-400">بيانات ناقصة: {invalidRows.length}</span>
                  )}
                </div>
              </div>

              <div className="border border-slate-800 rounded-xl overflow-x-auto max-h-56">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 sticky top-0">
                    <tr>
                      <th className="p-2.5">#</th>
                      <th className="p-2.5">المتجر والمسؤول</th>
                      <th className="p-2.5">الهاتف</th>
                      <th className="p-2.5">المنطقة والعنوان</th>
                      <th className="p-2.5 text-center">الطرود</th>
                      <th className="p-2.5">المندوب المسند</th>
                      <th className="p-2.5">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 bg-slate-900/50">
                    {parsedRows.map((row) => {
                      const assignedCourier = couriers.find((c) => c.id === row.resolvedCourierId);
                      return (
                        <tr key={row.rowIndex} className={row.isValid ? 'hover:bg-slate-800/40' : 'bg-rose-950/20'}>
                          <td className="p-2.5 font-mono text-slate-400">{row.rowIndex}</td>
                          <td className="p-2.5">
                            <span className="font-bold text-white block">{row.storeName || '—'}</span>
                            <span className="text-[11px] text-slate-400">{row.contactName}</span>
                          </td>
                          <td className="p-2.5 font-mono text-slate-300">{row.phone}</td>
                          <td className="p-2.5">
                            <span className="text-slate-200 block">{row.address || '—'}</span>
                            <span className="text-[11px] text-cyan-400">{row.zone}</span>
                          </td>
                          <td className="p-2.5 text-center font-mono font-bold text-white">
                            {row.expectedParcelsCount}
                          </td>
                          <td className="p-2.5">
                            {assignedCourier ? (
                              <span className="text-emerald-400 font-semibold">
                                {assignedCourier.name} ({assignedCourier.code})
                              </span>
                            ) : (
                              <span className="text-amber-400">في الانتظار (غير مسند)</span>
                            )}
                          </td>
                          <td className="p-2.5">
                            {row.isValid ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>جاهز</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-rose-400 font-semibold">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>{row.errorReason}</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {submitResult && (
            <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-700/60 text-emerald-300 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                تم بنجاح رفع وإسناد {submitResult.createdCount} مهمة بيك أب (وتسجيل {submitResult.newMerchantsCount} تاجر جديد)!
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-400">
            سيتم إنشاء التجار الجدد تلقائياً في الدليل مع إحداثيات مناطقهم وإرسال المهام لهواتف المناديب.
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-medium border border-slate-700 transition"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={validRows.length === 0 || Boolean(submitResult)}
              onClick={handleConfirmMassAssign}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-md transition flex items-center gap-2"
            >
              <Send className="w-4 h-4" />
              <span>تأكيد رفع وإسناد ({validRows.length}) مهمة</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
