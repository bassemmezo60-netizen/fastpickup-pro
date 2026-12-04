import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  Download,
  Smartphone,
  Laptop,
  Apple,
  Share2,
  Copy,
  Check,
  X,
  QrCode,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';

interface PWAInstallModalProps {
  onClose: () => void;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({ onClose }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [activeDeviceTab, setActiveDeviceTab] = useState<'android' | 'ios' | 'laptop'>(
    isIOS ? 'ios' : isAndroid ? 'android' : 'laptop'
  );
  const [copied, setCopied] = useState(false);

  const currentUrl = window.location.href;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(currentUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleInstallClick = async () => {
    const success = await install();
    if (success) {
      onClose();
    }
  };

  // QR Code URL via reliable public API
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(
    currentUrl
  )}&bgcolor=0f172a&color=38bdf8&margin=10`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-cyan-500 flex items-center justify-center text-white shadow-lg shadow-emerald-600/30">
              <Download className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">تنزيل وتثبيت التطبيق على جهازك</h3>
              <p className="text-xs text-slate-400">يعمل كبرنامج كامل ومستقل على الموبايل أو اللابتوب بدون متجر</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="overflow-y-auto p-5 sm:p-6 space-y-5 flex-1">
          {/* CRITICAL NOTICE: Running inside AI Studio iFrame sandbox */}
          <div className="bg-gradient-to-r from-cyan-950/80 via-slate-900 to-blue-950/80 border-2 border-cyan-500/60 p-4 rounded-2xl space-y-3 shadow-xl">
            <div className="flex items-start gap-3">
              <span className="text-2xl shrink-0">🚨</span>
              <div className="space-y-1">
                <h4 className="font-bold text-sm text-white">السبب في عدم التنزيل أو التثبيت:</h4>
                <p className="text-xs text-slate-300 leading-relaxed">
                  أنت تشاهد التطبيق حالياً من داخل <strong>محرّر AI Studio</strong> (داخل نافذة iframe مدمجة)، ومتصفحات الهواتف والكمبيوتر <strong>تحظر تلقائياً</strong> تنزيل الملفات أو تثبيت التطبيقات من داخل إطارات المعاينة لحماية الأمان!
                </p>
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2">
              {/* Button to break out of iframe and open in real browser tab */}
              <a
                href="https://ais-pre-erb6sanvwemzdeee3475vo-288735361406.europe-west3.run.app"
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white font-black text-xs shadow-lg shadow-emerald-700/40 transition flex items-center justify-center gap-2 active:scale-98"
              >
                <ExternalLink className="w-4 h-4" />
                <span>فتح التطبيق في صفحة مستقلة جديدة (جوجل كروم) ↗</span>
              </a>

              {/* Direct WhatsApp self-share */}
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  'رابط تطبيق FastPickup للشحن:\nhttps://ais-pre-erb6sanvwemzdeee3475vo-288735361406.europe-west3.run.app'
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="py-3 px-4 rounded-xl bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 border border-emerald-500/50 font-bold text-xs transition flex items-center justify-center gap-2 active:scale-98"
              >
                <Share2 className="w-4 h-4" />
                <span>إرسال الرابط لموبايلي عبر واتساب 💬</span>
              </a>
            </div>
            <p className="text-[11px] text-cyan-300/80 font-medium">
              👉 بمجرد فتح الرابط في متصفحك العادي خارج هذا المحرّر، سيعمل التنزيل والتثبيت فوراً بنقرة واحدة!
            </p>
          </div>

          {/* Direct Downloads Section */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Download 1: Standalone HTML App file */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2 flex flex-col justify-between">
              <div>
                <span className="font-bold text-xs text-white flex items-center gap-1.5">
                  <Download className="w-4 h-4 text-emerald-400" />
                  <span>تنزيل ملف البرنامج (FastPickup.html)</span>
                </span>
                <p className="text-[11px] text-slate-400 mt-1">
                  ملف مستقل ينزل في مجلد التنزيلات عندك، تفتحه في أي وقت فيشتغل فوراً!
                </p>
              </div>
              <div className="bg-emerald-950/40 border border-emerald-500/30 p-2.5 rounded-lg text-[11px] text-emerald-200">
                ✅ <strong>تم حل مشكلة الشاشة الزرقاء:</strong> النسخة المحملة الآن تحتوي على كود التطبيق كاملاً ومستقلاً ولا تعتمد على أي نوافذ خارجية، وتفتح مباشرة على هاتفك أو كمبيوترك!
              </div>
              <button
                type="button"
                onClick={async () => {
                  const attachedPath = '/assets/aistudio/_____-FastPickup-________1__463dc46a.html';
                  try {
                    const res = await fetch(attachedPath);
                    if (!res.ok) throw new Error('Fetch failed');
                    const htmlText = await res.text();
                    const blob = new Blob([htmlText], { type: 'text/html;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'تطبيق-FastPickup-الكامل.html';
                    document.body.appendChild(a);
                    a.click();
                    setTimeout(() => {
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                    }, 200);
                  } catch {
                    const link = document.createElement('a');
                    link.href = attachedPath;
                    link.download = 'تطبيق-FastPickup-الكامل.html';
                    link.click();
                  }
                }}
                className="w-full py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-md shadow-emerald-700/30"
              >
                <Download className="w-4 h-4" />
                <span>تحميل البرنامج المستقل الأصلي (FastPickup.html) 📥</span>
              </button>
            </div>

            {/* Download 2: Windows Desktop Launcher */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2 flex flex-col justify-between">
              <div>
                <span className="font-bold text-xs text-white flex items-center gap-1.5">
                  <Laptop className="w-4 h-4 text-cyan-400" />
                  <span>مشغّل سطح المكتب للكمبيوتر (.bat)</span>
                </span>
                <p className="text-[11px] text-slate-400 mt-1">
                  ملف تشغيل خفيف يفتح التطبيق في نافذة مستقلة على اللابتوب.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const targetHost = 'https://ais-pre-erb6sanvwemzdeee3475vo-288735361406.europe-west3.run.app';
                  const content = `@echo off\r\nstart chrome --app="${targetHost}" || start msedge --app="${targetHost}" || start "" "${targetHost}"\r\n`;
                  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'تشغيل-FastPickup.bat';
                  document.body.appendChild(a);
                  a.click();
                  setTimeout(() => {
                    document.body.removeChild(a);
                    URL.revokeObjectURL(url);
                  }, 200);
                }}
                className="w-full py-2.5 px-3 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-md shadow-cyan-700/30"
              >
                <Download className="w-4 h-4" />
                <span>تنزيل مشغّل اللابتوب (.bat)</span>
              </button>
            </div>
          </div>

          {/* Device Tabs */}
          <div className="space-y-3">
            <label className="text-xs font-bold text-slate-300 block">اختر نوع جهازك لمعرفة خطوات التثبيت:</label>
            <div className="flex p-1 bg-slate-950 rounded-xl border border-slate-800 gap-1 text-xs">
              <button
                type="button"
                onClick={() => setActiveDeviceTab('android')}
                className={`flex-1 py-2 rounded-lg font-bold transition flex items-center justify-center gap-1.5 ${
                  activeDeviceTab === 'android'
                    ? 'bg-slate-800 text-emerald-400 shadow-sm border border-slate-700'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Smartphone className="w-4 h-4" />
                <span>أندرويد (Android)</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveDeviceTab('ios')}
                className={`flex-1 py-2 rounded-lg font-bold transition flex items-center justify-center gap-1.5 ${
                  activeDeviceTab === 'ios'
                    ? 'bg-slate-800 text-cyan-400 shadow-sm border border-slate-700'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Apple className="w-4 h-4" />
                <span>آيفون (iPhone/iPad)</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveDeviceTab('laptop')}
                className={`flex-1 py-2 rounded-lg font-bold transition flex items-center justify-center gap-1.5 ${
                  activeDeviceTab === 'laptop'
                    ? 'bg-slate-800 text-blue-400 shadow-sm border border-slate-700'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Laptop className="w-4 h-4" />
                <span>الكمبيوتر واللابتوب</span>
              </button>
            </div>
          </div>

          {/* TAB 1: ANDROID GUIDE */}
          {activeDeviceTab === 'android' && (
            <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800 space-y-3">
              <h4 className="font-bold text-xs text-emerald-400 flex items-center gap-1.5">
                <span>خطوات التثبيت على هواتف الأندرويد (سامسونج، شاومي، أوبو، إلخ):</span>
              </h4>

              <div className="space-y-2 text-xs text-slate-300">
                <div className="flex items-start gap-2.5 p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold flex items-center justify-center text-[11px] shrink-0">
                    1
                  </span>
                  <div>
                    <span className="font-bold text-white block">افتح الرابط في متصفح Google Chrome:</span>
                    <span className="text-slate-400 text-[11px]">
                      انسخ الرابط من الأسفل وافتحه في متصفح كروم على هاتفك.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold flex items-center justify-center text-[11px] shrink-0">
                    2
                  </span>
                  <div>
                    <span className="font-bold text-white block">اضغط على زر القائمة (الثلاث نقاط ⋮):</span>
                    <span className="text-slate-400 text-[11px]">
                      ستجد زر القائمة في أعلى يسار أو يمين شاشة المتصفح.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2 rounded-lg bg-emerald-950/30 border border-emerald-500/40">
                  <span className="w-5 h-5 rounded-full bg-emerald-500 text-slate-950 font-bold flex items-center justify-center text-[11px] shrink-0">
                    3
                  </span>
                  <div>
                    <span className="font-bold text-emerald-300 block">اختر &quot;الإضافة إلى الشاشة الرئيسية&quot; (Add to Home screen):</span>
                    <span className="text-slate-300 text-[11px] block mt-0.5">
                      إذا ظهرت لك رسالة خطأ عند اختيار &quot;تثبيت&quot;، اختر بدلاً منها <strong>&quot;الإضافة إلى الشاشة الرئيسية&quot;</strong> أو <strong>&quot;إنشاء اختصار&quot;</strong>، وستنزل أيقونة التطبيق على شاشتك فوراً وتفتح كبرنامج كامل!
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold flex items-center justify-center text-[11px] shrink-0">
                    4
                  </span>
                  <div>
                    <span className="font-bold text-emerald-400 block">مبروك! التطبيق مثبت الآن:</span>
                    <span className="text-slate-400 text-[11px]">
                      ستظهر أيقونة التطبيق على شاشة هاتفك مثل أي تطبيق من متجر Play، ويعمل بملء الشاشة بدون شريط المتصفح!
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: IPHONE / IOS GUIDE */}
          {activeDeviceTab === 'ios' && (
            <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800 space-y-3">
              <h4 className="font-bold text-xs text-cyan-400 flex items-center gap-1.5">
                <span>خطوات التثبيت على هواتف الآيفون (iPhone & iPad):</span>
              </h4>

              <div className="space-y-2 text-xs text-slate-300">
                <div className="flex items-start gap-2.5 p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 font-bold flex items-center justify-center text-[11px] shrink-0">
                    1
                  </span>
                  <div>
                    <span className="font-bold text-white block">افتح الرابط في متصفح Safari:</span>
                    <span className="text-slate-400 text-[11px]">
                      تأكد من فتح الرابط في متصفح سفاري (Safari) الأساسي للآيفون.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 font-bold flex items-center justify-center text-[11px] shrink-0">
                    2
                  </span>
                  <div>
                    <span className="font-bold text-white block">اضغط على زر المشاركة (Share Icon ⎋):</span>
                    <span className="text-slate-400 text-[11px]">
                      وهو المربع الذي يخرج منه سهم لأعلى في منتصف الشريط السفلي لسفاري.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 font-bold flex items-center justify-center text-[11px] shrink-0">
                    3
                  </span>
                  <div>
                    <span className="font-bold text-white block">مرر للأسفل واختر &quot;إضافة إلى الصفحة الرئيسية&quot; (Add to Home Screen ➕):</span>
                    <span className="text-slate-400 text-[11px]">
                      ستجد الخيار بالقرب من خيارات المشاركة.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 font-bold flex items-center justify-center text-[11px] shrink-0">
                    4
                  </span>
                  <div>
                    <span className="font-bold text-white block">اضغط &quot;إضافة&quot; (Add) في أعلى اليمين:</span>
                    <span className="text-slate-400 text-[11px]">
                      سيظهر التطبيق فوراً بجانب تطبيقات هاتفك بأيقونة FastPickup كاملة.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: LAPTOP / PC GUIDE */}
          {activeDeviceTab === 'laptop' && (
            <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800 space-y-3">
              <h4 className="font-bold text-xs text-blue-400 flex items-center gap-1.5">
                <span>خطوات التثبيت على أجهزة الكمبيوتر واللابتوب (Windows / Mac):</span>
              </h4>

              <div className="space-y-2 text-xs text-slate-300">
                <div className="flex items-start gap-2.5 p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 font-bold flex items-center justify-center text-[11px] shrink-0">
                    1
                  </span>
                  <div>
                    <span className="font-bold text-white block">افتح الرابط في Google Chrome أو Microsoft Edge:</span>
                    <span className="text-slate-400 text-[11px]">
                      المتصفحات تدعم تشغيل تطبيقات الويب التقدمية (PWA) كبرامج سطح مكتب حقيقية.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 font-bold flex items-center justify-center text-[11px] shrink-0">
                    2
                  </span>
                  <div>
                    <span className="font-bold text-white block">ابحث عن أيقونة التثبيت في شريط العنوان (URL Bar):</span>
                    <span className="text-slate-400 text-[11px]">
                      ستجد أيقونة شاشة كمبيوتر صغيرة بسهم للأسفل 🖥️ بجوار زر المفضلة (النجمة).
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 font-bold flex items-center justify-center text-[11px] shrink-0">
                    3
                  </span>
                  <div>
                    <span className="font-bold text-white block">اضغط &quot;تثبيت FastPickup&quot;:</span>
                    <span className="text-slate-400 text-[11px]">
                      سيفتح التطبيق في نافذة مستقلة دون شريط المتصفح، مع اختصار على سطح المكتب وشريط المهام (Taskbar).
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* QR Code and Quick Share Section */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row items-center gap-4">
              {/* QR Code */}
              <div className="p-2 rounded-xl bg-slate-900 border border-slate-700 flex flex-col items-center justify-center shrink-0">
                <img
                  src={qrCodeUrl}
                  alt="QR Code لفتح التطبيق على الموبايل"
                  className="w-28 h-28 rounded-lg"
                />
                <span className="text-[10px] text-slate-400 mt-1">امسح بكاميرا الهاتف 📱</span>
              </div>

              {/* Link copy */}
              <div className="flex-1 space-y-2 w-full">
                <span className="text-xs font-bold text-white block">
                  رابط التطبيق المباشر لمشاركته مع المناديب والمشرفين:
                </span>
                <p className="text-[11px] text-slate-400">
                  يمكنك إرسال هذا الرابط لأي مندوب عبر الواتساب، وبمجرد فتحه على هاتفه سيتمكن من العمل به وتثبيته.
                </p>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={currentUrl}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-cyan-300 outline-none truncate"
                  />
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition flex items-center gap-1.5 shrink-0"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'تم النسخ!' : 'نسخ الرابط'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-800 bg-slate-950 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>متوافق كلياً مع جميع أنظمة Android, iOS, Windows, Mac</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium transition"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
