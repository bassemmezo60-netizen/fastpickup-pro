import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import { usePickup } from '../../context/PickupContext';
import { Merchant } from '../../types';
import { COVERAGE_ZONES } from '../../data/mockData';
import { X, Store, MapPin, Phone, Check, Navigation, Crosshair, Search, Edit3 } from 'lucide-react';

interface MerchantModalProps {
  onClose: () => void;
  initialMerchant?: Merchant | null;
}

const ZONE_PRESETS: Record<string, { lat: number; lng: number; label: string }> = {
  'مدينة نصر ومصر الجديدة': { lat: 30.0566, lng: 31.3361, label: 'مدينة نصر' },
  'المعادي والمقطم': { lat: 29.9585, lng: 31.2764, label: 'المعادي' },
  'الدقي والمهندسين والزمالك': { lat: 30.0382, lng: 31.2114, label: 'المهندسين والدقي' },
  'القاهرة الجديدة والتجمع': { lat: 30.0131, lng: 31.4289, label: 'التجمع الخامس' },
  'الجيزة والهرم وأكتوبر': { lat: 29.9984, lng: 31.1712, label: 'فيصل والهرم' },
  'وسط البلد وشبرا': { lat: 30.0444, lng: 31.2357, label: 'وسط البلد' },
  'الشروق وبدر والعبور': { lat: 30.1420, lng: 31.6210, label: 'الشروق' },
  'حلوان و15 مايو': { lat: 29.8415, lng: 31.3012, label: 'حلوان' }
};

export const MerchantModal: React.FC<MerchantModalProps> = ({ onClose, initialMerchant }) => {
  const { addMerchant, updateMerchant, playAudioBeep } = usePickup();
  const isEditing = Boolean(initialMerchant);

  const [storeName, setStoreName] = useState(initialMerchant?.storeName || '');
  const [contactName, setContactName] = useState(initialMerchant?.name || '');
  const [phone, setPhone] = useState(initialMerchant?.phone || '');
  const [altPhone, setAltPhone] = useState(initialMerchant?.altPhone || '');
  const [zone, setZone] = useState(initialMerchant?.zone || COVERAGE_ZONES[0]);
  const [address, setAddress] = useState(initialMerchant?.address || '');
  const [landmark, setLandmark] = useState(initialMerchant?.landmark || '');
  const [category, setCategory] = useState(initialMerchant?.category || 'ملابس وأزياء أونلاين');
  const [notes, setNotes] = useState(initialMerchant?.notes || '');

  // Pinned Map GPS Coordinates
  const [pinnedLat, setPinnedLat] = useState<number>(initialMerchant?.lat || 30.0566);
  const [pinnedLng, setPinnedLng] = useState<number>(initialMerchant?.lng || 31.3361);
  const [isLocating, setIsLocating] = useState(false);

  // Leaflet references
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  // Initialize or update Leaflet map for location pinning
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [pinnedLat, pinnedLng],
        zoom: 14,
        zoomControl: false,
        attributionControl: false
      });

      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        maxZoom: 19,
        subdomains: 'abcd'
      }).addTo(map);

      L.control.zoom({ position: 'topleft' }).addTo(map);

      // Create Custom Draggable Marker
      const customIcon = L.divIcon({
        className: 'custom-merchant-pin',
        html: `
          <div style="position: relative; display: flex; flex-direction: column; align-items: center; cursor: pointer;">
            <div style="background: #06b6d4; color: #fff; width: 34px; height: 34px; border-radius: 50% 50% 50% 0; transform: rotate(-45deg); display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(6,182,212,0.6); border: 2.5px solid #fff;">
              <span style="transform: rotate(45deg); font-size: 16px;">📍</span>
            </div>
            <div style="width: 10px; height: 4px; background: rgba(0,0,0,0.3); border-radius: 50%; margin-top: 2px;"></div>
          </div>
        `,
        iconSize: [34, 40],
        iconAnchor: [17, 38]
      });

      const marker = L.marker([pinnedLat, pinnedLng], {
        icon: customIcon,
        draggable: true
      }).addTo(map);

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        setPinnedLat(Number(pos.lat.toFixed(5)));
        setPinnedLng(Number(pos.lng.toFixed(5)));
      });

      // Map click moves marker
      map.on('click', (e: L.LeafletMouseEvent) => {
        const { lat, lng } = e.latlng;
        marker.setLatLng([lat, lng]);
        setPinnedLat(Number(lat.toFixed(5)));
        setPinnedLng(Number(lng.toFixed(5)));
      });

      mapInstanceRef.current = map;
      markerRef.current = marker;

      // Ensure proper sizing
      setTimeout(() => {
        map.invalidateSize();
      }, 250);
    } else {
      if (markerRef.current) {
        markerRef.current.setLatLng([pinnedLat, pinnedLng]);
      }
    }

    return () => {
      // Keep instance until unmount
    };
  }, []);

  // Update map when zone changes
  const handleZoneChange = (newZone: string) => {
    setZone(newZone);
    const preset = ZONE_PRESETS[newZone];
    if (preset && mapInstanceRef.current && markerRef.current) {
      setPinnedLat(preset.lat);
      setPinnedLng(preset.lng);
      markerRef.current.setLatLng([preset.lat, preset.lng]);
      mapInstanceRef.current.setView([preset.lat, preset.lng], 14, { animate: true });
    }
  };

  // Locate current position
  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      alert('خدمة تحديد الموقع غير مدعومة في متصفحك');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const { latitude, longitude } = pos.coords;
        const newLat = Number(latitude.toFixed(5));
        const newLng = Number(longitude.toFixed(5));
        setPinnedLat(newLat);
        setPinnedLng(newLng);
        if (mapInstanceRef.current && markerRef.current) {
          markerRef.current.setLatLng([newLat, newLng]);
          mapInstanceRef.current.setView([newLat, newLng], 16, { animate: true });
        }
        playAudioBeep('success');
      },
      (err) => {
        setIsLocating(false);
        console.warn('Geolocation err:', err);
        alert('تعذر جلب موقعك الحالي، يمكنك النقر مباشرة على الخريطة لتثبيت الموقع.');
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeName.trim() || !address.trim() || !phone.trim()) {
      alert('يرجى ملء اسم المتجر، رقم الهاتف، والعنوان بالتفصيل');
      return;
    }

    if (isEditing && initialMerchant) {
      updateMerchant(initialMerchant.id, {
        name: contactName || storeName,
        storeName,
        phone,
        altPhone: altPhone || undefined,
        city: 'القاهرة',
        zone,
        address,
        landmark: landmark || undefined,
        category,
        notes: notes || undefined,
        lat: pinnedLat,
        lng: pinnedLng
      });
    } else {
      addMerchant({
        name: contactName || storeName,
        storeName,
        phone,
        altPhone: altPhone || undefined,
        city: 'القاهرة',
        zone,
        address,
        landmark: landmark || undefined,
        category,
        notes: notes || undefined,
        lat: pinnedLat,
        lng: pinnedLng
      });
    }

    playAudioBeep('success');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/70">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center border border-cyan-500/40">
              {isEditing ? <Edit3 className="w-5 h-5" /> : <Store className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="font-bold text-base text-white">
                {isEditing ? `تعديل بيانات التاجر: ${initialMerchant?.storeName}` : 'إضافة تاجر جديد وتثبيت موقعه على الخريطة'}
              </h3>
              <p className="text-xs text-slate-400">
                تسجيل بيانات المتجر وتحديد موقعه الدقيق على الخريطة ليراه المناديب مباشرة
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-4 flex-1">
          {/* Store & Owner Names */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-slate-300 font-medium">اسم المتجر / البراند *</label>
              <input
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="مثال: لافندر فاشن ستور"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-cyan-500"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-slate-300 font-medium">اسم صاحب المتجر / المسؤول</label>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="أ/ حسام علي"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          {/* Contact Phones */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-slate-300 font-medium">رقم الهاتف الأساسي *</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01012345678"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-cyan-500"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-slate-300 font-medium">رقم هاتف إضافي / أرضي</label>
              <input
                type="tel"
                value={altPhone}
                onChange={(e) => setAltPhone(e.target.value)}
                placeholder="01155443322"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          {/* Zone & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-slate-300 font-medium">منطقة التغطية *</label>
              <select
                value={zone}
                onChange={(e) => handleZoneChange(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-cyan-500"
              >
                {COVERAGE_ZONES.map((z) => (
                  <option key={z} value={z} className="bg-slate-900">
                    {z}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-slate-300 font-medium">نوع المنتجات</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="ملابس، إلكترونيات، مستحضرات..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          {/* Address & Landmark */}
          <div className="space-y-1">
            <label className="text-xs text-slate-300 font-medium">العنوان التفصيلي *</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="الشارع، رقم العمارة، رقم الشقة أو المحل"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-cyan-500"
              required
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs text-slate-300 font-medium">علامة مميزة (Landmark)</label>
            <input
              type="text"
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
              placeholder="بجوار صيدلية أو بنك أو محطة مترو"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-cyan-500"
            />
          </div>

          {/* INTERACTIVE MAP PINNING SECTION */}
          <div className="p-4 rounded-xl bg-slate-950 border border-cyan-800/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-cyan-400 text-xs font-bold">
                <MapPin className="w-4 h-4" />
                <span>تثبيت موقع التاجر على الخريطة (GPS Location Pinning):</span>
              </div>
              <button
                type="button"
                onClick={handleGetLocation}
                disabled={isLocating}
                className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-cyan-950 hover:bg-cyan-900 border border-cyan-700/60 text-cyan-300 text-xs font-semibold transition"
              >
                <Crosshair className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`} />
                <span>{isLocating ? 'جاري التحديد...' : 'موقعي الحالي'}</span>
              </button>
            </div>

            <p className="text-[11px] text-slate-400">
              انقر على الخريطة أو اسحب العلامة (📍) لتحديد مكان مقر التاجر بالضبط. سيتمكن المندوب من فتح الملاحة إليه بضغطة زر.
            </p>

            {/* Map Container */}
            <div className="relative w-full h-56 rounded-xl overflow-hidden border border-slate-700/80 shadow-inner">
              <div ref={mapContainerRef} className="w-full h-full z-0" />

              {/* Coordinates Pill on map */}
              <div className="absolute bottom-2 left-2 z-10 bg-slate-950/90 backdrop-blur-md px-3 py-1.5 rounded-lg border border-slate-700 text-[11px] font-mono text-cyan-300 shadow-lg">
                📍 إحداثيات: {pinnedLat}, {pinnedLng}
              </div>
            </div>

            {/* Fast Presets */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] text-slate-400">انتقال سريع للمنطقة:</span>
              {Object.entries(ZONE_PRESETS).slice(0, 5).map(([key, item]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setPinnedLat(item.lat);
                    setPinnedLng(item.lng);
                    if (mapInstanceRef.current && markerRef.current) {
                      markerRef.current.setLatLng([item.lat, item.lng]);
                      mapInstanceRef.current.setView([item.lat, item.lng], 14, { animate: true });
                    }
                  }}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] border border-slate-700 transition"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-slate-300 font-medium">ملاحظات دائمة للتاجر</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مواعيد الاستلام المفضلة، تعليمات التغليف..."
              rows={2}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-cyan-500 resize-none"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-medium border border-slate-700 transition"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold shadow-md transition"
            >
              {isEditing ? 'حفظ تعديلات التاجر' : 'حفظ بيانات التاجر والموقع'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
