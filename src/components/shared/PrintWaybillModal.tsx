import React, { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import { Shipment } from '../../types';
import { exportElementToPDF, SHIPMENT_STATUS_LABELS } from '../../utils/exportUtils';
import { X, Printer, FileDown, Truck, Phone, MapPin, Package, Banknote, Layers } from 'lucide-react';

interface PrintWaybillModalProps {
  shipments: Shipment[];
  onClose: () => void;
}

const WaybillCard: React.FC<{ shipment: Shipment; paperMode: 'thermal' | 'a4' }> = ({
  shipment,
  paperMode
}) => {
  const barcodeSvgRef = useRef<SVGSVGElement | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    if (barcodeSvgRef.current && shipment.trackingNumber) {
      try {
        JsBarcode(barcodeSvgRef.current, shipment.trackingNumber, {
          format: 'CODE128',
          lineColor: '#000000',
          width: paperMode === 'thermal' ? 1.8 : 1.6,
          height: paperMode === 'thermal' ? 46 : 40,
          displayValue: true,
          fontSize: 13,
          fontOptions: 'bold',
          margin: 2
        });
      } catch (err) {
        console.warn('Barcode generation fallback:', err);
      }
    }
  }, [shipment.trackingNumber, paperMode]);

  useEffect(() => {
    const payload = JSON.stringify({
      awb: shipment.trackingNumber,
      recipient: shipment.recipientName,
      phone: shipment.recipientPhone,
      cod: shipment.codAmount,
      zone: shipment.zone
    });
    QRCode.toDataURL(payload, { width: 140, margin: 1 })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [shipment]);

  const totalDue = Number(shipment.codAmount || 0);

  return (
    <div
      dir="rtl"
      className={`bg-white text-slate-900 border-2 border-slate-900 rounded-lg overflow-hidden waybill-page-break ${
        paperMode === 'thermal'
          ? 'w-[380px] mx-auto waybill-thermal-break mb-4 print:mb-0 shadow-lg print:shadow-none'
          : 'w-full shadow-md print:shadow-none'
      }`}
    >
      {/* Top Header */}
      <div className="bg-slate-900 text-white px-3.5 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center text-white">
            <Truck className="w-4 h-4" />
          </div>
          <div>
            <div className="font-black text-sm leading-tight">FastPickup Express</div>
            <div className="text-[10px] text-slate-300">
              {shipment.companyName || 'بوليصة شحن رسمية معتمدة'}
            </div>
          </div>
        </div>

        <div className="text-left font-mono">
          <div className="text-[10px] text-slate-300">رقم التتبع / AWB</div>
          <div className="font-black text-sm text-emerald-300">{shipment.trackingNumber}</div>
        </div>
      </div>

      {/* Barcode & QR Strip */}
      <div className="px-3 py-2.5 border-b-2 border-slate-900 flex items-center justify-between gap-2 bg-slate-50">
        <div className="flex-1 flex flex-col items-center justify-center overflow-hidden">
          <svg ref={barcodeSvgRef} className="max-w-full h-auto" />
        </div>
        {qrDataUrl && (
          <div className="shrink-0 p-1 bg-white border border-slate-300 rounded">
            <img src={qrDataUrl} alt={`QR ${shipment.trackingNumber}`} className="w-16 h-16" />
          </div>
        )}
      </div>

      {/* Zone + Status Strip */}
      <div className="grid grid-cols-2 border-b border-slate-400 text-[11px] bg-slate-100">
        <div className="px-3 py-1.5 border-l border-slate-400 flex items-center justify-between">
          <span className="text-slate-600 font-semibold">المنطقة:</span>
          <span className="font-black text-slate-900">{shipment.zone}</span>
        </div>
        <div className="px-3 py-1.5 flex items-center justify-between">
          <span className="text-slate-600 font-semibold">المحافظة:</span>
          <span className="font-black text-slate-900">{shipment.city || 'القاهرة'}</span>
        </div>
      </div>

      {/* Sender & Recipient */}
      <div className="p-3 space-y-2.5 border-b border-slate-400 text-xs">
        <div className="bg-slate-50 border border-slate-300 rounded p-2">
          <div className="text-[10px] font-bold text-slate-500 uppercase">المرسل / الشركة</div>
          <div className="flex items-center justify-between font-bold text-slate-900 mt-0.5">
            <span>{shipment.senderName || shipment.companyName || 'FastPickup'}</span>
            <span className="font-mono text-[11px]" dir="ltr">
              {shipment.senderPhone}
            </span>
          </div>
        </div>

        <div className="border-2 border-slate-900 rounded p-2.5 bg-white space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black bg-slate-900 text-white px-2 py-0.5 rounded">
              بيانات المستلم (العميل)
            </span>
            <span className="text-[10px] font-mono text-slate-500">{shipment.createdAt}</span>
          </div>
          <div className="font-black text-sm text-slate-900 pt-1">{shipment.recipientName}</div>
          <div className="flex items-center gap-1.5 font-mono font-bold text-xs text-slate-800">
            <Phone className="w-3.5 h-3.5 text-slate-700" />
            <span dir="ltr">{shipment.recipientPhone}</span>
          </div>
          <div className="flex items-start gap-1.5 text-[11px] text-slate-800 font-semibold leading-snug">
            <MapPin className="w-3.5 h-3.5 text-slate-700 shrink-0 mt-0.5" />
            <span>{shipment.recipientAddress}</span>
          </div>
        </div>
      </div>

      {/* Financials & Parcel Details */}
      <div className="grid grid-cols-3 border-b border-slate-400 text-center text-xs">
        <div className="p-2 border-l border-slate-400 bg-amber-50">
          <div className="text-[10px] text-slate-600 flex items-center justify-center gap-1">
            <Banknote className="w-3 h-3" />
            <span>التحصيل (COD)</span>
          </div>
          <div className="font-black text-base font-mono text-slate-950">
            {totalDue.toLocaleString('en-US')} <span className="text-[10px]">ج.م</span>
          </div>
        </div>

        <div className="p-2 border-l border-slate-400">
          <div className="text-[10px] text-slate-600 flex items-center justify-center gap-1">
            <Layers className="w-3 h-3" />
            <span>القطع / الوزن</span>
          </div>
          <div className="font-bold text-xs font-mono text-slate-900 mt-0.5">
            {shipment.piecesCount} قطعة • {shipment.weightKg} كجم
          </div>
        </div>

        <div className="p-2">
          <div className="text-[10px] text-slate-600 flex items-center justify-center gap-1">
            <Package className="w-3 h-3" />
            <span>رف المخزن</span>
          </div>
          <div className="font-bold text-xs font-mono text-slate-900 mt-0.5">
            {shipment.warehouseBin || 'HUB-IN'}
          </div>
        </div>
      </div>

      {/* Product Description & Notes */}
      <div className="px-3 py-2 text-[11px] space-y-1 bg-slate-50 border-b border-slate-300">
        <div>
          <span className="font-bold text-slate-600">محتوى الشحنة: </span>
          <span className="font-semibold text-slate-900">{shipment.productDescription || 'شحنة تجارية'}</span>
        </div>
        {shipment.notes && (
          <div>
            <span className="font-bold text-slate-600">ملاحظات التسليم: </span>
            <span className="text-slate-800">{shipment.notes}</span>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-3 py-1.5 flex items-center justify-between text-[10px] text-slate-600 bg-white font-mono">
        <span>الحالة: {SHIPMENT_STATUS_LABELS[shipment.status] || shipment.status}</span>
        <span>{shipment.courierName ? `المندوب: ${shipment.courierName}` : 'FastPickup Logistics'}</span>
      </div>
    </div>
  );
};

export const PrintWaybillModal: React.FC<PrintWaybillModalProps> = ({ shipments, onClose }) => {
  const [paperMode, setPaperMode] = useState<'thermal' | 'a4'>('thermal');
  const [exportingPdf, setExportingPdf] = useState(false);
  const printRootRef = useRef<HTMLDivElement | null>(null);

  const handlePrint = () => {
    document.body.classList.add('printing-waybills');
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.body.classList.remove('printing-waybills');
      }, 300);
    }, 120);
  };

  const handleExportPdf = async () => {
    if (!printRootRef.current) return;
    setExportingPdf(true);
    try {
      await exportElementToPDF(
        printRootRef.current,
        `waybills-${shipments.length === 1 ? shipments[0].trackingNumber : `bulk-${shipments.length}`}`,
        'portrait',
        paperMode === 'thermal' ? [100, 150] : 'a4'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-5xl rounded-2xl shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-950/90 gap-3 print:hidden">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">
                طباعة بوالص الشحن ({shipments.length} بوليصة)
              </h3>
              <p className="text-xs text-slate-400">
                باركود Code128 + QR Code فوري • متوافق مع الطابعات الحرارية 100×150 مم وورق A4
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Paper Mode Switcher */}
            <div className="flex p-1 bg-slate-900 rounded-xl border border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setPaperMode('thermal')}
                className={`px-3 py-1.5 rounded-lg font-bold transition ${
                  paperMode === 'thermal'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                حراري 100×150 مم
              </button>
              <button
                type="button"
                onClick={() => setPaperMode('a4')}
                className={`px-3 py-1.5 rounded-lg font-bold transition ${
                  paperMode === 'a4'
                    ? 'bg-cyan-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                ورق A4 (متعدد)
              </button>
            </div>

            <button
              type="button"
              disabled={exportingPdf}
              onClick={handleExportPdf}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-xs font-bold transition disabled:opacity-60"
            >
              <FileDown className="w-4 h-4" />
              <span>{exportingPdf ? 'جاري التجهيز...' : 'تحميل PDF'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-700/30 transition"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة البوالص الآن</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Container */}
        <div className="overflow-y-auto p-6 bg-slate-200 print:bg-white print:p-0">
          <div
            id="waybill-print-root"
            ref={printRootRef}
            className={
              paperMode === 'a4'
                ? 'grid grid-cols-1 md:grid-cols-2 gap-4 print:grid-cols-2 print:gap-3 bg-white p-3 rounded-xl print:p-0'
                : 'space-y-4 bg-white p-4 rounded-xl print:p-0'
            }
          >
            {shipments.map((s) => (
              <WaybillCard key={s.id} shipment={s} paperMode={paperMode} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
