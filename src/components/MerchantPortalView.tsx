import React, { useState } from 'react';
import { CheckCircle2, ExternalLink, Eye, LocateFixed, LogOut, MapPin, Package, Plus, ShieldAlert, Store, Truck, X } from 'lucide-react';
import { apiRequest, buildGoogleMapsDirectionsUrl, formatCurrencyEGP, formatTimeArabic, getMissionTypeLabel } from '../lib/api.ts';
import type { AuthUser, DeliveryShipment, Mission, MissionType, SystemSettings } from '../types.ts';
import { PWAInstallButton } from './PWAControls.tsx';

interface MerchantPortalViewProps {
  token: string;
  user: AuthUser;
  missions: Mission[];
  deliveries: DeliveryShipment[];
  settings: SystemSettings;
  liveBanner: string | null;
  onDismissBanner: () => void;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
}

const statusLabels: Record<string, string> = {
  pending: 'في الانتظار',
  assigned: 'تم إسناد مندوب',
  en_route: 'المندوب في الطريق',
  arrived: 'المندوب بمقر المتجر',
  completed: 'تم الاستلام ✅',
  delivered_to_hub: 'وصل الهاب 🏬',
  warehouse_stocked: 'تم التسكين بالمخزن 📦',
  cancelled: 'ملغي ❌',
  merchant_not_ready: 'التاجر غير جاهز ⏳',
  postponed: 'مؤجل 📅',
};

export const MerchantPortalView: React.FC<MerchantPortalViewProps> = ({
  token,
  user,
  missions,
  deliveries,
  settings,
  liveBanner,
  onDismissBanner,
  onRefresh,
  onLogout,
}) => {
  const [missionType, setMissionType] = useState<MissionType>('pickup');
  const [address, setAddress] = useState(user.address || '');
  const [locationUrl, setLocationUrl] = useState('');
  const [locatingGps, setLocatingGps] = useState(false);
  const [phone, setPhone] = useState(user.phone || '');
  const [expectedCount, setExpectedCount] = useState(String(settings.defaultExpectedCount || 5));
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [selectedMission, setSelectedMission] = useState<Mission | null>(null);

  const currency = settings.currencyLabel || 'ج.م';

  const handleCaptureMyLocation = () => {
    if (!('geolocation' in navigator)) {
      setToast({ type: 'error', text: 'المتصفح لا يدعم تحديد الموقع التلقائي.' });
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setLocationUrl(`https://www.google.com/maps?q=${lat},${lng}`);
        setLocatingGps(false);
        setToast({ type: 'success', text: 'تم التقاط إحداثيات موقعك وإضافتها كلينك لوكيشن 📍' });
      },
      () => {
        setLocatingGps(false);
        setToast({ type: 'error', text: 'تعذر قراءة موقعك — يمكنك لصق رابط خرائط جوجل يدوياً.' });
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleRequestMission = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setToast(null);
    try {
      const res = await apiRequest<{ mission: Mission }>('/api/merchant/missions', {
        method: 'POST',
        token,
        body: {
          missionType,
          address,
          locationUrl: locationUrl.trim() || undefined,
          phone,
          expectedCount: Number(expectedCount) || 1,
          notes,
        },
      });
      setNotes('');
      setLocationUrl('');
      setExpectedCount(String(settings.defaultExpectedCount || 5));
      await onRefresh();
      setToast({
        type: 'success',
        text: `تم إرسال طلب ${getMissionTypeLabel(missionType, settings)} (${res.mission.missionCode}) للإدارة بنجاح 🚀`,
      });
    } catch (err) {
      setToast({ type: 'error', text: err instanceof Error ? err.message : 'تعذر إرسال الطلب.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-zinc-100 flex flex-col antialiased">
      <header className="sticky top-0 z-40 bg-zinc-950/95 backdrop-blur-md border-b border-amber-500/20 text-white shadow-xl">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 via-yellow-500 to-amber-400 flex items-center justify-center text-xl shadow-lg shadow-amber-500/20">
              {settings.companyLogoEmoji || '🏪'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-lg sm:text-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 bg-clip-text text-transparent">
                  {settings.companyName || 'FastPickup'} · {settings.merchantPortalTitle || 'بوابة التاجر'}
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                {user.fullName} {user.trackAccountCode ? `· أكونت التراك: ${user.trackAccountCode}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton companyName={settings.companyName} token={token} userRole={user.role} />
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-300 hover:border-amber-500/40 hover:text-white min-h-[38px]"
            >
              <LogOut className="h-3.5 w-3.5 text-amber-400" />
              <span>خروج</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 space-y-6 text-right">
        {settings.announcementBanner && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-bold text-amber-200">
            📢 {settings.announcementBanner}
          </div>
        )}

        {liveBanner && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/50 bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-200">
            <span>🔔 {liveBanner}</span>
            <button type="button" onClick={onDismissBanner} className="text-amber-300 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {toast && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-zinc-950 px-4 py-3 text-xs font-bold text-amber-200">
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-red-400 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        )}

        {/* KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
            <span className="text-xs text-zinc-400 block">أكونت التراك</span>
            <span className="text-lg font-black text-amber-400 font-mono block mt-1">
              {user.trackAccountCode || '—'}
            </span>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
            <span className="text-xs text-zinc-400 block">أوامر البيك أب</span>
            <span className="text-2xl font-black text-white font-mono block mt-1 tabular-nums">
              {missions.length}
            </span>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
            <span className="text-xs text-emerald-400 block">تم سحبها</span>
            <span className="text-2xl font-black text-emerald-400 font-mono block mt-1 tabular-nums">
              {missions.filter((m) => ['completed', 'delivered_to_hub', 'warehouse_stocked'].includes(m.status)).length}
            </span>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
            <span className="text-xs text-amber-300 block">إجمالي تحصيل COD</span>
            <span className="text-xl font-black text-amber-300 font-mono block mt-1 tabular-nums">
              {formatCurrencyEGP(missions.reduce((a, m) => a + m.totalCod, 0), currency)}
            </span>
          </div>
        </div>

        {/* New Pickup / Pull / Return Request Form */}
        <section className="rounded-2xl border border-amber-500/30 bg-zinc-950 p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-black text-white">
            <Store className="h-4 w-4 text-amber-400" />
            <span>طلب أمر ({settings.pickupLabel || 'بيك أب'} / {settings.pullLabel || 'سحب شحنة'} / {settings.returnLabel || 'مرتجع'}) للإدارة</span>
          </div>
          <form onSubmit={(e) => void handleRequestMission(e)} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-2 space-y-1">
              <label className="text-xs font-semibold text-zinc-300">النوع:</label>
              <select
                value={missionType}
                onChange={(e) => setMissionType(e.target.value as MissionType)}
                className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-amber-300 font-bold outline-none focus:border-amber-500 min-h-[40px]"
              >
                <option value="pickup">📦 {settings.pickupLabel || 'بيك أب'}</option>
                <option value="pull">🔄 {settings.pullLabel || 'سحب شحنة'}</option>
                <option value="return">↩️ {settings.returnLabel || 'مرتجع'}</option>
              </select>
            </div>
            <div className="md:col-span-4 space-y-1">
              <label className="text-xs font-semibold text-zinc-300">عنوان الاستلام:</label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="عنوان المخزن أو المتجر بالتفصيل"
                className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white outline-none focus:border-amber-500 min-h-[40px]"
              />
            </div>
            <div className="md:col-span-2 space-y-1">
              <label className="text-xs font-semibold text-zinc-300">هاتف التواصل:</label>
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="010..."
                className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs font-mono text-white outline-none focus:border-amber-500 min-h-[40px]"
              />
            </div>
            <div className="md:col-span-1 space-y-1">
              <label className="text-xs font-semibold text-zinc-300">الطرود:</label>
              <input
                type="number"
                min={1}
                required
                dir="ltr"
                value={expectedCount}
                onChange={(e) => setExpectedCount(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-black px-2.5 py-2 text-xs font-mono text-white outline-none focus:border-amber-500 min-h-[40px]"
              />
            </div>
            <div className="md:col-span-3 space-y-1">
              <label className="text-xs font-semibold text-zinc-300">ملاحظات:</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ملاحظات للمندوب..."
                className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2 text-xs text-white outline-none focus:border-amber-500 min-h-[40px]"
              />
            </div>

            {settings.allowMerchantLocationLink !== false && (
              <div className="md:col-span-12 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <div className="sm:col-span-9 relative">
                  <MapPin className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-amber-400" />
                  <input
                    type="text"
                    dir="ltr"
                    value={locationUrl}
                    onChange={(e) => setLocationUrl(e.target.value)}
                    placeholder="لينك اللوكيشن (رابط خرائط جوجل https://maps.app.goo.gl/... أو الإحداثيات)"
                    className="w-full rounded-xl border border-zinc-800 bg-black pr-9 pl-3 py-2 text-xs font-mono text-amber-200 outline-none focus:border-amber-500 min-h-[40px]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="button"
                    disabled={locatingGps}
                    onClick={handleCaptureMyLocation}
                    className="w-full py-2 px-3 rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-300 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-amber-500/25 min-h-[40px]"
                  >
                    <LocateFixed className="h-3.5 w-3.5" />
                    <span>{locatingGps ? 'جاري الالتقاط...' : '📍 التقاط موقعي الحالي'}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="md:col-span-12">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-black text-xs flex items-center justify-center gap-1.5"
              >
                <Plus className="h-4 w-4" />
                <span>{isSubmitting ? 'جاري الإرسال...' : 'إرسال الطلب الآن'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Merchant Missions List */}
        <section className="space-y-3">
          <h2 className="text-sm font-black text-white flex items-center gap-2">
            <Package className="h-4 w-4 text-amber-400" />
            <span>سجل الطلبات والأوامر ({missions.length})</span>
          </h2>
          {missions.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-8 text-center text-xs text-zinc-500">
              لا توجد طلبات مسجلة لحسابك حتى الآن
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {missions.map((m) => {
                const mapsHref = buildGoogleMapsDirectionsUrl({
                  locationUrl: m.locationUrl,
                  lat: m.lat,
                  lng: m.lng,
                  address: m.address,
                });
                return (
                <div key={m.id} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-amber-400">{m.missionCode}</span>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                        m.missionType === 'return'
                          ? 'bg-red-500/15 text-red-400 border-red-500/30'
                          : m.missionType === 'pull'
                          ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      }`}>
                        {getMissionTypeLabel(m.missionType, settings)}
                      </span>
                    </div>
                    <span className="font-bold text-emerald-400">{statusLabels[m.status] || m.status}</span>
                  </div>
                  <p className="text-xs text-zinc-300">{m.address}</p>
                  {mapsHref && (
                    <a
                      href={mapsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 hover:text-amber-200 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg"
                    >
                      <MapPin className="h-3 w-3" />
                      <span>📍 فتح في خرائط جوجل (GPS)</span>
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400 pt-2 border-t border-zinc-900">
                    <span>
                      المندوب: <b className="text-amber-300">{m.courierName || 'قيد الإسناد'}</b>
                      {m.driverName && (
                        <> · السائق: <b className="text-sky-300">{m.driverName}{m.vehiclePlate ? ` (${m.vehiclePlate})` : ''}</b></>
                      )}
                    </span>
                    <span className="font-mono">{formatTimeArabic(m.createdAt)}</span>
                  </div>
                  {m.statusReason && (
                    <div className="text-[11px] text-red-300 bg-red-500/10 border border-red-500/25 rounded-lg px-2.5 py-1.5">
                      السبب: {m.statusReason}
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs font-mono text-amber-300 font-bold">
                      {m.shipments.length} طرد · {formatCurrencyEGP(m.totalCod, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedMission(m)}
                      className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-black px-3 py-1.5 text-xs font-bold text-amber-300 hover:border-amber-500"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>التفاصيل والإيصال</span>
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Deliveries if any */}
        {deliveries.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-black text-white flex items-center gap-2">
              <Truck className="h-4 w-4 text-amber-400" />
              <span>شحنات التسليم المرتبطة ({deliveries.length})</span>
            </h2>
            <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-950">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-zinc-800 text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">البوليصة</th>
                    <th className="px-4 py-3">العميل</th>
                    <th className="px-4 py-3">العنوان</th>
                    <th className="px-4 py-3">الحالة</th>
                    <th className="px-4 py-3">COD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-900">
                  {deliveries.map((d) => {
                    const mapsHref = buildGoogleMapsDirectionsUrl({
                      lat: d.lat,
                      lng: d.lng,
                      address: d.address,
                    });
                    return (
                    <tr key={d.id}>
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-amber-400">{d.trackingNumber}</div>
                        <div className="text-[10px] font-mono text-zinc-400">{formatTimeArabic(d.createdAt)}</div>
                      </td>
                      <td className="px-4 py-3 text-white font-semibold">{d.customerName}</td>
                      <td className="px-4 py-3 text-zinc-400">
                        <div>{d.address}</div>
                        {mapsHref && (
                          <a
                            href={mapsHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-300 hover:text-sky-200 mt-0.5"
                          >
                            <MapPin className="h-3 w-3" />
                            <span>خرائط جوجل (GPS)</span>
                          </a>
                        )}
                      </td>
                      <td className="px-4 py-3 text-emerald-400 font-bold">{statusLabels[d.status] || d.status}</td>
                      <td className="px-4 py-3 font-mono text-amber-300">{formatCurrencyEGP(d.codAmount)}</td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {selectedMission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-2xl border border-amber-500/30 bg-zinc-950 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="font-black text-sm text-white">
                تفاصيل {selectedMission.missionCode} {selectedMission.receiptCode ? `· ${selectedMission.receiptCode}` : ''}
              </h3>
              <button type="button" onClick={() => setSelectedMission(null)} className="text-zinc-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="text-xs space-y-1 bg-black rounded-xl border border-zinc-800 p-3">
              <p>الحالة: <b className="text-amber-300">{statusLabels[selectedMission.status] || selectedMission.status}</b></p>
              <p>المندوب: <b>{selectedMission.courierName || 'لم يسند بعد'}</b></p>
              {selectedMission.driverName && (
                <p>
                  السائق المرافق: <b className="text-sky-300">{selectedMission.driverName}{selectedMission.vehiclePlate ? ` (${selectedMission.vehiclePlate})` : ''}</b>
                </p>
              )}
              {selectedMission.warehouseRack && <p>رف المخزن: <b className="text-emerald-400">{selectedMission.warehouseRack}</b></p>}
              <p className="font-mono text-zinc-400">تاريخ الإنشاء: {formatTimeArabic(selectedMission.createdAt)}</p>
              {selectedMission.completedAt && (
                <p className="font-mono text-emerald-400">تاريخ الاستلام: {formatTimeArabic(selectedMission.completedAt)}</p>
              )}
              {selectedMission.warehouseShelvedAt && (
                <p className="font-mono text-amber-300">دخول المخزن: {formatTimeArabic(selectedMission.warehouseShelvedAt)}</p>
              )}
            </div>
            {selectedMission.shipments.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="text-xs font-bold text-white">الشحنات المستلمة ({selectedMission.shipments.length})</h4>
                {selectedMission.shipments.map((s) => (
                  <div key={s.id} className="flex items-center justify-between text-xs bg-black border border-zinc-800 rounded-lg px-3 py-2">
                    <span className="font-mono text-amber-400">{s.trackingNumber}</span>
                    <span className="text-zinc-200">{s.customerName}</span>
                    <span className="font-mono text-emerald-400">{formatCurrencyEGP(s.codAmount)}</span>
                  </div>
                ))}
              </div>
            )}
            {selectedMission.media.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {selectedMission.media.map((med) => (
                  <div key={med.id} className="rounded-xl border border-zinc-800 bg-black p-1.5 space-y-1">
                    <img
                      src={med.url}
                      alt={med.label || med.type}
                      referrerPolicy="no-referrer"
                      className="h-24 w-full object-cover rounded-lg bg-white"
                    />
                    <span className="block text-[10px] text-center text-zinc-400">{med.label || med.type}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
