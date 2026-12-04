import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Courier, PickupTask } from '../../types';
import {
  Navigation,
  Compass,
  MapPin,
  Truck,
  RotateCcw,
  Maximize2,
  Minimize2,
  ExternalLink,
  Layers,
  ChevronDown,
  ChevronUp,
  Clock,
  Phone
} from 'lucide-react';

interface CourierRouteMapProps {
  courier: Courier;
  tasks: PickupTask[];
  onSelectTask?: (task: PickupTask) => void;
  onStartTrip?: (task: PickupTask) => void;
}

export const CourierRouteMap: React.FC<CourierRouteMapProps> = ({
  courier,
  tasks,
  onSelectTask,
  onStartTrip
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);

  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [selectedTaskOnMap, setSelectedTaskOnMap] = useState<PickupTask | null>(null);

  // Active stops that have not been delivered to hub yet
  const activeStops = tasks.filter(
    (t) => t.status !== 'delivered_to_hub' && t.status !== 'cancelled'
  );

  // Courier position
  const courierLat = courier.lat || 30.0570;
  const courierLng = courier.lng || 31.3410;

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    // Create Leaflet Map instance
    const map = L.map(mapContainerRef.current, {
      center: [courierLat, courierLng],
      zoom: 13,
      zoomControl: false,
      attributionControl: false
    });

    // Add CartoDB Dark Matter or OpenStreetMap tile layer for pristine high-contrast modern logistics appearance
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      maxZoom: 19,
      subdomains: 'abcd'
    }).addTo(map);

    // Zoom controls at top-left
    L.control.zoom({ position: 'topleft' }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Update Markers & Polyline whenever tasks or courier change
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !markersLayerRef.current || !routeLayerRef.current) return;

    markersLayerRef.current.clearLayers();
    routeLayerRef.current.clearLayers();

    const points: [number, number][] = [];

    // 1. Add Courier Marker
    points.push([courierLat, courierLng]);

    const courierIconHtml = `
      <div class="relative flex items-center justify-center">
        <div class="absolute -inset-3 rounded-full bg-cyan-500/30 animate-ping"></div>
        <div class="w-10 h-10 rounded-full bg-slate-900 border-2 border-cyan-400 shadow-xl overflow-hidden flex items-center justify-center ring-2 ring-cyan-500/50">
          <img src="${courier.avatar}" alt="${courier.name}" class="w-full h-full object-cover" />
        </div>
        <div class="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 rounded-full border-2 border-slate-900 flex items-center justify-center text-[8px] text-white font-bold">
          ✓
        </div>
      </div>
    `;

    const courierIcon = L.divIcon({
      html: courierIconHtml,
      className: 'custom-courier-marker',
      iconSize: [40, 40],
      iconAnchor: [20, 20],
      popupAnchor: [0, -22]
    });

    const courierMarker = L.marker([courierLat, courierLng], { icon: courierIcon }).addTo(
      markersLayerRef.current
    );

    courierMarker.bindPopup(`
      <div class="text-right p-1 text-slate-100" dir="rtl">
        <div class="flex items-center gap-2 mb-1.5 pb-1 border-b border-slate-700">
          <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
          <span class="font-bold text-xs text-white">${courier.name}</span>
          <span class="font-mono text-[10px] text-cyan-300">(${courier.code})</span>
        </div>
        <p class="text-[11px] text-slate-300">المركبة: ${courier.vehiclePlate}</p>
        <p class="text-[10px] text-slate-400 mt-0.5">الموقع الحالي: ${courier.currentLocationName}</p>
      </div>
    `);

    // 2. Add Merchant Stops Markers
    activeStops.forEach((task, index) => {
      const stopNumber = index + 1;
      const mLat = task.merchant.lat || courierLat + (index + 1) * 0.008;
      const mLng = task.merchant.lng || courierLng + (index % 2 === 0 ? 0.012 : -0.012);

      points.push([mLat, mLng]);

      const isPickedUp = task.status === 'picked_up';
      const isEnRoute = task.status === 'on_way';
      const isArrived = task.status === 'arrived';

      const badgeColor = isPickedUp
        ? 'bg-emerald-600 border-emerald-400 text-white'
        : isEnRoute
        ? 'bg-blue-600 border-blue-400 text-white animate-pulse'
        : isArrived
        ? 'bg-purple-600 border-purple-400 text-white'
        : 'bg-amber-500 border-amber-300 text-slate-950 font-black';

      const merchantIconHtml = `
        <div class="relative flex flex-col items-center group cursor-pointer">
          <div class="w-8 h-8 rounded-xl ${badgeColor} border-2 shadow-xl flex items-center justify-center font-bold text-xs">
            ${isPickedUp ? '✓' : stopNumber}
          </div>
          <div class="w-2 h-2 rotate-45 ${badgeColor} -mt-1"></div>
          <div class="mt-0.5 whitespace-nowrap bg-slate-950/90 text-[10px] font-bold text-white px-1.5 py-0.5 rounded border border-slate-700 shadow">
            ${task.merchant.storeName.slice(0, 14)}
          </div>
        </div>
      `;

      const merchantIcon = L.divIcon({
        html: merchantIconHtml,
        className: 'custom-merchant-marker',
        iconSize: [36, 44],
        iconAnchor: [18, 40],
        popupAnchor: [0, -38]
      });

      const merchantMarker = L.marker([mLat, mLng], { icon: merchantIcon }).addTo(
        markersLayerRef.current!
      );

      merchantMarker.bindPopup(`
        <div class="text-right p-1.5 text-slate-100 min-w-[190px]" dir="rtl">
          <div class="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-700">
            <span class="font-mono text-[10px] text-cyan-300 font-bold">${task.code}</span>
            <span class="text-[10px] px-2 py-0.5 rounded-full font-bold ${
              isPickedUp ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
            }">
              ${isPickedUp ? 'تم الاستلام' : `محطة رقم #${stopNumber}`}
            </span>
          </div>
          <h4 class="font-bold text-xs text-white mb-0.5">${task.merchant.storeName}</h4>
          <p class="text-[11px] text-slate-300 mb-1">${task.merchant.address}</p>
          <div class="flex items-center justify-between text-[11px] text-slate-400 bg-slate-900 p-1.5 rounded-lg border border-slate-800 mb-2">
            <span>الطرود: <b class="text-cyan-300 font-mono">${task.expectedParcelsCount}</b></span>
            <a href="tel:${task.merchant.phone}" class="text-emerald-400 hover:underline">📞 اتصال</a>
          </div>
        </div>
      `);

      merchantMarker.on('click', () => {
        setSelectedTaskOnMap(task);
        if (onSelectTask) onSelectTask(task);
      });
    });

    // 3. Draw Route Polyline connecting Courier -> Stops
    if (points.length > 1) {
      // Background glow polyline
      L.polyline(points, {
        color: '#06b6d4',
        weight: 6,
        opacity: 0.3,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(routeLayerRef.current);

      // Foreground dashed active line
      L.polyline(points, {
        color: '#0284c7',
        weight: 3.5,
        opacity: 0.9,
        dashArray: '8, 6',
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(routeLayerRef.current);

      // Fit map bounds to view all route stops nicely
      try {
        const bounds = L.latLngBounds(points);
        map.fitBounds(bounds, { padding: [35, 35], maxZoom: 15 });
      } catch (err) {
        console.debug('Map bounds fit error:', err);
      }
    }
  }, [courierLat, courierLng, courier.avatar, courier.name, courier.code, courier.vehiclePlate, courier.currentLocationName, activeStops.length, tasks]);

  // Recenter map on courier
  const handleRecenterCourier = () => {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.flyTo([courierLat, courierLng], 14, {
      duration: 1
    });
  };

  // Fit all stops
  const handleFitAllStops = () => {
    if (!mapInstanceRef.current) return;
    const points: [number, number][] = [[courierLat, courierLng]];
    activeStops.forEach((t, i) => {
      const mLat = t.merchant.lat || courierLat + (i + 1) * 0.008;
      const mLng = t.merchant.lng || courierLng + (i % 2 === 0 ? 0.012 : -0.012);
      points.push([mLat, mLng]);
    });

    if (points.length > 0) {
      mapInstanceRef.current.fitBounds(L.latLngBounds(points), { padding: [35, 35] });
    }
  };

  const nextStop = activeStops.find((t) => t.status === 'assigned' || t.status === 'on_way' || t.status === 'arrived');

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl mb-3 flex flex-col transition-all">
      {/* Top Map Header & Controls */}
      <div className="px-3.5 py-2.5 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center border border-cyan-500/40">
            <Compass className="w-4 h-4 animate-spin-slow" />
          </div>
          <div>
            <h4 className="font-bold text-xs text-white flex items-center gap-1.5">
              <span>خريطة خط السير التفاعلية</span>
              <span className="text-[10px] font-mono text-cyan-400 bg-cyan-950 px-1.5 py-0.2 rounded border border-cyan-800">
                {activeStops.length} محطات سحب
              </span>
            </h4>
            <p className="text-[10px] text-slate-400">
              مسار تحرك الكابتن المباشر بين مقرات ومحلات التجار
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleRecenterCourier}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 transition"
            title="تركيز على موقعي"
          >
            <Navigation className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleFitAllStops}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
            title="عرض المسار بالكامل"
          >
            <Layers className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
            title={isExpanded ? 'تصغير الخريطة' : 'تكبير الخريطة'}
          >
            {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Map Leaflet Container */}
      <div className="relative w-full">
        <div
          ref={mapContainerRef}
          style={{ height: isExpanded ? '340px' : '220px' }}
          className="w-full transition-all duration-300 z-10"
        />

        {/* Overlay Navigation Pill to Next Stop */}
        {nextStop && (
          <div className="absolute bottom-2 left-2 right-2 z-20 bg-slate-950/90 backdrop-blur-md border border-cyan-500/40 p-2.5 rounded-xl shadow-2xl flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping shrink-0"></span>
              <div>
                <span className="text-[10px] text-cyan-300 font-bold block">
                  المحطة التالية: {nextStop.merchant.storeName}
                </span>
                <span className="text-[10px] text-slate-400 block truncate max-w-[200px]">
                  {nextStop.merchant.address}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href={
                  nextStop.merchant.lat && nextStop.merchant.lng
                    ? `https://www.google.com/maps/dir/?api=1&destination=${nextStop.merchant.lat},${nextStop.merchant.lng}`
                    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                        nextStop.merchant.address + ' ' + nextStop.merchant.city
                      )}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[11px] transition flex items-center gap-1 shadow"
              >
                <Navigation className="w-3 h-3" />
                <span>ملاحة GPS 🗺️</span>
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Next Stops Sequence Strip */}
      <div className="px-3 py-2 bg-slate-950 border-t border-slate-800 flex items-center gap-2 overflow-x-auto text-xs">
        <span className="text-[10px] text-slate-400 shrink-0 font-medium">خط سير الاستلام:</span>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="px-2 py-0.5 rounded bg-cyan-950 border border-cyan-800 text-cyan-300 text-[10px] font-bold">
            موقعك 📍
          </span>
          <span className="text-slate-600">→</span>
          {activeStops.map((task, idx) => (
            <React.Fragment key={task.id}>
              <button
                type="button"
                onClick={() => {
                  setSelectedTaskOnMap(task);
                  if (mapInstanceRef.current && task.merchant.lat && task.merchant.lng) {
                    mapInstanceRef.current.flyTo([task.merchant.lat, task.merchant.lng], 15);
                  }
                }}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition ${
                  task.status === 'picked_up'
                    ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
                    : task.status === 'on_way'
                    ? 'bg-blue-950/80 border-blue-600 text-blue-200'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                #{idx + 1} {task.merchant.storeName.slice(0, 10)}
              </button>
              {idx < activeStops.length - 1 && <span className="text-slate-600">→</span>}
            </React.Fragment>
          ))}
          <span className="text-slate-600">→</span>
          <span className="px-2 py-0.5 rounded bg-amber-950/60 border border-amber-800 text-amber-300 text-[10px] font-bold">
            مخزن الهاب 🏬
          </span>
        </div>
      </div>
    </div>
  );
};
