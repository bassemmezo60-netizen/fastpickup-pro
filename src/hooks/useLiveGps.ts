import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api.ts';

export interface GpsPosition {
  lat: number;
  lng: number;
  accuracy: number;
  speedKmh: number;
  heading: number | null;
  updatedAt: string;
}

export function haversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function computeBearing(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

interface UseLiveGpsOptions {
  token: string;
  canBroadcastServer?: boolean;
  targetCourierId?: string;
  syncIntervalMs?: number;
}

export function useLiveGps({
  token,
  canBroadcastServer = true,
  targetCourierId,
  syncIntervalMs = 4000,
}: UseLiveGpsOptions) {
  const [isTracking, setIsTracking] = useState(false);
  const [position, setPosition] = useState<GpsPosition | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [syncCount, setSyncCount] = useState(0);

  const watchIdRef = useRef<number | null>(null);
  const lastSyncTimeRef = useRef<number>(0);
  const prevCoordRef = useRef<{ lat: number; lng: number } | null>(null);

  const pushToServer = useCallback(
    async (pos: GpsPosition, gpsActive: boolean) => {
      if (!canBroadcastServer || !token) return;
      try {
        await apiRequest('/api/courier/location', {
          method: 'POST',
          token,
          body: {
            lat: pos.lat,
            lng: pos.lng,
            heading: pos.heading ?? undefined,
            speedKmh: pos.speedKmh,
            gpsAccuracy: pos.accuracy,
            gpsActive,
            courierId: targetCourierId,
          },
        });
        setSyncCount((c) => c + 1);
      } catch {
        // Non-blocking background telemetry sync
      }
    },
    [canBroadcastServer, token, targetCourierId],
  );

  const stopTracking = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsTracking(false);
    if (position && canBroadcastServer && token) {
      void pushToServer(position, false);
    }
  }, [position, canBroadcastServer, token, pushToServer]);

  const startTracking = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsError('المتصفح أو الجهاز الحالي لا يدعم خدمة تحديد الموقع GPS.');
      return;
    }
    setGpsError(null);

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }

    setIsTracking(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (geo) => {
        const lat = geo.coords.latitude;
        const lng = geo.coords.longitude;
        const accuracy = Math.round(geo.coords.accuracy || 0);
        const rawSpeedMs = geo.coords.speed;
        const speedKmh =
          typeof rawSpeedMs === 'number' && Number.isFinite(rawSpeedMs) && rawSpeedMs >= 0
            ? Math.round(rawSpeedMs * 3.6)
            : 0;

        let heading: number | null =
          typeof geo.coords.heading === 'number' && Number.isFinite(geo.coords.heading)
            ? Math.round(geo.coords.heading)
            : null;

        if (heading === null && prevCoordRef.current) {
          const moved = haversineMeters(prevCoordRef.current, { lat, lng });
          if (moved > 8) {
            heading = Math.round(computeBearing(prevCoordRef.current, { lat, lng }));
          }
        }
        prevCoordRef.current = { lat, lng };

        const nextPos: GpsPosition = {
          lat,
          lng,
          accuracy,
          speedKmh,
          heading,
          updatedAt: new Date().toISOString(),
        };
        setPosition(nextPos);
        setGpsError(null);

        const now = Date.now();
        if (now - lastSyncTimeRef.current >= syncIntervalMs) {
          lastSyncTimeRef.current = now;
          void pushToServer(nextPos, true);
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError('تم رفض صلاحية الموقع (GPS). يرجى السماح بالوصول للموقع من إعدادات المتصفح.');
          setIsTracking(false);
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError('إشارة GPS غير متاحة حالياً، جاري إعادة المحاولة...');
        } else {
          setGpsError('انتهت مهلة قراءة إشارة GPS، تأكد من تفعيل الموقع.');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 12000,
      },
    );
  }, [pushToServer, syncIntervalMs]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  return {
    isTracking,
    position,
    gpsError,
    syncCount,
    startTracking,
    stopTracking,
  };
}
