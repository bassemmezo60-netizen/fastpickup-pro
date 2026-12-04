import React from 'react';
import { PickupTask } from '../../types';
import { CheckCircle, X, Share2, Printer, QrCode, Phone, MapPin, Package, Calendar, Clock, ShieldCheck } from 'lucide-react';

interface ReceiptModalProps {
  task: PickupTask;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ task, onClose }) => {
  const merchantPhone = task.merchant.phone.replace(/[^0-9]/g, '');
  const cleanPhone = merchantPhone.startsWith('0') ? '2' + merchantPhone : merchantPhone;

  const whatsappMessage = encodeURIComponent(
    `*إيصال استلام بيك أب معتمد - شركة FastPickup للشحن* 🚚\n\n` +
    `مرحباً ${task.merchant.storeName} (${task.merchant.name})،\n` +
    `تم بحمد الله استلام شحنات البيك أب الخاصة بكم بنجاح.\n\n` +
    `📋 *رقم الإيصال:* ${task.receiptNumber || 'REC-' + task.code}\n` +
    `📦 *عدد الشحنات المستلمة:* ${task.actualParcelsCount} شحنة\n` +
    `👤 *المندوب المستلم:* ${task.courier?.name || 'مندوب الشركة'} (${task.courier?.code || ''})\n` +
    `⏰ *تاريخ ووقت الاستلام:* ${task.completedAt || new Date().toLocaleString('ar-EG')}\n` +
    `📍 *العنوان:* ${task.merchant.address} - ${task.merchant.zone}\n\n` +
    `شحناتكم في طريقها الآن إلى مخزن الشركة الرئيسي للتوزيع والتسليم للعملاء. شكراً لثقتكم بنا! 🤝`
  );

  const whatsappUrl = `https://wa.me/${cleanPhone}?text=${whatsappMessage}`;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              <CheckCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">إيصال استلام بيك أب إلكتروني</h3>
              <p className="text-xs text-slate-400">كود الإيصال: {task.receiptNumber || task.code}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Printable Receipt Body */}
        <div className="overflow-y-auto p-6 space-y-5 print:p-0 print:text-black print:bg-white" id="pickup-receipt-print">
          {/* Card receipt visual */}
          <div className="bg-gradient-to-b from-slate-800/90 to-slate-800/40 rounded-xl p-5 border border-slate-700/80 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-700/60">
              <div>
                <span className="font-black text-xl text-emerald-400 tracking-tight">FastPickup</span>
                <span className="text-xs text-slate-400 block">شركة فاست بيك أب لخدمات الشحن السريع</span>
              </div>
              <div className="text-left font-mono text-xs">
                <span className="text-emerald-400 font-bold block">{task.receiptNumber || 'REC-89210'}</span>
                <span className="text-slate-400 text-[10px]">{task.code}</span>
              </div>
            </div>

            {/* Merchant info */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <span className="text-slate-400 block">التاجر / المتجر:</span>
                <span className="font-bold text-white text-sm block">{task.merchant.storeName}</span>
                <span className="text-slate-300 block">{task.merchant.name} - {task.merchant.phone}</span>
              </div>

              <div className="space-y-1 text-left">
                <span className="text-slate-400 block">المندوب المستلم:</span>
                <span className="font-bold text-white text-sm block">{task.courier?.name || 'مندوب التوزيع'}</span>
                <span className="text-slate-300 block font-mono">{task.courier?.code} ({task.courier?.vehiclePlate || 'موتوسيكل'})</span>
              </div>
            </div>

            <div className="bg-slate-900/80 p-3 rounded-lg border border-slate-700/50 space-y-1 text-xs">
              <div className="flex items-center gap-1.5 text-slate-300">
                <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>{task.merchant.address} - {task.merchant.zone}</span>
              </div>
              {task.merchant.landmark && (
                <p className="text-[11px] text-slate-400 pr-5">علامة مميزة: {task.merchant.landmark}</p>
              )}
            </div>

            {/* Big count badge */}
            <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-xl p-4 flex items-center justify-between">
              <div>
                <span className="text-xs text-emerald-300/80 font-medium block">إجمالي الشحنات المسحوبة الفعلي</span>
                <span className="text-3xl font-black text-emerald-400 font-mono">
                  {task.actualParcelsCount}{' '}
                  <span className="text-sm font-normal text-emerald-300">طرد / بوليصة</span>
                </span>
              </div>
              <div className="w-12 h-12 rounded-xl bg-emerald-500/20 flex items-center justify-center text-emerald-400">
                <Package className="w-7 h-7" />
              </div>
            </div>

            {/* Scanned Barcodes */}
            {task.scannedBarcodes && task.scannedBarcodes.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>أرقام بوالص الشحن الممسوحة ({task.scannedBarcodes.length}):</span>
                </div>
                <div className="max-h-28 overflow-y-auto bg-slate-950/60 p-2.5 rounded-lg border border-slate-800 flex flex-wrap gap-1.5 font-mono text-[11px]">
                  {task.scannedBarcodes.map((code, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 border border-slate-700/60"
                    >
                      {code}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Notes if any */}
            {task.notes && (
              <div className="text-xs bg-slate-900/60 p-2.5 rounded-lg border border-slate-800 text-slate-300">
                <span className="text-slate-400 font-medium">ملاحظات العملية: </span>
                <span>{task.notes}</span>
              </div>
            )}

            {/* Signature & Timestamp */}
            <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-700/60 items-end">
              <div>
                <span className="text-[11px] text-slate-400 block mb-1">توقيع التاجر الإلكتروني:</span>
                {task.merchantSignature ? (
                  <div className="border border-slate-700 bg-white rounded-lg p-1 w-32 h-14 overflow-hidden flex items-center justify-center">
                    <img
                      src={task.merchantSignature}
                      alt="توقيع التاجر"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                ) : (
                  <span className="text-xs text-slate-500 italic">تم الاعتماد إلكترونياً</span>
                )}
              </div>

              <div className="text-left text-xs space-y-1">
                <span className="text-slate-400 text-[11px] block">وقت وتاريخ التأكيد:</span>
                <span className="font-semibold text-slate-200 block text-[11px]">
                  {task.completedAt || new Date().toLocaleString('ar-EG')}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                  <ShieldCheck className="w-3 h-3" />
                  <span>معتمد وموثق على السيستم</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/80 flex flex-wrap items-center justify-between gap-2">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 min-w-[160px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-lg shadow-emerald-700/30 transition active:scale-[0.98]"
          >
            <Share2 className="w-4 h-4" />
            <span>مشاركة الإيصال عبر واتساب</span>
          </a>

          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm border border-slate-700 transition"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة الإيصال</span>
          </button>
        </div>
      </div>
    </div>
  );
};
