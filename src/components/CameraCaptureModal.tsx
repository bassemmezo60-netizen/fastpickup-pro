import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { Camera, CheckCircle2, ImagePlus, Pause, Play, RefreshCw, ScanBarcode, Sparkles, X } from 'lucide-react';
import { compressImageToBase64 } from '../lib/api.ts';

export interface CameraCaptureResult {
  dataUrl: string;
  mimeType: string;
  conditionLabel?: string;
}

export interface AutoWaybillScanOutcome {
  added: boolean;
  duplicate?: boolean;
  trackingNumber?: string;
  message?: string;
}

interface CameraCaptureModalProps {
  title: string;
  subtitle: string;
  isOpen: boolean;
  onClose: () => void;
  onCapture: (result: CameraCaptureResult) => void;
  mode?: 'manual' | 'auto_waybill';
  singleShotAuto?: boolean;
  allowMultiManual?: boolean;
  conditionOptions?: string[];
  onAutoWaybillFrame?: (
    frame: { dataUrl: string; mimeType: string; detectedBarcode?: string },
  ) => Promise<AutoWaybillScanOutcome>;
}

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

function playScanBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, ctx.currentTime);
    osc.frequency.setValueAtTime(1560, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.23);
  } catch {
    // ignore audio block
  }
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  title,
  subtitle,
  isOpen,
  onClose,
  onCapture,
  mode = 'manual',
  singleShotAuto = false,
  allowMultiManual = false,
  conditionOptions,
  onAutoWaybillFrame,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  // Auto Waybill Continuous Scanner state
  const [autoScanEnabled, setAutoScanEnabled] = useState(true);
  const [autoBusy, setAutoBusy] = useState(false);
  const [pulledCodes, setPulledCodes] = useState<string[]>([]);
  const [scanStatusText, setScanStatusText] = useState<string>('وجّه الكاميرا نحو البوليصة أو الباركود للسحب التلقائي...');
  const [lastFlashGreen, setLastFlashGreen] = useState(false);
  const [scannerEngine, setScannerEngine] = useState<'native' | 'zxing'>('native');

  // Manual Shipment Condition state
  const [selectedCondition, setSelectedCondition] = useState<string>(conditionOptions?.[0] || '');
  const [manualCapturedCount, setManualCapturedCount] = useState(0);

  const recentBarcodesRef = useRef<Record<string, number>>({});
  const autoBusyRef = useRef(false);
  const zxingReaderRef = useRef<BrowserMultiFormatReader | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (conditionOptions && conditionOptions.length > 0) {
      setSelectedCondition(conditionOptions[0]);
    } else {
      setSelectedCondition('');
    }
  }, [conditionOptions, isOpen]);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsReady(false);
  }, []);

  const startRearCamera = useCallback(async () => {
    setCameraError(null);
    stopStream();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('المتصفح لا يدعم البث المباشر للكاميرا هنا — استخدم زر الكاميرا المباشر أو رفع الصورة أدناه.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      // Request continuous autofocus when hardware/browser supports it
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack && typeof videoTrack.applyConstraints === 'function') {
        void videoTrack
          .applyConstraints({
            advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
          })
          .catch(() => {});
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setIsReady(true);
    } catch {
      setCameraError('تعذر فتح الكاميرا الخلفية مباشرة. يمكنك التقاط الصورة عبر زر كاميرا الهاتف أو اختيار صورة من المعرض.');
    }
  }, [stopStream]);

  useEffect(() => {
    if (isOpen) {
      setPulledCodes([]);
      setManualCapturedCount(0);
      setAutoScanEnabled(true);
      setScanStatusText('وجّه الكاميرا نحو البوليصة أو الباركود للسحب التلقائي...');
      recentBarcodesRef.current = {};
      void startRearCamera();
    } else {
      stopStream();
    }
    return () => {
      stopStream();
    };
  }, [isOpen, startRearCamera, stopStream]);

  const captureVideoFrame = useCallback(async (): Promise<{ dataUrl: string; mimeType: string } | null> => {
    const video = videoRef.current;
    if (!video || !isReady || video.videoWidth === 0 || video.videoHeight === 0) return null;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.85),
    );
    if (!blob) return null;
    return compressImageToBase64(blob);
  }, [isReady]);

  const handleAutoScanOutcome = useCallback(
    (outcome: AutoWaybillScanOutcome) => {
      if (outcome.added && outcome.trackingNumber) {
        playScanBeep();
        setLastFlashGreen(true);
        window.setTimeout(() => setLastFlashGreen(false), 650);
        setPulledCodes((prev) =>
          prev.includes(outcome.trackingNumber!) ? prev : [outcome.trackingNumber!, ...prev],
        );
        setScanStatusText(outcome.message || `تم سحب البوليصة تلقائياً: ${outcome.trackingNumber} ✅`);
        if (singleShotAuto) {
          stopStream();
          onClose();
        }
      } else if (outcome.duplicate && outcome.trackingNumber) {
        setScanStatusText(`البوليصة ${outcome.trackingNumber} مسحوبة بالفعل — وجّه لبوليصة أخرى`);
      } else if (outcome.message) {
        setScanStatusText(outcome.message);
      }
    },
    [singleShotAuto, stopStream, onClose],
  );

  // Continuous Ultra-Fast Automatic Barcode/QR Scanner (Native BarcodeDetector + ZXing Fallback + AI OCR fallback)
  useEffect(() => {
    if (!isOpen || mode !== 'auto_waybill' || !isReady || !autoScanEnabled || !onAutoWaybillFrame) {
      return;
    }

    let cancelled = false;
    let detector: BarcodeDetectorLike | null = null;
    const BarcodeCtor = (
      window as unknown as {
        BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
      }
    ).BarcodeDetector;

    if (BarcodeCtor) {
      try {
        detector = new BarcodeCtor({
          formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8', 'itf', 'codabar', 'upc_a', 'upc_e'],
        });
        setScannerEngine('native');
      } catch {
        detector = null;
      }
    }

    if (!detector) {
      if (!zxingReaderRef.current) {
        zxingReaderRef.current = new BrowserMultiFormatReader();
      }
      if (!scanCanvasRef.current) {
        scanCanvasRef.current = document.createElement('canvas');
      }
      setScannerEngine('zxing');
    }

    const processLocalBarcode = async (raw: string) => {
      const normalized = raw.trim().toUpperCase();
      if (normalized.length < 3) return;
      const lastSeen = recentBarcodesRef.current[normalized] || 0;
      if (Date.now() - lastSeen < 3500) return;
      recentBarcodesRef.current[normalized] = Date.now();

      autoBusyRef.current = true;
      setAutoBusy(true);
      setScanStatusText(`⚡ التُقط الباركود فوراً: ${normalized}`);
      try {
        const frame = await captureVideoFrame();
        if (frame && !cancelled) {
          const outcome = await onAutoWaybillFrame({ ...frame, detectedBarcode: normalized });
          if (!cancelled) handleAutoScanOutcome(outcome);
        }
      } finally {
        autoBusyRef.current = false;
        if (!cancelled) setAutoBusy(false);
      }
    };

    // 1) High-speed local barcode/QR detection loop (~95ms native / ~120ms ZXing)
    const fastIntervalMs = detector ? 95 : 120;
    const barcodeTimer = window.setInterval(() => {
      if (cancelled || autoBusyRef.current || !videoRef.current) return;
      const video = videoRef.current;
      if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return;

      if (detector) {
        void detector
          .detect(video)
          .then((found) => {
            if (cancelled || autoBusyRef.current) return;
            const raw = found.find((f) => typeof f.rawValue === 'string' && f.rawValue.trim().length >= 3)?.rawValue;
            if (raw) {
              void processLocalBarcode(raw);
            }
          })
          .catch(() => {
            // ignore transient frame error
          });
      } else if (zxingReaderRef.current && scanCanvasRef.current) {
        try {
          const canvas = scanCanvasRef.current;
          const targetW = Math.min(video.videoWidth, 900);
          const scale = targetW / video.videoWidth;
          const targetH = Math.max(1, Math.round(video.videoHeight * scale));
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, targetW, targetH);
          const decoded = zxingReaderRef.current.decodeFromCanvas(canvas);
          const raw = decoded?.getText()?.trim();
          if (raw) {
            void processLocalBarcode(raw);
          }
        } catch {
          // NotFoundException when frame has no barcode yet — expected
        }
      }
    }, fastIntervalMs);

    // 2) AI full-waybill OCR fallback loop (every 2.8s) for printed text without barcode
    const aiTimer = window.setInterval(async () => {
      if (cancelled || autoBusyRef.current) return;
      autoBusyRef.current = true;
      setAutoBusy(true);
      try {
        const frame = await captureVideoFrame();
        if (!frame || cancelled) return;
        setScanStatusText('جاري فحص وقراءة بيانات البوليصة...');
        const outcome = await onAutoWaybillFrame(frame);
        if (!cancelled) handleAutoScanOutcome(outcome);
      } catch {
        if (!cancelled) setScanStatusText('بانتظار وضوح الباركود أو البوليصة داخل الإطار...');
      } finally {
        autoBusyRef.current = false;
        if (!cancelled) setAutoBusy(false);
      }
    }, 2800);

    return () => {
      cancelled = true;
      window.clearInterval(barcodeTimer);
      window.clearInterval(aiTimer);
    };
  }, [isOpen, mode, isReady, autoScanEnabled, onAutoWaybillFrame, captureVideoFrame, handleAutoScanOutcome]);

  if (!isOpen) return null;

  const handleManualSnapFrame = async () => {
    if (!isReady) return;
    setIsProcessing(true);
    try {
      const compressed = await captureVideoFrame();
      if (!compressed) throw new Error('فشل التقاط الصورة.');

      if (mode === 'auto_waybill' && onAutoWaybillFrame) {
        setScanStatusText('جاري قراءة البوليصة الآن...');
        const outcome = await onAutoWaybillFrame(compressed);
        handleAutoScanOutcome(outcome);
      } else if (allowMultiManual) {
        onCapture({
          ...compressed,
          conditionLabel: selectedCondition || undefined,
        });
        playScanBeep();
        setLastFlashGreen(true);
        window.setTimeout(() => setLastFlashGreen(false), 450);
        setManualCapturedCount((c) => c + 1);
      } else {
        stopStream();
        onCapture({
          ...compressed,
          conditionLabel: selectedCondition || undefined,
        });
      }
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'حدث خطأ أثناء التقاط الصورة.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessing(true);
    try {
      const compressed = await compressImageToBase64(file);
      if (mode === 'auto_waybill' && onAutoWaybillFrame) {
        const outcome = await onAutoWaybillFrame(compressed);
        handleAutoScanOutcome(outcome);
      } else {
        if (!allowMultiManual) {
          stopStream();
        } else {
          setManualCapturedCount((c) => c + 1);
        }
        onCapture({
          ...compressed,
          conditionLabel: selectedCondition || undefined,
        });
      }
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'تعذر قراءة ملف الصورة.');
    } finally {
      setIsProcessing(false);
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 p-0 sm:p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-amber-500/30 bg-zinc-950 shadow-2xl overflow-hidden text-right">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5 bg-black">
          <div>
            <div className="flex items-center gap-2">
              {mode === 'auto_waybill' ? (
                <ScanBarcode className="h-4 w-4 text-emerald-400" />
              ) : (
                <Camera className="h-4 w-4 text-amber-400" />
              )}
              <h3 className="text-sm sm:text-base font-black text-zinc-100">{title}</h3>
            </div>
            <p className="text-[11px] text-zinc-400 mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-400 transition hover:text-white"
            aria-label="إغلاق الكاميرا"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {/* Auto-Waybill Live Counter & Toggle Strip */}
          {mode === 'auto_waybill' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs">
              <div className="flex items-center gap-2">
                <Sparkles className={`h-4 w-4 text-emerald-400 ${autoBusy ? 'animate-spin' : ''}`} />
                <span className="font-bold text-emerald-300">
                  مسح باركود/QR فوري ⚡ ({pulledCodes.length})
                </span>
                <span className="text-[10px] text-emerald-200/75 font-mono">
                  [{scannerEngine === 'native' ? 'Native' : 'ZXing'}]
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAutoScanEnabled((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-black border ${
                  autoScanEnabled
                    ? 'bg-emerald-500 text-black border-emerald-400'
                    : 'bg-zinc-900 text-amber-300 border-zinc-700'
                }`}
              >
                {autoScanEnabled ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                <span>{autoScanEnabled ? 'السحب التلقائي يعمل ⚡' : 'استئناف السحب التلقائي'}</span>
              </button>
            </div>
          )}

          {/* Manual Shipment Condition Selector */}
          {mode === 'manual' && conditionOptions && conditionOptions.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-zinc-800 bg-black p-2.5">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span className="font-bold text-amber-300">تصنيف حالة الشحنة قبل التصوير اليدوي:</span>
                {manualCapturedCount > 0 && (
                  <span className="text-emerald-400 font-bold">تم تصوير {manualCapturedCount} لقطة ✓</span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {conditionOptions.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSelectedCondition(opt)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                      selectedCondition === opt
                        ? 'bg-amber-500 text-black border-amber-400'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-amber-500/40'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Viewfinder */}
          <div
            className={`relative aspect-[4/3] w-full overflow-hidden rounded-xl border-2 bg-black flex items-center justify-center transition ${
              lastFlashGreen
                ? 'border-emerald-400 ring-4 ring-emerald-400/30'
                : mode === 'auto_waybill'
                ? 'border-emerald-500/40'
                : 'border-zinc-800'
            }`}
          >
            <video
              ref={videoRef}
              playsInline
              muted
              className={`h-full w-full object-cover ${isReady ? 'block' : 'hidden'}`}
            />
            {!isReady && !cameraError && (
              <div className="flex flex-col items-center gap-2 text-xs text-zinc-400">
                <RefreshCw className="h-6 w-6 animate-spin text-amber-400" />
                <span>جاري تشغيل الكاميرا الخلفية...</span>
              </div>
            )}
            {cameraError && (
              <div className="p-6 text-center space-y-3">
                <Camera className="h-10 w-10 text-amber-400/70 mx-auto" />
                <p className="text-xs text-zinc-300 leading-relaxed">{cameraError}</p>
              </div>
            )}

            {/* Scanner Laser / Framing Guide */}
            {isReady && mode === 'auto_waybill' && (
              <div className="pointer-events-none absolute inset-5 rounded-xl border-2 border-dashed border-emerald-400/60 flex flex-col justify-between p-2">
                <div className="h-0.5 w-full bg-gradient-to-r from-transparent via-emerald-400 to-transparent animate-pulse" />
                <div className="self-center rounded-lg bg-black/80 px-2.5 py-1 text-[10px] font-bold text-emerald-300 border border-emerald-500/30">
                  {scanStatusText}
                </div>
              </div>
            )}

            {isReady && mode === 'manual' && (
              <div className="pointer-events-none absolute inset-4 rounded-xl border border-amber-400/40 flex items-end justify-center pb-2">
                {selectedCondition && (
                  <span className="rounded-lg bg-black/80 px-2.5 py-1 text-[10px] font-bold text-amber-300 border border-amber-500/30">
                    تصوير يدوي: {selectedCondition}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Pulled Tracking Codes Live Strip */}
          {mode === 'auto_waybill' && pulledCodes.length > 0 && (
            <div className="rounded-xl border border-zinc-800 bg-black p-2.5 space-y-1.5">
              <div className="text-[11px] font-bold text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>آخر التركات المسحوبة تلقائياً:</span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-16 overflow-y-auto">
                {pulledCodes.map((code) => (
                  <span
                    key={code}
                    className="font-mono text-[11px] font-black px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300"
                  >
                    {code}
                  </span>
                ))}
              </div>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {isReady && (
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => void handleManualSnapFrame()}
                className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs sm:text-sm font-black transition disabled:opacity-50 min-h-[46px] ${
                  mode === 'manual'
                    ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950'
                    : 'bg-zinc-900 hover:bg-zinc-800 border border-emerald-500/40 text-emerald-300'
                }`}
              >
                <Camera className="h-4 w-4" />
                <span>
                  {isProcessing
                    ? 'جاري المعالجة...'
                    : mode === 'auto_waybill'
                    ? 'قراءة اللقطة فوراً ⚡'
                    : allowMultiManual
                    ? '📸 التقاط صورة حالة الشحنة'
                    : '📸 التقاط الصورة يدوياً'}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={isProcessing}
              onClick={() => fileInputRef.current?.click()}
              className={`flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-xs sm:text-sm font-semibold text-zinc-100 transition hover:bg-zinc-800 disabled:opacity-50 min-h-[46px] ${
                !isReady ? 'sm:col-span-2 bg-amber-500 text-zinc-950 border-amber-500 hover:bg-amber-400 font-black' : ''
              }`}
            >
              <ImagePlus className="h-4 w-4" />
              <span>{isReady ? 'أو اختيار صورة من المعرض' : 'فتح كاميرا الهاتف / اختيار صورة'}</span>
            </button>
          </div>

          {(mode === 'auto_waybill' || allowMultiManual) && (
            <button
              type="button"
              onClick={() => {
                stopStream();
                onClose();
              }}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-black text-xs shadow"
            >
              {mode === 'auto_waybill'
                ? `تم — حفظ التركات المسحوبة (${pulledCodes.length}) ✓`
                : `تم — حفظ صور حالة الشحنة (${manualCapturedCount}) ✓`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
