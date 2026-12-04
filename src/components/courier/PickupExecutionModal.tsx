import React, { useState, useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { PickupTask } from '../../types';
import { usePickup } from '../../context/PickupContext';
import { SignaturePad } from './SignaturePad';
import {
  X,
  QrCode,
  Scan,
  Package,
  Plus,
  Trash2,
  Camera,
  CheckCircle,
  Sparkles,
  AlertCircle,
  FileText,
  Upload,
  RefreshCw,
  VideoOff
} from 'lucide-react';

interface PickupExecutionModalProps {
  task: PickupTask;
  onClose: () => void;
  onSuccess: (updatedTask: PickupTask) => void;
}

export const PickupExecutionModal: React.FC<PickupExecutionModalProps> = ({ task, onClose, onSuccess }) => {
  const { addScannedBarcode, removeScannedBarcode, completePickup, playAudioBeep } = usePickup();

  const [barcodeInput, setBarcodeInput] = useState('');
  const [actualCountInput, setActualCountInput] = useState<number>(
    task.scannedBarcodes.length > 0 ? task.scannedBarcodes.length : task.expectedParcelsCount
  );
  const [merchantSignature, setMerchantSignature] = useState<string>(task.merchantSignature || '');
  const [notes, setNotes] = useState<string>(task.notes || '');
  const [activeTab, setActiveTab] = useState<'scan' | 'signature' | 'photo'>('scan');
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string>('');
  const [photoPreview, setPhotoPreview] = useState<string | null>(task.proofPhotoUrl || null);

  const qrScannerRef = useRef<Html5Qrcode | null>(null);
  const currentScanned = task.scannedBarcodes;

  // Real-time camera scanner initialization
  useEffect(() => {
    let scannerInstance: Html5Qrcode | null = null;

    if (isCameraActive && activeTab === 'scan') {
      setCameraError('');
      const regionId = 'interactive-qr-scanner-region';

      try {
        scannerInstance = new Html5Qrcode(regionId);
        qrScannerRef.current = scannerInstance;

        scannerInstance
          .start(
            { facingMode: 'environment' },
            {
              fps: 12,
              qrbox: { width: 250, height: 180 }
            },
            (decodedText) => {
              // Supports alphanumeric codes with letters, numbers, hyphens
              const cleanCode = decodedText.trim().toUpperCase();
              if (cleanCode) {
                addScannedBarcode(task.id, cleanCode);
                playAudioBeep('beep');
              }
            },
            () => {
              // Frame scanning progress (silent)
            }
          )
          .catch((err) => {
            console.warn('Html5Qrcode camera error:', err);
            setCameraError('تعذر فتح الكاميرا (يرجى السماح بإذن الكاميرا أو كتابة الكود يدوياً)');
          });
      } catch (err) {
        console.warn('Failed to construct Html5Qrcode:', err);
        setCameraError('فشل تشغيل محرك مسح الباركود');
      }
    }

    return () => {
      if (scannerInstance && scannerInstance.isScanning) {
        scannerInstance
          .stop()
          .then(() => scannerInstance?.clear())
          .catch(() => {});
      }
    };
  }, [isCameraActive, activeTab, task.id]);

  // Handle Add Barcode from input (hardware barcode gun or manual typing)
  const handleAddBarcode = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = barcodeInput.trim().toUpperCase();
    if (!clean) return;

    addScannedBarcode(task.id, clean);
    setBarcodeInput('');
    setActualCountInput((prev) => Math.max(prev, currentScanned.length + 1));
  };

  // Scan from photo file
  const handleScanImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const fileScanner = new Html5Qrcode('qr-file-dummy-container');
      fileScanner
        .scanFile(file, true)
        .then((decodedText) => {
          const clean = decodedText.trim().toUpperCase();
          addScannedBarcode(task.id, clean);
          playAudioBeep('success');
          alert(`تم مسح الكود بنجاح: ${clean}`);
        })
        .catch(() => {
          alert('لم يتم العثور على باركود أو رمز QR واضح في الصورة. جرب إدخال الرمز يدوياً.');
        });
    } catch {
      alert('تعذر فحص ملف الصورة');
    }
  };

  // Quick auto barcode generator for instant testing
  const handleQuickAutoScan = () => {
    // Alphanumeric sample barcode with letters and digits
    const prefixes = ['SHP-EG', 'TRK-CAI', 'EXP-GZA', 'AWB-EGY'];
    const p = prefixes[Math.floor(Math.random() * prefixes.length)];
    const randomCode = `${p}-${Math.floor(10000 + Math.random() * 90000)}`;
    addScannedBarcode(task.id, randomCode);
    setActualCountInput((prev) => Math.max(prev, currentScanned.length + 1));
  };

  // Fill all remaining expected parcels with one click
  const handleScanAllRemaining = () => {
    const needed = Math.max(1, task.expectedParcelsCount - currentScanned.length);
    for (let i = 0; i < needed; i++) {
      const randomCode = `SHP-EG-${Math.floor(100000 + Math.random() * 900000) + i}`;
      addScannedBarcode(task.id, randomCode);
    }
    setActualCountInput(task.expectedParcelsCount);
    playAudioBeep('success');
  };

  // Photo file upload
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setPhotoPreview(reader.result as string);
        playAudioBeep('beep');
      };
      reader.readAsDataURL(file);
    }
  };

  // Final Complete
  const handleFinalConfirm = () => {
    const countToSave = currentScanned.length > 0 ? currentScanned.length : Number(actualCountInput) || 1;

    completePickup(task.id, {
      actualCount: countToSave,
      signature: merchantSignature,
      photoUrl: photoPreview || undefined,
      notes
    });

    onSuccess({
      ...task,
      actualParcelsCount: countToSave,
      merchantSignature,
      proofPhotoUrl: photoPreview || undefined,
      notes,
      status: 'picked_up'
    });
  };

  const progressPercent = Math.min(
    100,
    task.expectedParcelsCount > 0 ? Math.round((currentScanned.length / task.expectedParcelsCount) * 100) : 100
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-lg rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-slate-100">
        {/* Hidden dummy container for file scanning */}
        <div id="qr-file-dummy-container" className="hidden" />

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-950/70">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-600 flex items-center justify-center text-white shadow-md shadow-cyan-600/20">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base text-white">فحص واستلام البيك أب</h3>
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-cyan-950 border border-cyan-800 text-cyan-300">
                  {task.code}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {task.merchant.storeName} ({task.merchant.zone})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switch bar */}
        <div className="flex border-b border-slate-800 bg-slate-950/40 p-1.5 gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('scan')}
            className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
              activeTab === 'scan'
                ? 'bg-cyan-600 text-white shadow-md shadow-cyan-700/30'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            <Scan className="w-3.5 h-3.5" />
            <span>مسح الشحنات QR ({currentScanned.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsCameraActive(false);
              setActiveTab('signature');
            }}
            className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
              activeTab === 'signature'
                ? 'bg-cyan-600 text-white shadow-md shadow-cyan-700/30'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            <span>✍️ توقيع التاجر</span>
            {merchantSignature && <span className="w-2 h-2 rounded-full bg-emerald-400"></span>}
          </button>

          <button
            type="button"
            onClick={() => {
              setIsCameraActive(false);
              setActiveTab('photo');
            }}
            className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
              activeTab === 'photo'
                ? 'bg-cyan-600 text-white shadow-md shadow-cyan-700/30'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>صورة الإثبات</span>
            {photoPreview && <span className="w-2 h-2 rounded-full bg-emerald-400"></span>}
          </button>
        </div>

        {/* Modal Scroll Content */}
        <div className="overflow-y-auto p-5 space-y-4 flex-1">
          {activeTab === 'scan' && (
            <div className="space-y-4">
              {/* Counter banner */}
              <div className="bg-slate-800/90 rounded-xl p-3.5 border border-slate-700 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium">حالة فحص الطرود الممسوحة:</span>
                  <span className="font-mono font-bold text-cyan-400">
                    {currentScanned.length} من أصل {task.expectedParcelsCount} متوقعة
                  </span>
                </div>
                {/* Progress bar */}
                <div className="w-full h-2.5 bg-slate-900 rounded-full overflow-hidden border border-slate-700/60">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-500 to-emerald-500 transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {/* Barcode & QR Scanner Controls */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-300">
                    قارئ QR وباركود الشحنات (حروف وأرقام):
                  </label>
                  <div className="flex items-center gap-2">
                    {/* Scan from file */}
                    <label className="flex items-center gap-1 text-[11px] text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 px-2 py-1 rounded-lg border border-slate-700 cursor-pointer transition">
                      <Upload className="w-3 h-3 text-cyan-400" />
                      <span>مسح من صورة</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleScanImageFile}
                        className="hidden"
                      />
                    </label>

                    {/* Live camera toggle */}
                    <button
                      type="button"
                      onClick={() => setIsCameraActive(!isCameraActive)}
                      className="flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200 bg-cyan-950/80 hover:bg-cyan-900 px-2.5 py-1 rounded-lg border border-cyan-800 font-semibold transition"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{isCameraActive ? 'إيقاف الكاميرا' : 'تشغيل كاميرا الماسح'}</span>
                    </button>
                  </div>
                </div>

                {/* Real-time HTML5 Camera Viewfinder */}
                {isCameraActive && (
                  <div className="relative rounded-2xl overflow-hidden bg-slate-950 border-2 border-dashed border-cyan-500 p-2 flex flex-col items-center">
                    <div
                      id="interactive-qr-scanner-region"
                      className="w-full max-w-sm rounded-xl overflow-hidden min-h-[190px]"
                    />

                    {cameraError ? (
                      <div className="p-2 text-rose-300 text-xs text-center flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{cameraError}</span>
                      </div>
                    ) : (
                      <p className="text-[11px] text-cyan-300/80 text-center mt-1">
                        وجّه الكاميرا نحو رمز QR أو الباركود (يدعم الحروف والأرقام مثل TRK-EG-1029)
                      </p>
                    )}

                    <div className="flex items-center gap-2 mt-2">
                      <button
                        type="button"
                        onClick={handleQuickAutoScan}
                        className="px-3 py-1 bg-cyan-600/90 hover:bg-cyan-500 text-white rounded-lg text-xs font-bold shadow transition"
                      >
                        مسح سريع تجريبي
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsCameraActive(false)}
                        className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium transition"
                      >
                        إغلاق الكاميرا
                      </button>
                    </div>
                  </div>
                )}

                {/* Manual & Barcode Gun Input */}
                <form onSubmit={handleAddBarcode} className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={barcodeInput}
                      onChange={(e) => setBarcodeInput(e.target.value)}
                      placeholder="امسح بمسدس الباركود أو اكتب الكود (مثال: SHP-EG-99210)..."
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-500 font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة</span>
                  </button>
                </form>

                {/* Quick helpers */}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleQuickAutoScan}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-cyan-300 hover:bg-slate-700 text-xs font-medium border border-slate-700 transition"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span>توليد كود أبجدي ورقمي (+1)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleScanAllRemaining}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/50 text-xs font-medium border border-emerald-800/60 transition"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>مسح واستكمال باقي الطرود ({task.expectedParcelsCount})</span>
                  </button>
                </div>
              </div>

              {/* Scanned Barcodes List */}
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-300 block">
                  الشحنات المسجلة ({currentScanned.length}):
                </span>
                {currentScanned.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-slate-700 text-center text-xs text-slate-500">
                    لم تقم بمسح أي شحنة بعد. استخدم كاميرا الهاتف أو اكتب الكود واضغط إضافة.
                  </div>
                ) : (
                  <div className="max-h-40 overflow-y-auto space-y-1 bg-slate-950/70 p-2 rounded-xl border border-slate-800">
                    {currentScanned.map((code, idx) => (
                      <div
                        key={code}
                        className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-800/80 text-xs font-mono text-slate-200 border border-slate-700/60"
                      >
                        <span className="flex items-center gap-2">
                          <span className="text-[10px] text-slate-500 font-sans">#{idx + 1}</span>
                          <span className="text-cyan-300 font-bold">{code}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => removeScannedBarcode(task.id, code)}
                          className="text-slate-400 hover:text-rose-400 p-1 transition"
                          title="حذف هذا الكود"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'signature' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-300">
                <span className="font-bold text-white block">توقيع التاجر أو مندوب المتجر:</span>
                <span className="text-slate-400">
                  اطلب من التاجر التوقيع بإصبعه على الشاشة لتأكيد تسليم الشحنات لك رسمياً.
                </span>
              </div>

              <SignaturePad
                onSave={(dataUrl) => {
                  setMerchantSignature(dataUrl);
                  playAudioBeep('beep');
                }}
                onClear={() => setMerchantSignature('')}
              />
            </div>
          )}

          {activeTab === 'photo' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-300">
                <span className="font-bold text-white block">تصوير الشحنات أو بوليصة التسليم (اختياري):</span>
                <span className="text-slate-400">التقط صورة للطرود المجهزة أو مانفيست التاجر كإثبات.</span>
              </div>

              <div className="border-2 border-dashed border-slate-700 rounded-xl p-4 text-center bg-slate-950/60">
                {photoPreview ? (
                  <div className="space-y-2">
                    <img
                      src={photoPreview}
                      alt="إثبات الاستلام"
                      className="max-h-48 mx-auto rounded-lg object-contain border border-slate-700"
                    />
                    <button
                      type="button"
                      onClick={() => setPhotoPreview(null)}
                      className="text-xs text-rose-400 hover:underline"
                    >
                      إزالة الصورة والتقاط صورة أخرى
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center cursor-pointer p-4">
                    <Camera className="w-8 h-8 text-cyan-400 mb-2" />
                    <span className="text-xs font-semibold text-slate-200">التقاط أو رفع صورة من المعرض</span>
                    <span className="text-[10px] text-slate-500 mt-1">يدعم كاميرا الهاتف مباشرة</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-1 pt-2">
            <label className="text-xs text-slate-400">ملاحظات الاستلام (اختياري):</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مثال: تم الاستلام مغلفاً بأكياس محكمة..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between gap-3">
          <div className="text-xs">
            <span className="text-slate-400">إجمالي المستلم:</span>
            <span className="font-mono font-bold text-emerald-400 mr-1.5 text-sm">
              {currentScanned.length > 0 ? currentScanned.length : actualCountInput} طرد
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-medium border border-slate-700 transition"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleFinalConfirm}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-700/30 transition flex items-center gap-1.5"
            >
              <CheckCircle className="w-4 h-4" />
              <span>تأكيد الاستلام وإصدار الإيصال</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
