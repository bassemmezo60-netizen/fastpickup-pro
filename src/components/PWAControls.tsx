import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  Laptop,
  Share,
  Smartphone,
  TabletSmartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';
import { apiRequest } from '../lib/api.ts';
import type { UserRole } from '../types.ts';

type DeviceTab = 'iphone' | 'android' | 'laptop';

function detectDefaultDeviceTab(isIOS: boolean): DeviceTab {
  if (isIOS) return 'iphone';
  if (typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent)) {
    return 'android';
  }
  return 'laptop';
}

interface PWAInstallButtonProps {
  companyName?: string;
  token?: string | null;
  userRole?: UserRole;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  companyName = 'FastPickup',
  token = null,
  userRole,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [activeTab, setActiveTab] = useState<DeviceTab>(() => detectDefaultDeviceTab(isIOS));
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupStatus, setBackupStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  useEffect(() => {
    setActiveTab(detectDefaultDeviceTab(isIOS));
  }, [isIOS]);

  useEffect(() => {
    if (!showGuide || !appUrl) return;
    void QRCode.toDataURL(appUrl, {
      width: 190,
      margin: 1,
      color: { dark: '#fbbf24', light: '#09090b' },
    }).then(setQrDataUrl);
  }, [showGuide, appUrl]);

  const handleOpen = () => {
    setBackupStatus(null);
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownloadProjectBackup = async () => {
    setBackupBusy(true);
    setBackupStatus(null);
    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      const safeName =
        companyName
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'fastpickup';

      let payload: unknown;
      let fileName = `${safeName}-backup-${dateStr}.json`;

      if (token && userRole === 'admin') {
        const res = await apiRequest<{ exportedAt: string; backup: unknown }>('/api/admin/backup', {
          token,
        });
        payload = {
          project: companyName,
          exportedAt: res.exportedAt,
          appUrl,
          backup: res.backup,
        };
      } else if (token) {
        payload = await apiRequest<Record<string, unknown>>('/api/export-project', { token });
      } else {
        const status = await apiRequest<{ adminClaimed: boolean; settings?: unknown }>(
          '/api/auth/status',
        );
        payload = {
          project: companyName,
          exportedAt: new Date().toISOString(),
          appUrl,
          settings: status.settings ?? {},
          note: 'سجل الدخول كمالك أو موظف لتضمين كافة السجلات والشحنات داخل ملف النسخة الاحتياطية.',
        };
        fileName = `${safeName}-settings-${dateStr}.json`;
      }

      const jsonText = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      setBackupStatus({
        ok: true,
        text: `تم تنزيل نسخة احتياطية حقيقية (${fileName}) بحجم ${Math.max(1, Math.round(jsonText.length / 1024))} KB ✅`,
      });
    } catch (err) {
      setBackupStatus({
        ok: false,
        text: err instanceof Error ? err.message : 'تعذر تصدير النسخة الاحتياطية للمشروع.',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  if (isInstalled) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-black text-amber-300 transition hover:bg-amber-500/25 whitespace-nowrap shrink-0 min-h-[38px]"
        title="خيارات تنزيل البرنامج وتصدير نسخة احتياطية"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>تنزيل البرنامج</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 p-0 sm:p-4 backdrop-blur-sm">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-amber-500/35 bg-zinc-950 p-5 shadow-2xl space-y-4 text-right">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <h3 className="text-sm sm:text-base font-black text-white">
                  تنزيل وتثبيت {companyName} ⚡
                </h3>
                <p className="text-[11px] text-zinc-400">
                  اختر جهازك للتثبيت المباشر أو تنزيل نسخة احتياطية حقيقية من البيانات
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                aria-label="إغلاق"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 3 Platform Selector Tabs: iPhone / Android / Laptop */}
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black p-1.5 border border-zinc-800 text-xs font-bold">
              <button
                type="button"
                onClick={() => setActiveTab('iphone')}
                className={`flex items-center justify-center gap-1 rounded-lg py-2 px-2 transition ${
                  activeTab === 'iphone'
                    ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-black shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5 shrink-0" />
                <span>آيفون (iOS)</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('android')}
                className={`flex items-center justify-center gap-1 rounded-lg py-2 px-2 transition ${
                  activeTab === 'android'
                    ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-black shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <TabletSmartphone className="h-3.5 w-3.5 shrink-0" />
                <span>هاتف أندرويد</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('laptop')}
                className={`flex items-center justify-center gap-1 rounded-lg py-2 px-2 transition ${
                  activeTab === 'laptop'
                    ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-black shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Laptop className="h-3.5 w-3.5 shrink-0" />
                <span>لاب توب / PC</span>
              </button>
            </div>

            {/* Direct Native Install Button whenever available */}
            {isInstallable && (
              <button
                type="button"
                onClick={() => void install()}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 via-amber-400 to-yellow-400 text-black font-black text-xs shadow-lg flex items-center justify-center gap-2 hover:brightness-105"
              >
                <Download className="h-4 w-4" />
                <span>⚡ تثبيت البرنامج مباشرة على جهازك الآن</span>
              </button>
            )}

            {/* Tab 1: iPhone / iPad (iOS Safari) */}
            {activeTab === 'iphone' && (
              <div className="rounded-xl border border-amber-500/25 bg-black p-4 space-y-3 text-xs">
                <div className="font-black text-amber-300 flex items-center gap-1.5">
                  <Smartphone className="h-4 w-4" />
                  <span>طريقة التنزيل السريع على الآيفون والآيباد:</span>
                </div>
                <ol className="space-y-2 text-zinc-300 leading-relaxed list-decimal list-inside">
                  <li>
                    افتح رابط البرنامج عبر متصفح <b className="text-white">Safari</b> (اضغط «فتح في نافذة مستقلة» أدناه إن لم تكن داخله).
                  </li>
                  <li>
                    اضغط على أيقونة المشاركة <Share className="inline h-3.5 w-3.5 text-amber-400 mx-0.5" /> في شريط Safari بالأسفل.
                  </li>
                  <li>
                    اختر <b className="text-amber-300">«إضافة إلى الشاشة الرئيسية / Add to Home Screen»</b> ثم اضغط <b className="text-white">إضافة</b>.
                  </li>
                </ol>
                <p className="text-[11px] text-emerald-400 font-semibold">
                  سيظهر أيقونة {companyName} على شاشة الآيفون ويفتح بملء الشاشة مثل التطبيقات الأصلية.
                </p>
              </div>
            )}

            {/* Tab 2: Android Phone */}
            {activeTab === 'android' && (
              <div className="rounded-xl border border-amber-500/25 bg-black p-4 space-y-3 text-xs">
                <div className="font-black text-amber-300 flex items-center gap-1.5">
                  <TabletSmartphone className="h-4 w-4" />
                  <span>طريقة التنزيل السريع على هاتف الأندرويد:</span>
                </div>
                <ol className="space-y-2 text-zinc-300 leading-relaxed list-decimal list-inside">
                  <li>
                    افتح البرنامج من متصفح <b className="text-white">Google Chrome</b>.
                  </li>
                  <li>
                    اضغط زر <b className="text-amber-300">التثبيت المباشر</b> بالأعلى أو افتح قائمة المتصفح <b className="text-white">(⋮)</b>.
                  </li>
                  <li>
                    اختر <b className="text-amber-300">«تثبيت التطبيق / Install App»</b> ليتم تنزيل التطبيق على الهاتف فوراً.
                  </li>
                </ol>
              </div>
            )}

            {/* Tab 3: Laptop / PC (Genuine JSON Backup + Native PWA Install) */}
            {activeTab === 'laptop' && (
              <div className="rounded-xl border border-amber-500/25 bg-black p-4 space-y-3 text-xs">
                <div className="font-black text-amber-300 flex items-center gap-1.5">
                  <Laptop className="h-4 w-4" />
                  <span>الكمبيوتر واللاب توب (تصدير نسخة احتياطية / تثبيت):</span>
                </div>
                <p className="text-zinc-300 leading-relaxed">
                  لتثبيت النظام كتطبيق على Windows أو Mac افتح الرابط في نافذة مستقلة عبر <b className="text-white">Chrome / Edge</b> واضغط أيقونة التثبيت بشريط العنوان، أو صدّر الآن نسخة احتياطية حقيقية بصيغة JSON:
                </p>
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => void handleDownloadProjectBackup()}
                  className="w-full py-2.5 px-3 rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-300 font-black text-xs flex items-center justify-center gap-2 hover:bg-amber-500/25 disabled:opacity-50"
                >
                  <FileJson className="h-4 w-4 shrink-0" />
                  <span>
                    {backupBusy
                      ? 'جاري تجهيز ملف النسخة الاحتياطية...'
                      : 'تصدير نسخة احتياطية كاملة للمشروع والإعدادات (.json)'}
                  </span>
                </button>
                {backupStatus && (
                  <div
                    className={`rounded-lg px-3 py-2 text-[11px] font-bold border ${
                      backupStatus.ok
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : 'border-red-500/40 bg-red-500/10 text-red-300'
                    }`}
                  >
                    {backupStatus.text}
                  </div>
                )}
              </div>
            )}

            {/* Quick QR Code + Copy / Open Link Tools */}
            <div className="rounded-xl border border-zinc-800 bg-black p-3.5 space-y-3">
              {qrDataUrl && (
                <div className="flex items-center gap-3">
                  <img src={qrDataUrl} alt="QR تنزيل التطبيق" className="w-24 h-24 rounded-lg border border-zinc-800 shrink-0" />
                  <div className="space-y-1.5 text-xs flex-1 min-w-0">
                    <span className="font-bold text-amber-300 block">مسح QR بالكاميرا للفتح الفوري:</span>
                    <span className="text-[11px] text-zinc-400 block leading-relaxed">
                      وجّه كاميرا الآيفون أو الأندرويد للكود لفتح {companyName} مباشرة على الهاتف دون كتابة الرابط.
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="py-2 px-3 rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-200 font-bold flex items-center justify-center gap-1.5 hover:border-amber-500/40"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 text-amber-400" />}
                  <span>{copiedLink ? 'تم نسخ الرابط ✓' : 'نسخ رابط البرنامج'}</span>
                </button>
                <a
                  href={appUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2 px-3 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-300 font-bold flex items-center justify-center gap-1.5 hover:bg-amber-500/20"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>فتح في نافذة مستقلة</span>
                </a>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 py-2.5 text-xs font-black text-black"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-4 right-4 sm:right-auto sm:w-80 z-50 flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-zinc-900/95 px-4 py-3 text-xs font-semibold text-amber-300 shadow-xl backdrop-blur-md">
      <WifiOff className="h-4 w-4 shrink-0 text-amber-400" />
      <span>لا يوجد اتصال بالإنترنت — يتم عرض البيانات المخزنة مؤقتاً.</span>
    </div>
  );
};
