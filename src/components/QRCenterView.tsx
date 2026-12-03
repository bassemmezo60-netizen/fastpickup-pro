import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, QrCode, Smartphone, Store, Truck } from 'lucide-react';
import type { DeliveryShipment, Merchant, Mission, SystemSettings } from '../types.ts';

interface QRCenterViewProps {
  missions: Mission[];
  deliveries: DeliveryShipment[];
  merchants: Merchant[];
  settings: SystemSettings;
}

interface QRCardItem {
  id: string;
  title: string;
  subtitle: string;
  value: string;
  filename: string;
}

const SingleQRCard: React.FC<{ item: QRCardItem }> = ({ item }) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    void QRCode.toDataURL(item.value, {
      width: 240,
      margin: 2,
      color: { dark: '#09090b', light: '#ffffff' },
    }).then(setDataUrl);
  }, [item.value]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${item.filename}.png`;
    link.click();
  };

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 flex flex-col items-center text-center space-y-3">
      <div className="w-full flex items-center justify-between text-xs border-b border-zinc-800 pb-2">
        <span className="font-bold text-white truncate">{item.title}</span>
        <span className="font-mono text-[10px] text-amber-400 shrink-0">{item.subtitle}</span>
      </div>
      <div className="bg-white p-2.5 rounded-xl">
        {dataUrl ? (
          <img src={dataUrl} alt={item.title} className="w-36 h-36 object-contain" />
        ) : (
          <div className="w-36 h-36 flex items-center justify-center text-zinc-400 text-xs">جاري التوليد...</div>
        )}
      </div>
      <p className="text-[11px] font-mono text-zinc-400 break-all line-clamp-1" dir="ltr">
        {item.value}
      </p>
      <button
        type="button"
        onClick={handleDownload}
        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 py-2 text-xs font-black text-black hover:from-amber-400 hover:to-yellow-400"
      >
        <Download className="h-3.5 w-3.5" />
        <span>تنزيل QR</span>
      </button>
    </div>
  );
};

export const QRCenterView: React.FC<QRCenterViewProps> = ({
  missions,
  deliveries,
  merchants,
  settings,
}) => {
  const [customText, setCustomText] = useState('');
  const [customTitle, setCustomTitle] = useState('كود مخصص');
  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const activeMissions = missions.slice(0, 6);
  const activeDeliveries = deliveries.slice(0, 4);

  return (
    <div className="space-y-6 text-right">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <QrCode className="h-5 w-5 text-amber-400" />
            <span>مركز تنزيل QR</span>
          </h2>
          <p className="text-xs text-zinc-400">
            توليد وتنزيل أكواد QR لتثبيت التطبيق على الهاتف واللاب توب أو تتبع البوالص وحسابات التجار
          </p>
        </div>
      </div>

      {/* Custom QR Generator + App Download QR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4">
          <SingleQRCard
            item={{
              id: 'app-download',
              title: `تنزيل ${settings.companyName || 'FastPickup'}`,
              subtitle: 'هاتف / لاب',
              value: appUrl,
              filename: 'fastpickup-app-qr',
            }}
          />
        </div>

        <div className="lg:col-span-8 rounded-2xl border border-amber-500/25 bg-zinc-950 p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-black text-white">
            <Smartphone className="h-4 w-4 text-amber-400" />
            <span>توليد كود QR مخصص وفوري</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-zinc-300 font-semibold">عنوان الكود:</label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="مثال: رف المخزن A-01"
                className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white focus:border-amber-500 outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-300 font-semibold">النص أو رقم البوليصة / الرابط:</label>
              <input
                type="text"
                dir="ltr"
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder="PK-1081 or https://..."
                className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-white focus:border-amber-500 outline-none"
              />
            </div>
          </div>

          {customText.trim() ? (
            <div className="max-w-xs">
              <SingleQRCard
                item={{
                  id: 'custom-qr',
                  title: customTitle || 'كود مخصص',
                  subtitle: 'مخصص',
                  value: customText.trim(),
                  filename: `qr-${customText.trim().replace(/[^a-z0-9-_]/gi, '_')}`,
                }}
              />
            </div>
          ) : (
            <div className="rounded-xl border border-zinc-800 bg-black p-6 text-center text-xs text-zinc-500">
              اكتب أي رقم بوليصة أو كود تراك أو رابط لتوليد وتنزيل كود QR الخاص به فوراً
            </div>
          )}
        </div>
      </div>

      {/* Merchant Track Account QRs */}
      {merchants.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-black text-amber-300 flex items-center gap-1.5">
            <Store className="h-4 w-4" />
            <span>أكواد تراك التجار</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {merchants.map((m) => (
              <SingleQRCard
                key={m.id}
                item={{
                  id: m.id,
                  title: m.fullName,
                  subtitle: m.trackAccountCode,
                  value: m.trackAccountCode,
                  filename: `track-${m.trackAccountCode}`,
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Recent Missions & Deliveries QRs */}
      <div className="space-y-3">
        <h3 className="text-sm font-black text-amber-300 flex items-center gap-1.5">
          <Truck className="h-4 w-4" />
          <span>أكواد أوامر البيك أب وشحنات التسليم</span>
        </h3>
        {activeMissions.length === 0 && activeDeliveries.length === 0 ? (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-center text-xs text-zinc-500">
            ستظهر هنا أكواد QR تلقائياً لأحدث أوامر البيك أب وشحنات التسليم
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {activeMissions.map((m) => (
              <SingleQRCard
                key={m.id}
                item={{
                  id: m.id,
                  title: m.merchantName,
                  subtitle: m.missionCode,
                  value: m.missionCode,
                  filename: `mission-${m.missionCode}`,
                }}
              />
            ))}
            {activeDeliveries.map((d) => (
              <SingleQRCard
                key={d.id}
                item={{
                  id: d.id,
                  title: d.customerName,
                  subtitle: d.trackingNumber,
                  value: d.trackingNumber,
                  filename: `delivery-${d.trackingNumber}`,
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
