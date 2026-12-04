import React, { useState } from 'react';
import { Download, Smartphone, ExternalLink, FileCode2, X } from 'lucide-react';
import { PWAInstallModal } from './PWAInstallModal';

const ATTACHED_HTML_PATH = '/assets/aistudio/_____-FastPickup-________1__463dc46a.html';

export const InstallTopBanner: React.FC = () => {
  const [showModal, setShowModal] = useState(false);
  const [showAttachedViewer, setShowAttachedViewer] = useState(false);

  const handleDirectDownloadHtml = async () => {
    try {
      const res = await fetch(ATTACHED_HTML_PATH);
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
      link.href = ATTACHED_HTML_PATH;
      link.download = 'تطبيق-FastPickup-الكامل.html';
      link.click();
    }
  };

  return (
    <>
      <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 text-white shadow-xl border-b border-emerald-400/40 px-3 py-2.5 sm:py-3 animate-in fade-in">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center text-white shrink-0 shadow">
              <Download className="w-4 h-4 animate-bounce" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-xs sm:text-sm tracking-tight text-white">
                  📥 تنزيل وتثبيت تطبيق FastPickup على جهازك الآن:
                </span>
                <span className="bg-white/20 text-[10px] font-bold px-2 py-0.5 rounded-full border border-white/30 hidden md:inline">
                  موبايل ولابتوب
                </span>
              </div>
              <p className="text-[11px] text-emerald-100 hidden sm:block">
                اختر تحميل ملف البرنامج فوراً أو فتحه على هاتفك المحمول كـ تطبيق مستقل
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {/* Big Green Action 1: Open Guide & Options */}
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-900 text-emerald-400 font-bold text-xs border border-emerald-400/50 shadow-md transition active:scale-95"
            >
              <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
              <span>خيارات التثبيت على الهاتف والكمبيوتر 📲</span>
            </button>

            {/* Open Attached HTML File directly inside the new UI */}
            <button
              type="button"
              onClick={() => setShowAttachedViewer(true)}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-cyan-300 font-bold text-xs border border-cyan-400/40 shadow-md transition active:scale-95"
              title="فتح الملف المرفق مباشرة داخل الشكل الجديد"
            >
              <FileCode2 className="w-3.5 h-3.5 text-cyan-300" />
              <span>فتح الملف المرفق</span>
            </button>

            {/* Big Green Action 2: Direct 1-Click File Download */}
            <button
              type="button"
              onClick={handleDirectDownloadHtml}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-emerald-50 text-slate-900 font-bold text-xs shadow-md transition active:scale-95"
              title="تنزيل ملف البرنامج للتشغيل المباشر"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>تحميل ملف البرنامج فوراً (.html) 💾</span>
            </button>

            {/* External link */}
            <a
              href="https://ais-pre-erb6sanvwemzdeee3475vo-288735361406.europe-west3.run.app"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden lg:flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/20 transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>فتح بتبويب جديد ↗</span>
            </a>
          </div>
        </div>
      </div>

      {showModal && <PWAInstallModal onClose={() => setShowModal(false)} />}

      {showAttachedViewer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-6xl h-[90vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950">
              <div className="flex items-center gap-2 text-xs">
                <FileCode2 className="w-4 h-4 text-cyan-400" />
                <span className="font-bold text-white">الملف المرفق (النسخة المستقلة)</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDirectDownloadHtml}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تحميل الملف</span>
                </button>
                <a
                  href={ATTACHED_HTML_PATH}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-semibold border border-slate-700 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>فتح في نافذة مستقلة</span>
                </a>
                <button
                  type="button"
                  onClick={() => setShowAttachedViewer(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              src={ATTACHED_HTML_PATH}
              title="FastPickup Standalone Attached File"
              className="w-full flex-1 border-0 bg-slate-950"
            />
          </div>
        </div>
      )}
    </>
  );
};
