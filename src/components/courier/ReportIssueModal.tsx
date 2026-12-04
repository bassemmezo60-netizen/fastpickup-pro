import React, { useState } from 'react';
import { PickupTask } from '../../types';
import { AlertTriangle, X, Check } from 'lucide-react';

interface ReportIssueModalProps {
  task: PickupTask;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}

const COMMON_REASONS = [
  'التاجر مغلق أو غير متواجد',
  'الشحنات لم تجهز بعد وطلب التأجيل',
  'التاجر لا يرد على الهاتف',
  'التاجر طلب الإلغاء تماماً',
  'اختلاف في عدد الشحنات أو عنوان غير دقيق',
  'سوء الأحوال الجوية أو عطل بالمركبة'
];

export const ReportIssueModal: React.FC<ReportIssueModalProps> = ({ task, onConfirm, onClose }) => {
  const [selectedReason, setSelectedReason] = useState<string>(COMMON_REASONS[0]);
  const [customNote, setCustomNote] = useState<string>('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalReason = customNote ? `${selectedReason}: ${customNote}` : selectedReason;
    onConfirm(finalReason);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden text-slate-100">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-rose-950/30">
          <div className="flex items-center gap-2 text-rose-400 font-bold">
            <AlertTriangle className="w-5 h-5" />
            <span>تسجيل تعذر الاستلام / مشكلة</span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700 text-xs">
            <span className="text-slate-400 block">التاجر:</span>
            <span className="font-bold text-white text-sm block">{task.merchant.storeName}</span>
            <span className="text-slate-300 block">{task.code} - {task.merchant.zone}</span>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-300 block">سبب عدم الاستلام:</label>
            <div className="space-y-1.5">
              {COMMON_REASONS.map((reason) => (
                <button
                  type="button"
                  key={reason}
                  onClick={() => setSelectedReason(reason)}
                  className={`w-full text-right p-2.5 rounded-xl text-xs font-medium border transition flex items-center justify-between ${
                    selectedReason === reason
                      ? 'bg-rose-500/20 border-rose-500 text-rose-200 shadow-sm'
                      : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span>{reason}</span>
                  {selectedReason === reason && <Check className="w-4 h-4 text-rose-400" />}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300 block">ملاحظات إضافية (اختياري):</label>
            <textarea
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="مثال: تحدثت مع أ/ محمد وطلب تأجيل الاستلام للغد الساعة 1 ظهراً..."
              rows={2}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 outline-none focus:border-rose-500 transition resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-medium border border-slate-700 transition"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-700/30 transition"
            >
              تأكيد وإشعار إدارة العمليات
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
