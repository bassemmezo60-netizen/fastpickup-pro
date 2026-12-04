import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import { usePickup } from '../../context/PickupContext';
import { Courier, PickupTask, Merchant } from '../../types';
import { COVERAGE_ZONES } from '../../data/mockData';
import {
  MapPin,
  Truck,
  Building2,
  Radio,
  Phone,
  ExternalLink,
  RotateCcw
} from 'lucide-react';

const ZONE_CENTER_COORDS: Record<string, [number, number]> = {
  'مدينة نصر ومصر الجديدة': [30.0566, 31.3361],
  'المعادي والمقطم': [29.9585, 31.2764],
  'الدقي والمهندسين والزمالك': [30.0382, 31.2114],
  'القاهرة الجديدة والتجمع': [30.0131, 31.4289],
  'الجيزة والهرم وأكتوبر': [29.9984, 31.1712],
  'وسط البلد وشبرا': [30.0444, 31.2357],
  'الشروق وبدر والعبور': [30.1420, 31.6210],
  'حلوان و15 مايو': [29.8415, 31.3012]
};

const HUB_COORDS: [number, number] = [30.0444, 31.2357];

export const CourierRadarMap: React.FC = () => {
  const { couriers, pickups, merchants, setSelectedCourierId, setActiveRole } = usePickup();
  const [selectedEntity, setSelectedEntity] = useState<{
    type: 'courier' | 'merchant' | 'hub';
    data: Courier | Merchant | null;
    activeTask?: PickupTask | null;
  } | null>(null);

  const [activeZoneFilter, setActiveZoneFilter] = useState<string>('all');

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layersRef = useRef<L.LayerGroup | null>(null);

  const activePickups = pickups.filter(
    (p) => p.status === 'on_way' || p.status === 'arrived' || p.status === 'counting' || p.status === 'assigned'
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: HUB_COORDS,
      zoom: 11,
      zoomControl: false,
      attributionControl: false
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      maxZoom: 19,
      subdomains: 'abcd'
    }).addTo(map);

    L.control.zoom({ position: 'topleft' }).addTo(map);

    layersRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    setTimeout(() => map.invalidateSize(), 200);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layersRef.current = null;
    };
  }, []);

  // Render markers and route lines
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layers = layersRef.current;
    if (!map || !layers) return;

    layers.clearLayers();
    const boundsPoints: [number, number][] = [HUB_COORDS];

    // 1. Company Hub Marker
    const hubIcon = L.divIcon({
      className: 'custom-hub-marker',
      html: `
        <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;">
          <div style="width:36px;height:36px;border-radius:12px;background:#f59e0b;color:#0f172a;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:16px;border:2px solid #fff;box-shadow:0 6px 16px rgba(245,158,11,0.45);">🏬</div>
          <div style="margin-top:2px;white-space:nowrap;background:rgba(15,23,42,0.92);color:#fcd34d;font-size:10px;font-weight:700;padding:1px 6px;border-radius:6px;border:1px solid rgba(245,158,11,0.4);">المقر الرئيسي</div>
        </div>
      `,
      iconSize: [40, 48],
      iconAnchor: [20, 24]
    });

    const hubMarker = L.marker(HUB_COORDS, { icon: hubIcon }).addTo(layers);
    hubMarker.on('click', () => setSelectedEntity({ type: 'hub', data: null }));

    // 2. Merchant Pinned Locations
    merchants.forEach((merchant, idx) => {
      if (activeZoneFilter !== 'all' && merchant.zone !== activeZoneFilter) return;

      const fallback = ZONE_CENTER_COORDS[merchant.zone] || HUB_COORDS;
      const mLat = merchant.lat ?? fallback[0] + ((idx % 3) - 1) * 0.004;
      const mLng = merchant.lng ?? fallback[1] + ((idx % 2 === 0 ? 1 : -1) * 0.005);
      boundsPoints.push([mLat, mLng]);

      const merchantTask = pickups.find(
        (p) => p.merchantId === merchant.id && p.status !== 'delivered_to_hub' && p.status !== 'cancelled'
      );

      const isUrgent = merchantTask?.priority === 'urgent';
      const isCollected = merchantTask?.status === 'picked_up';
      const pinColor = isCollected ? '#10b981' : isUrgent ? '#e11d48' : '#06b6d4';

      const merchantIcon = L.divIcon({
        className: 'custom-merchant-radar-pin',
        html: `
          <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;">
            <div style="width:28px;height:28px;border-radius:10px;background:${pinColor};color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800;border:2px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.45);">🏪</div>
            <div style="margin-top:2px;white-space:nowrap;background:rgba(2,6,23,0.92);color:#e2e8f0;font-size:9px;font-weight:700;padding:1px 5px;border-radius:5px;border:1px solid #334155;">${merchant.storeName.slice(0, 16)}</div>
          </div>
        `,
        iconSize: [32, 42],
        iconAnchor: [16, 20]
      });

      const marker = L.marker([mLat, mLng], { icon: merchantIcon }).addTo(layers);
      marker.on('click', () => {
        setSelectedEntity({ type: 'merchant', data: merchant, activeTask: merchantTask || null });
      });
    });

    // 3. Couriers Markers
    couriers.forEach((courier, idx) => {
      if (activeZoneFilter !== 'all' && courier.zone !== activeZoneFilter) return;

      const fallback = ZONE_CENTER_COORDS[courier.zone] || HUB_COORDS;
      const cLat = courier.lat ?? fallback[0] + (idx % 2 === 0 ? 0.006 : -0.006);
      const cLng = courier.lng ?? fallback[1] + (idx % 2 === 0 ? -0.006 : 0.006);
      boundsPoints.push([cLat, cLng]);

      const activeTask = pickups.find(
        (p) =>
          p.courierId === courier.id &&
          (p.status === 'assigned' || p.status === 'on_way' || p.status === 'arrived' || p.status === 'counting')
      );

      const borderColor = activeTask ? '#f59e0b' : '#10b981';

      const courierIcon = L.divIcon({
        className: 'custom-courier-radar-pin',
        html: `
          <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;">
            <div style="width:34px;height:34px;border-radius:50%;background:#0f172a;border:2.5px solid ${borderColor};display:flex;align-items:center;justify-content:center;color:#fff;font-size:15px;box-shadow:0 4px 14px rgba(6,182,212,0.45);">🚚</div>
            <div style="margin-top:2px;white-space:nowrap;background:#0f172a;color:#fff;font-size:10px;font-weight:700;padding:1px 6px;border-radius:6px;border:1px solid ${borderColor};">${courier.name.split(' ').slice(0, 2).join(' ')}</div>
          </div>
        `,
        iconSize: [36, 48],
        iconAnchor: [18, 22]
      });

      const marker = L.marker([cLat, cLng], { icon: courierIcon }).addTo(layers);
      marker.on('click', () => {
        setSelectedEntity({ type: 'courier', data: courier, activeTask: activeTask || null });
      });
    });

    // 4. Route Polylines connecting couriers and active merchants
    activePickups.forEach((task) => {
      if (!task.courier) return;
      if (activeZoneFilter !== 'all' && task.merchant.zone !== activeZoneFilter && task.courier.zone !== activeZoneFilter) {
        return;
      }
      const cFallback = ZONE_CENTER_COORDS[task.courier.zone] || HUB_COORDS;
      const mFallback = ZONE_CENTER_COORDS[task.merchant.zone] || HUB_COORDS;

      const cLat = task.courier.lat ?? cFallback[0];
      const cLng = task.courier.lng ?? cFallback[1];
      const mLat = task.merchant.lat ?? mFallback[0];
      const mLng = task.merchant.lng ?? mFallback[1];

      L.polyline(
        [
          [cLat, cLng],
          [mLat, mLng]
        ],
        {
          color: task.status === 'on_way' ? '#0284c7' : '#9333ea',
          weight: 3,
          dashArray: '6, 6',
          opacity: 0.85
        }
      ).addTo(layers);
    });

    if (boundsPoints.length > 1) {
      try {
        map.fitBounds(L.latLngBounds(boundsPoints), { padding: [35, 35], maxZoom: 13 });
      } catch {
        // ignore bounds error
      }
    }
  }, [couriers, merchants, pickups, activeZoneFilter]);

  const handleResetView = () => {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.setView(HUB_COORDS, 11, { animate: true });
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col">
      {/* Top Map Toolbar */}
      <div className="p-4 border-b border-slate-800 bg-slate-950/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center border border-cyan-500/40">
            <Radio className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-white">
              خريطة الرادار التفاعلية للمناديب ومواقع التجار المثبتة
            </h3>
            <p className="text-xs text-slate-400">
              اضغط على أي تاجر أو مندوب على الخريطة لعرض تفاصيله وموقعه المباشر وخط سيره
            </p>
          </div>
        </div>

        {/* Zone Filter + Reset */}
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400">تصفية المنطقة:</span>
          <select
            value={activeZoneFilter}
            onChange={(e) => setActiveZoneFilter(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200 text-xs outline-none focus:border-cyan-500"
          >
            <option value="all">جميع المناطق ({merchants.length} تاجر)</option>
            {COVERAGE_ZONES.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleResetView}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
            title="إعادة توسيط الخريطة"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Real Leaflet Interactive Map */}
      <div className="relative w-full h-[460px] bg-slate-950 border-b border-slate-800">
        <div ref={mapContainerRef} className="w-full h-full z-0" />

        {/* Map Legend */}
        <div className="absolute bottom-3 right-3 z-20 bg-slate-950/90 backdrop-blur-sm p-2.5 rounded-xl border border-slate-800 text-[11px] space-y-1 text-slate-300 shadow-lg">
          <div className="flex items-center gap-2">
            <span>🚚</span>
            <span>مندوب على الأرض ({couriers.length})</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-500"></span>
            <span>تاجر مثبت على الخريطة ({merchants.length})</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
            <span>بيك أب عاجل</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>
            <span>المقر الرئيسي (هاب التوزيع)</span>
          </div>
        </div>
      </div>

      {/* Selected Entity Inspector Panel */}
      {selectedEntity && (
        <div className="p-4 bg-slate-950/90 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4">
          {selectedEntity.type === 'courier' && selectedEntity.data && (
            <div className="flex flex-wrap items-center justify-between gap-3 w-full">
              <div className="flex items-center gap-3">
                <img
                  src={(selectedEntity.data as Courier).avatar}
                  alt={(selectedEntity.data as Courier).name}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-xl object-cover ring-2 ring-cyan-500"
                />
                <div>
                  <div className="flex items-center gap-2 text-xs">
                    <h4 className="font-bold text-sm text-white">{(selectedEntity.data as Courier).name}</h4>
                    <span className="font-mono text-cyan-400">{(selectedEntity.data as Courier).code}</span>
                    <span className="text-slate-400">•</span>
                    <span className="text-emerald-300">{(selectedEntity.data as Courier).vehiclePlate}</span>
                  </div>
                  <p className="text-xs text-slate-400">
                    قطاع التغطية: {(selectedEntity.data as Courier).zone} • الموقع الحالي:{' '}
                    {(selectedEntity.data as Courier).currentLocationName}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={`tel:${(selectedEntity.data as Courier).phone}`}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs border border-slate-700 transition"
                >
                  <Phone className="w-3.5 h-3.5 text-emerald-400" />
                  <span>اتصال</span>
                </a>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedCourierId((selectedEntity.data as Courier).id);
                    setActiveRole('courier');
                  }}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>عرض هاتفه كـ مندوب</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedEntity(null)}
                  className="text-xs text-slate-500 hover:text-white px-2"
                >
                  إغلاق
                </button>
              </div>
            </div>
          )}

          {selectedEntity.type === 'merchant' && selectedEntity.data && (
            <div className="flex flex-wrap items-center justify-between gap-3 w-full">
              <div>
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-cyan-400" />
                  <h4 className="font-bold text-sm text-white">
                    {(selectedEntity.data as Merchant).storeName}
                  </h4>
                  <span className="text-xs text-slate-400">
                    ({(selectedEntity.data as Merchant).name})
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  العنوان: {(selectedEntity.data as Merchant).address} — {(selectedEntity.data as Merchant).zone}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={`https://www.google.com/maps?q=${(selectedEntity.data as Merchant).lat || 30.0566},${(selectedEntity.data as Merchant).lng || 31.3361}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs border border-slate-700 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>فتح في خرائط جوجل</span>
                </a>
                <a
                  href={`tel:${(selectedEntity.data as Merchant).phone}`}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs border border-slate-700 transition"
                >
                  <Phone className="w-3.5 h-3.5 text-emerald-400" />
                  <span>اتصال بالتاجر</span>
                </a>
                <button
                  type="button"
                  onClick={() => setSelectedEntity(null)}
                  className="text-xs text-slate-500 hover:text-white px-2"
                >
                  إغلاق
                </button>
              </div>
            </div>
          )}

          {selectedEntity.type === 'hub' && (
            <div className="flex items-center justify-between w-full text-xs">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-amber-400" />
                <span className="font-bold text-white text-sm">مقر الشركة والمخزن الرئيسي (Hub)</span>
                <span className="text-slate-400">
                  - نقطة تجميع وتفريغ شحنات البيك أب المسحوبة من المناديب
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntity(null)}
                className="text-slate-500 hover:text-white"
              >
                إغلاق
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
