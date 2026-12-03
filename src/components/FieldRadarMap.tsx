import React, { useMemo, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
} from '@vis.gl/react-google-maps';
import { LocateFixed, Navigation, Radio, Truck } from 'lucide-react';
import { formatTimeArabic } from '../lib/api.ts';
import type { Courier, DeliveryShipment, Mission } from '../types.ts';

interface FieldRadarMapProps {
  couriers: Courier[];
  missions: Mission[];
  deliveries: DeliveryShipment[];
  selectedCourierId?: string;
  onSelectCourier?: (courierId: string) => void;
}

type SelectedRadarPin =
  | { kind: 'courier'; item: Courier; lat: number; lng: number }
  | { kind: 'mission'; item: Mission; lat: number; lng: number }
  | { kind: 'delivery'; item: DeliveryShipment; lat: number; lng: number };

export const FieldRadarMap: React.FC<FieldRadarMapProps> = ({
  couriers,
  missions,
  deliveries,
  selectedCourierId,
  onSelectCourier,
}) => {
  const hasApiKey = Boolean((import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim());
  const [activeInfo, setActiveInfo] = useState<SelectedRadarPin | null>(null);

  const activeCouriers = useMemo(() => couriers.filter((c) => c.isActive), [couriers]);
  const activeMissions = useMemo(
    () => missions.filter((m) => m.status !== 'warehouse_stocked' && !m.archived),
    [missions],
  );
  const activeDeliveries = useMemo(
    () => deliveries.filter((d) => !d.archived && d.status !== 'delivered'),
    [deliveries],
  );

  const mapCenter = useMemo(() => {
    const selected = activeCouriers.find((c) => c.id === selectedCourierId);
    if (selected) {
      return { lat: selected.lat ?? 30.055, lng: selected.lng ?? 31.335 };
    }
    if (activeCouriers[0]) {
      return { lat: activeCouriers[0].lat ?? 30.055, lng: activeCouriers[0].lng ?? 31.335 };
    }
    return { lat: 30.0444, lng: 31.2357 };
  }, [activeCouriers, selectedCourierId]);

  const gpsLiveCount = useMemo(() => activeCouriers.filter((c) => c.gpsActive).length, [activeCouriers]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-amber-500/30 bg-zinc-950 overflow-hidden shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-zinc-800 bg-black">
          <div className="flex items-center gap-2 text-xs font-black text-white">
            <Radio className="h-4 w-4 text-amber-400 animate-pulse" />
            <span>الرادار الميداني المباشر GPS للمناديب والمركبات</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
            <span>
              🛰️ بث GPS حي: <b className="text-emerald-400 font-mono">{gpsLiveCount}</b>
            </span>
            <span>
              🚚 مناديب نشطة: <b className="text-amber-300 font-mono">{activeCouriers.length}</b>
            </span>
            <span>
              📦 نقاط سحب: <b className="text-yellow-300 font-mono">{activeMissions.length}</b>
            </span>
            <span>
              📍 تسليم: <b className="text-sky-300 font-mono">{activeDeliveries.length}</b>
            </span>
          </div>
        </div>

        {!hasApiKey ? (
          <div className="h-[420px] w-full bg-zinc-950 flex items-center justify-center text-xs text-zinc-400">
            خدمة خرائط جوجل غير مفعلة بمفتاح API بعد
          </div>
        ) : (
          <div className="h-[420px] w-full bg-zinc-950">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              center={mapCenter}
              defaultZoom={12}
              gestureHandling="greedy"
              className="w-full h-full"
            >
              {/* 1. Live Couriers */}
              {activeCouriers.map((c) => {
                const lat = c.lat ?? 30.055;
                const lng = c.lng ?? 31.335;
                const isSelected = selectedCourierId === c.id;
                return (
                  <AdvancedMarker
                    key={c.id}
                    position={{ lat, lng }}
                    title={c.fullName}
                    zIndex={isSelected ? 60 : 40}
                    onClick={() => {
                      onSelectCourier?.(c.id);
                      setActiveInfo({ kind: 'courier', item: c, lat, lng });
                    }}
                  >
                    <div
                      className={`px-2.5 py-1 rounded-full border-2 text-[11px] font-black shadow-lg flex items-center gap-1.5 whitespace-nowrap transition ${
                        isSelected
                          ? 'bg-amber-400 text-black border-white scale-110'
                          : c.gpsActive
                          ? 'bg-zinc-950 text-emerald-300 border-emerald-400'
                          : 'bg-zinc-950 text-amber-300 border-amber-500'
                      }`}
                    >
                      <span>🚚</span>
                      <span>{c.fullName.split(' ')[0]}</span>
                      {c.gpsActive && typeof c.speedKmh === 'number' && (
                        <span className="font-mono text-[9px] opacity-90">{c.speedKmh}كم/س</span>
                      )}
                    </div>
                  </AdvancedMarker>
                );
              })}

              {/* 2. Active Pickup / Return Missions */}
              {activeMissions.map((m, idx) => {
                const lat = m.lat ?? 30.04 + ((idx * 0.01) % 0.05);
                const lng = m.lng ?? 31.24 + ((idx * 0.012) % 0.06);
                const isProblem = ['cancelled', 'merchant_not_ready', 'postponed'].includes(m.status);
                const isDone = ['completed', 'delivered_to_hub'].includes(m.status);

                return (
                  <AdvancedMarker
                    key={m.id}
                    position={{ lat, lng }}
                    title={`${m.missionCode} · ${m.merchantName}`}
                    onClick={() => setActiveInfo({ kind: 'mission', item: m, lat, lng })}
                  >
                    <Pin
                      background={isProblem ? '#dc2626' : isDone ? '#10b981' : '#18181b'}
                      borderColor={isProblem ? '#f87171' : isDone ? '#34d399' : '#fbbf24'}
                      glyphColor="#ffffff"
                      glyphText="📦"
                    />
                  </AdvancedMarker>
                );
              })}

              {/* 3. Active Deliveries */}
              {activeDeliveries.map((d, idx) => {
                const lat = d.lat ?? 30.03 + ((idx * 0.009) % 0.05);
                const lng = d.lng ?? 31.22 + ((idx * 0.013) % 0.06);
                return (
                  <AdvancedMarker
                    key={d.id}
                    position={{ lat, lng }}
                    title={`تسليم ${d.trackingNumber}`}
                    onClick={() => setActiveInfo({ kind: 'delivery', item: d, lat, lng })}
                  >
                    <Pin
                      background="#09090b"
                      borderColor="#38bdf8"
                      glyphColor="#7dd3fc"
                      glyphText="📍"
                    />
                  </AdvancedMarker>
                );
              })}

              {activeInfo && (
                <InfoWindow
                  position={{ lat: activeInfo.lat, lng: activeInfo.lng }}
                  onCloseClick={() => setActiveInfo(null)}
                >
                  {activeInfo.kind === 'courier' ? (
                    <div dir="rtl" className="text-right text-zinc-900 space-y-1 min-w-[190px] p-0.5 text-xs">
                      <div className="font-black text-amber-700">{activeInfo.item.fullName}</div>
                      {activeInfo.item.driverName && (
                        <div>السائق المرافق: <b>{activeInfo.item.driverName}</b></div>
                      )}
                      <div>
                        رقم العربية: <span className="font-mono font-bold">{activeInfo.item.vehiclePlate}</span>
                      </div>
                      <div className="text-[11px] text-zinc-600">
                        {activeInfo.item.gpsActive ? (
                          <span className="text-emerald-700 font-bold">
                            🛰️ GPS حي ({activeInfo.item.speedKmh ?? 0} كم/س · دقة ±{activeInfo.item.gpsAccuracy ?? 0}م)
                          </span>
                        ) : (
                          <span>آخر موقع مسجل</span>
                        )}
                      </div>
                      {activeInfo.item.lastSeenAt && (
                        <div className="text-[10px] text-zinc-500">
                          تحديث: {formatTimeArabic(activeInfo.item.lastSeenAt)}
                        </div>
                      )}
                    </div>
                  ) : activeInfo.kind === 'mission' ? (
                    <div dir="rtl" className="text-right text-zinc-900 space-y-1 min-w-[180px] p-0.5 text-xs">
                      <div className="font-mono font-black text-amber-700">
                        {activeInfo.item.missionCode} · {activeInfo.item.merchantName}
                      </div>
                      <div className="text-[11px] text-zinc-600">{activeInfo.item.address}</div>
                      <div className="text-[11px] font-bold">
                        المندوب: {activeInfo.item.courierName || 'غير مسند'}
                      </div>
                    </div>
                  ) : (
                    <div dir="rtl" className="text-right text-zinc-900 space-y-1 min-w-[180px] p-0.5 text-xs">
                      <div className="font-mono font-black text-sky-700">
                        تسليم {activeInfo.item.trackingNumber}
                      </div>
                      <div className="font-bold">{activeInfo.item.customerName}</div>
                      <div className="text-[11px] text-zinc-600">{activeInfo.item.address}</div>
                    </div>
                  )}
                </InfoWindow>
              )}
            </GoogleMap>
          </div>
        )}
      </div>

      {/* Live Fleet Cards under Radar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-right">
        {couriers.map((c) => {
          const activeCount = missions.filter(
            (m) => m.courierId === c.id && (m.status === 'assigned' || m.status === 'en_route' || m.status === 'arrived'),
          ).length;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectCourier?.(c.id)}
              className={`rounded-2xl border p-4 text-right transition space-y-2 ${
                selectedCourierId === c.id
                  ? 'border-amber-500 bg-amber-500/10'
                  : 'border-zinc-800 bg-zinc-950 hover:border-amber-500/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm text-white flex items-center gap-1.5">
                  <Truck className="h-4 w-4 text-amber-400" />
                  <span>{c.fullName}</span>
                </span>
                {c.gpsActive ? (
                  <span className="text-[10px] font-black text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-500/30 flex items-center gap-1">
                    <LocateFixed className="h-3 w-3" />
                    <span>GPS مباشر</span>
                  </span>
                ) : (
                  <span className={`text-[10px] font-bold ${c.isActive ? 'text-amber-300' : 'text-red-400'}`}>
                    {c.isActive ? 'متاح بالرادار 🟢' : 'موقوف'}
                  </span>
                )}
              </div>
              <div className="text-xs text-zinc-300 space-y-0.5">
                <div>
                  السائق المرافق: <b className="text-amber-300">{c.driverName || 'غير مسجل'}</b>
                </div>
                <div>
                  رقم العربية: <span className="font-mono text-white">{c.vehiclePlate}</span>
                </div>
                <div className="text-zinc-400 flex items-center justify-between gap-2">
                  <span>
                    المنطقة: {c.zone || 'عام'} · مهام: <b className="text-amber-400 font-mono">{activeCount}</b>
                  </span>
                  {c.gpsActive && typeof c.speedKmh === 'number' && (
                    <span className="font-mono text-[10px] text-emerald-400 flex items-center gap-1">
                      <Navigation className="h-3 w-3" />
                      {c.speedKmh} كم/س
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
