import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Compass,
  ExternalLink,
  LocateFixed,
  Navigation,
  Route as RouteIcon,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { haversineMeters, type GpsPosition } from '../hooks/useLiveGps.ts';
import { safeHttpUrl } from '../lib/api.ts';
import type { DeliveryShipment, Mission } from '../types.ts';

export interface RouteStopPoint {
  id: string;
  kind: 'mission' | 'delivery';
  code: string;
  title: string;
  address: string;
  locationUrl?: string;
  lat: number;
  lng: number;
  done: boolean;
  meta: string;
}

interface RouteMetrics {
  distanceMeters: number;
  durationMillis: number;
  nextInstruction: string;
  nextManeuver: string;
  nextStepDistance: string;
  steps: Array<{
    instruction: string;
    maneuver: string;
    distanceText: string;
    durationText: string;
  }>;
  optimizedOrder?: number[];
}

interface CourierRouteMapProps {
  courierName: string;
  courierLat?: number;
  courierLng?: number;
  missions: Mission[];
  deliveries?: DeliveryShipment[];
  liveGps?: GpsPosition | null;
  isGpsTracking?: boolean;
  gpsError?: string | null;
  onToggleGps?: () => void;
  activeTargetId?: string | null;
  onSelectTarget?: (stopId: string | null) => void;
  heightClass?: string;
  compact?: boolean;
}

function getManeuverArrow(maneuver: string): string {
  const m = maneuver.toUpperCase();
  if (m.includes('LEFT')) return '↰';
  if (m.includes('RIGHT')) return '↱';
  if (m.includes('UTURN')) return '🔄';
  if (m.includes('ROUNDABOUT')) return '⭕';
  if (m.includes('RAMP') || m.includes('MERGE')) return '↗️';
  if (m.includes('DESTINATION') || m.includes('ARRIVE')) return '🏁';
  return '⬆️';
}

function formatDurationArabic(ms: number): string {
  const mins = Math.max(1, Math.round(ms / 60000));
  if (mins < 60) return `${mins} دقيقة`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${h} س ${rem} د` : `${h} ساعة`;
}

function formatDistanceArabic(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} م`;
  return `${(meters / 1000).toFixed(1)} كم`;
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('429') ||
    msg.includes('Quota')
  );
}

interface RouteOverlayControllerProps {
  origin: { lat: number; lng: number };
  stops: RouteStopPoint[];
  optimizeOrder: boolean;
  onRouteComputed: (metrics: RouteMetrics | null) => void;
  onRoutingError: (errMsg: string | null) => void;
}

const RouteOverlayController: React.FC<RouteOverlayControllerProps> = ({
  origin,
  stops,
  optimizeOrder,
  onRouteComputed,
  onRoutingError,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  const clearPolylines = useCallback(() => {
    for (const p of polylinesRef.current) {
      p.setMap(null);
    }
    polylinesRef.current = [];
  }, []);

  // Re-trigger route computation only when origin moves >80m or stops/optimize flags change
  const lastOriginRef = useRef<{ lat: number; lng: number } | null>(null);
  const [throttledOrigin, setThrottledOrigin] = useState(origin);

  useEffect(() => {
    if (!lastOriginRef.current || haversineMeters(lastOriginRef.current, origin) >= 80) {
      lastOriginRef.current = origin;
      setThrottledOrigin(origin);
    }
  }, [origin]);

  useEffect(() => {
    if (!map || !routesLib) return;

    if (stops.length === 0) {
      clearPolylines();
      onRouteComputed(null);
      onRoutingError(null);
      map.panTo(throttledOrigin);
      return;
    }

    let cancelled = false;

    const calculate = async () => {
      try {
        const destinationStop = stops[stops.length - 1];
        const intermediateStops = stops.slice(0, -1).slice(0, 23);

        const request: google.maps.routes.ComputeRoutesRequest = {
          origin: { lat: throttledOrigin.lat, lng: throttledOrigin.lng },
          destination: { lat: destinationStop.lat, lng: destinationStop.lng },
          intermediates:
            intermediateStops.length > 0
              ? intermediateStops.map((s) => ({
                  location: { lat: s.lat, lng: s.lng },
                  vehicleStopover: true,
                }))
              : undefined,
          optimizeWaypointOrder: optimizeOrder && intermediateStops.length > 1,
          travelMode: 'DRIVING',
          routingPreference: 'TRAFFIC_AWARE',
          language: 'ar',
          internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
          fields: [
            'path',
            'distanceMeters',
            'durationMillis',
            'viewport',
            'legs',
            'optimizedIntermediateWaypointIndices',
          ],
        };

        const response = await routesLib.Route.computeRoutes(request);
        if (cancelled) return;

        const primaryRoute = response?.routes?.[0];
        if (!primaryRoute) {
          clearPolylines();
          onRouteComputed(null);
          return;
        }

        clearPolylines();
        const created = primaryRoute.createPolylines({
          polylineOptions: {
            strokeColor: '#f59e0b',
            strokeOpacity: 0.92,
            strokeWeight: 5,
          },
        });
        for (const poly of created) {
          poly.setMap(map);
        }
        polylinesRef.current = created;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 36);
        }

        const firstLeg = primaryRoute.legs?.[0];
        const rawSteps = (firstLeg?.steps ?? []).map((st: google.maps.routes.RouteLegStep) => ({
          instruction: (st.instructions || 'تابع السير في المسار المحدد').replace(/\s+/g, ' ').trim(),
          maneuver: st.maneuver || 'STRAIGHT',
          distanceText: st.localizedValues?.distance || formatDistanceArabic(st.distanceMeters || 0),
          durationText:
            st.localizedValues?.staticDuration ||
            formatDurationArabic(st.staticDurationMillis || 60000),
        }));

        const firstStep = rawSteps[0];
        onRoutingError(null);
        onRouteComputed({
          distanceMeters: primaryRoute.distanceMeters ?? firstLeg?.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? firstLeg?.durationMillis ?? 0,
          nextInstruction: firstStep?.instruction || `توجه نحو ${destinationStop.title}`,
          nextManeuver: firstStep?.maneuver || 'STRAIGHT',
          nextStepDistance: firstStep?.distanceText || '',
          steps: rawSteps.slice(0, 8),
          optimizedOrder: primaryRoute.optimizedIntermediateWaypointIndices,
        });
      } catch (err) {
        if (cancelled) return;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          onRoutingError('تم بلوغ الحد اليومي لخدمة حساب المسارات.');
        } else {
          onRoutingError('تعذر حساب المسار المروري حالياً؛ تأكد من اتصال الإنترنت.');
        }
      }
    };

    void calculate();

    return () => {
      cancelled = true;
      clearPolylines();
    };
  }, [map, routesLib, throttledOrigin, stops, optimizeOrder, clearPolylines, onRouteComputed, onRoutingError]);

  return null;
};

export const CourierRouteMap: React.FC<CourierRouteMapProps> = ({
  courierName,
  courierLat,
  courierLng,
  missions,
  deliveries = [],
  liveGps,
  isGpsTracking = false,
  gpsError,
  onToggleGps,
  activeTargetId = null,
  onSelectTarget,
  heightClass = 'h-[260px]',
  compact = false,
}) => {
  const hasApiKey = Boolean((import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim());

  const [optimizeOrder, setOptimizeOrder] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [showStepsDrawer, setShowStepsDrawer] = useState(false);
  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(null);
  const [routingError, setRoutingError] = useState<string | null>(null);
  const [selectedStopInfo, setSelectedStopInfo] = useState<RouteStopPoint | null>(null);

  const lastSpokenRef = useRef<string>('');

  const origin = useMemo(
    () => ({
      lat: liveGps?.lat ?? courierLat ?? 30.057,
      lng: liveGps?.lng ?? courierLng ?? 31.341,
    }),
    [liveGps?.lat, liveGps?.lng, courierLat, courierLng],
  );

  // Build unified stop list (active missions + active deliveries)
  const allStops = useMemo<RouteStopPoint[]>(() => {
    const missionStops: RouteStopPoint[] = missions
      .filter((m) => !m.archived)
      .map((m, idx) => ({
        id: m.id,
        kind: 'mission',
        code: m.missionCode,
        title: m.merchantName,
        address: m.address,
        locationUrl: m.locationUrl,
        lat: typeof m.lat === 'number' ? m.lat : origin.lat + (((idx + 1) * 0.012) % 0.05) - 0.02,
        lng: typeof m.lng === 'number' ? m.lng : origin.lng + (((idx + 1) * 0.017) % 0.07) - 0.03,
        done: ['completed', 'delivered_to_hub', 'warehouse_stocked', 'cancelled'].includes(m.status),
        meta: `${m.shipments.length || m.expectedCount} طرد`,
      }));

    const deliveryStops: RouteStopPoint[] = deliveries
      .filter((d) => !d.archived && d.status !== 'cancelled')
      .map((d, idx) => ({
        id: d.id,
        kind: 'delivery',
        code: d.trackingNumber,
        title: d.customerName,
        address: d.address,
        lat: typeof d.lat === 'number' ? d.lat : origin.lat + (((idx + 2) * 0.011) % 0.05) - 0.02,
        lng: typeof d.lng === 'number' ? d.lng : origin.lng + (((idx + 2) * 0.015) % 0.06) - 0.025,
        done: d.status === 'delivered' || d.status === 'returned',
        meta: `COD ${d.codAmount} ج.م`,
      }));

    return [...missionStops, ...deliveryStops];
  }, [missions, deliveries, origin.lat, origin.lng]);

  // Stops sent to Route.computeRoutes (focused single destination OR all active pending stops)
  const routingStops = useMemo(() => {
    const pending = allStops.filter((s) => !s.done);
    if (activeTargetId) {
      const focused = allStops.find((s) => s.id === activeTargetId);
      if (focused) return [focused];
    }
    return pending;
  }, [allStops, activeTargetId]);

  const activeDestination = routingStops[0] ?? null;

  const directDistanceToNext = useMemo(() => {
    if (!activeDestination) return null;
    return Math.round(haversineMeters(origin, { lat: activeDestination.lat, lng: activeDestination.lng }));
  }, [origin, activeDestination]);

  // Arabic Web Speech turn-by-turn voice alerts
  useEffect(() => {
    if (!voiceEnabled || !routeMetrics?.nextInstruction || !('speechSynthesis' in window)) return;
    if (lastSpokenRef.current === routeMetrics.nextInstruction) return;
    lastSpokenRef.current = routeMetrics.nextInstruction;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(routeMetrics.nextInstruction);
      utter.lang = 'ar-EG';
      utter.rate = 1.02;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech synthesis restrictions
    }
  }, [voiceEnabled, routeMetrics?.nextInstruction]);

  const externalNavHref = useMemo(() => {
    if (!activeDestination) return null;
    const params = new URLSearchParams({
      api: '1',
      origin: `${origin.lat},${origin.lng}`,
      destination: `${activeDestination.lat},${activeDestination.lng}`,
      travelmode: 'driving',
    });
    return `https://www.google.com/maps/dir/?${params.toString()}`;
  }, [origin.lat, origin.lng, activeDestination]);

  return (
    <div className="rounded-2xl border border-amber-500/30 overflow-hidden shadow-xl bg-black text-right">
      {/* Header + Live GPS Controls */}
      <div className="bg-zinc-950 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs border-b border-zinc-800">
        <div className="flex items-center gap-2">
          <Compass className={`h-4 w-4 ${isGpsTracking ? 'text-emerald-400 animate-spin' : 'text-amber-400'}`} />
          <div>
            <span className="font-black text-white block">ملاحة خط السير GPS الحية</span>
            <span className="text-[10px] text-zinc-400">
              {isGpsTracking && liveGps
                ? `إشارة GPS نشطة · دقة ±${liveGps.accuracy}م · سرعة ${liveGps.speedKmh} كم/س`
                : 'بث الموقع والملاحة المرورية عبر خرائط جوجل'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {onToggleGps && (
            <button
              type="button"
              onClick={onToggleGps}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black border transition flex items-center gap-1 ${
                isGpsTracking
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-gradient-to-r from-amber-500 to-yellow-500 border-amber-400 text-black'
              }`}
            >
              <LocateFixed className="h-3.5 w-3.5" />
              <span>{isGpsTracking ? 'GPS يعمل 🟢 (إيقاف)' : 'تفعيل GPS الحي'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setVoiceEnabled((v) => !v)}
            title="التوجيه الصوتي"
            className={`p-1.5 rounded-xl border text-xs transition ${
              voiceEnabled
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                : 'bg-black border-zinc-800 text-zinc-400 hover:text-white'
            }`}
          >
            {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* GPS Permission/Status Error */}
      {gpsError && (
        <div className="bg-red-500/15 border-b border-red-500/30 px-3 py-1.5 text-[11px] text-red-200 font-bold">
          {gpsError}
        </div>
      )}

      {/* Turn-by-Turn Navigation HUD */}
      {routeMetrics && activeDestination && (
        <div className="bg-gradient-to-l from-amber-500/15 via-zinc-950 to-black border-b border-amber-500/30 px-3 py-2.5 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-amber-500 text-black font-black text-base flex items-center justify-center shrink-0 shadow">
                {getManeuverArrow(routeMetrics.nextManeuver)}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-white leading-snug truncate">
                  {routeMetrics.nextInstruction}
                </div>
                <div className="text-[10px] text-amber-300 font-semibold flex flex-wrap items-center gap-2 mt-0.5">
                  <span>الوجهة: {activeDestination.title}</span>
                  {routeMetrics.nextStepDistance && (
                    <span className="font-mono">· {routeMetrics.nextStepDistance}</span>
                  )}
                  {directDistanceToNext !== null && directDistanceToNext <= 120 && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-300 font-black">
                      وصلت لمحيط الوجهة 🎯
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="text-left shrink-0 font-mono">
              <div className="text-xs font-black text-amber-400">
                {formatDurationArabic(routeMetrics.durationMillis)}
              </div>
              <div className="text-[10px] text-zinc-400">
                {formatDistanceArabic(routeMetrics.distanceMeters)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-800/70 text-[10px]">
            <div className="flex items-center gap-1.5">
              {routingStops.length > 2 && !activeTargetId && (
                <button
                  type="button"
                  onClick={() => setOptimizeOrder((o) => !o)}
                  className={`px-2 py-1 rounded-lg border font-bold flex items-center gap-1 ${
                    optimizeOrder
                      ? 'bg-amber-500 text-black border-amber-400'
                      : 'bg-zinc-900 text-amber-300 border-zinc-700'
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{optimizeOrder ? 'خط السير مُحسّن ✓' : 'ترتيب أسرع مسار'}</span>
                </button>
              )}
              {routeMetrics.steps.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowStepsDrawer((s) => !s)}
                  className="px-2 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-200 font-bold"
                >
                  {showStepsDrawer ? 'إخفاء الخطوات ▲' : `خطوات الطريق (${routeMetrics.steps.length}) ▼`}
                </button>
              )}
              {activeTargetId && onSelectTarget && (
                <button
                  type="button"
                  onClick={() => onSelectTarget(null)}
                  className="px-2 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-300 font-bold"
                >
                  عرض كل المسار
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {safeHttpUrl(activeDestination.locationUrl) && (
                <a
                  href={safeHttpUrl(activeDestination.locationUrl)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold hover:bg-emerald-500/25"
                >
                  <ExternalLink className="h-3 w-3" />
                  <span>لينك اللوكيشن</span>
                </a>
              )}
              {externalNavHref && (
                <a
                  href={externalNavHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold hover:bg-amber-500/25"
                >
                  <ExternalLink className="h-3 w-3" />
                  <span>خرائط جوجل</span>
                </a>
              )}
            </div>
          </div>

          {showStepsDrawer && routeMetrics.steps.length > 0 && (
            <div className="max-h-32 overflow-y-auto bg-black/90 rounded-xl border border-zinc-800 p-2 space-y-1">
              {routeMetrics.steps.map((st, idx) => (
                <div
                  key={`${idx}-${st.instruction.slice(0, 12)}`}
                  className="flex items-center justify-between gap-2 text-[11px] border-b border-zinc-900 last:border-b-0 pb-1 last:pb-0"
                >
                  <div className="flex items-center gap-1.5 text-zinc-200 min-w-0">
                    <span>{getManeuverArrow(st.maneuver)}</span>
                    <span className="truncate">{st.instruction}</span>
                  </div>
                  <span className="font-mono text-[10px] text-amber-300 shrink-0">{st.distanceText}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {routingError && (
        <div className="bg-amber-500/10 border-b border-amber-500/30 px-3 py-1.5 text-[11px] text-amber-300">
          {routingError}
        </div>
      )}

      {/* Google Map Canvas */}
      {!hasApiKey ? (
        <div className={`${heightClass} w-full bg-zinc-950 flex flex-col items-center justify-center p-4 text-center gap-2`}>
          <RouteIcon className="h-7 w-7 text-amber-400" />
          <p className="text-xs font-bold text-white">خدمة خرائط جوجل غير مفعلة بمفتاح API بعد</p>
          <p className="text-[11px] text-zinc-400">
            الإحداثيات الحالية: <span className="font-mono text-amber-300">{origin.lat.toFixed(5)}, {origin.lng.toFixed(5)}</span>
          </p>
        </div>
      ) : (
        <div className={`${heightClass} w-full relative bg-zinc-950`}>
          <GoogleMap
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            defaultCenter={origin}
            defaultZoom={13}
            gestureHandling={compact ? 'cooperative' : 'greedy'}
            disableDefaultUI={compact}
            className="w-full h-full"
          >
            <RouteOverlayController
              origin={origin}
              stops={routingStops}
              optimizeOrder={optimizeOrder}
              onRouteComputed={setRouteMetrics}
              onRoutingError={setRoutingError}
            />

            {/* Courier Live Vehicle Marker */}
            <AdvancedMarker position={origin} title={courierName} zIndex={50}>
              <div className="relative flex flex-col items-center">
                <div
                  className={`h-8 w-8 rounded-full border-2 flex items-center justify-center text-sm shadow-lg ${
                    isGpsTracking
                      ? 'bg-emerald-400 border-black text-black ring-4 ring-emerald-400/30'
                      : 'bg-amber-400 border-black text-black ring-4 ring-amber-400/25'
                  }`}
                >
                  🚚
                </div>
                {liveGps && isGpsTracking && (
                  <span className="mt-0.5 px-1.5 py-0.5 rounded bg-black/90 border border-emerald-500/60 text-[9px] font-mono font-bold text-emerald-300 whitespace-nowrap">
                    {liveGps.speedKmh} كم/س
                  </span>
                )}
              </div>
            </AdvancedMarker>

            {/* Stop Markers */}
            {allStops.map((stop, idx) => {
              const isFocused = activeTargetId === stop.id;
              return (
                <AdvancedMarker
                  key={stop.id}
                  position={{ lat: stop.lat, lng: stop.lng }}
                  title={`${stop.code} - ${stop.title}`}
                  onClick={() => {
                    setSelectedStopInfo(stop);
                    onSelectTarget?.(stop.id);
                  }}
                >
                  <Pin
                    background={stop.done ? '#10b981' : isFocused ? '#f59e0b' : '#18181b'}
                    borderColor={stop.done ? '#34d399' : '#fbbf24'}
                    glyphColor={stop.done ? '#052e16' : isFocused ? '#000000' : '#fbbf24'}
                    glyphText={String(idx + 1)}
                  />
                </AdvancedMarker>
              );
            })}

            {selectedStopInfo && (
              <InfoWindow
                position={{ lat: selectedStopInfo.lat, lng: selectedStopInfo.lng }}
                onCloseClick={() => setSelectedStopInfo(null)}
              >
                <div dir="rtl" className="text-right text-zinc-900 space-y-1 min-w-[170px] p-0.5">
                  <div className="font-mono text-[11px] font-black text-amber-700">
                    {selectedStopInfo.code} · {selectedStopInfo.kind === 'delivery' ? 'تسليم' : 'بيك أب'}
                  </div>
                  <div className="font-bold text-xs">{selectedStopInfo.title}</div>
                  <div className="text-[11px] text-zinc-600">{selectedStopInfo.address}</div>
                  <div className="text-[11px] font-semibold text-emerald-700">{selectedStopInfo.meta}</div>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>

          {/* Bottom Floating Coordinates Pill */}
          <div className="absolute bottom-2 left-2 z-10 pointer-events-none bg-black/85 border border-zinc-800 rounded-lg px-2 py-1 text-[10px] font-mono text-zinc-300 flex items-center gap-1.5">
            <Navigation className="h-3 w-3 text-amber-400" />
            <span>
              {origin.lat.toFixed(4)}, {origin.lng.toFixed(4)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
