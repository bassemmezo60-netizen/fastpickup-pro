import { useCallback, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { CourierMobileView } from './components/CourierMobileView.tsx';
import { LoginScreen } from './components/LoginScreen.tsx';
import { MerchantPortalView } from './components/MerchantPortalView.tsx';
import { OfflineIndicator } from './components/PWAControls.tsx';
import { apiRequest } from './lib/api.ts';
import type {
  ActivityEntry,
  AttendanceEntry,
  AuthUser,
  Courier,
  DeliveryShipment,
  Driver,
  Employee,
  Merchant,
  Mission,
  SystemSettings,
} from './types.ts';

const DEFAULT_SETTINGS: SystemSettings = {
  companyName: 'FastPickup',
  companyLogoEmoji: '🚚',
  companySubtitle: 'منظومة سحب البيك أب ومتابعة المناديب لحظياً',
  announcementBanner: '',
  loginWelcomeTitle: 'تسجيل الدخول إلى المنظومة',
  loginWelcomeSubtitle: 'بوابات منفصلة ومؤمنة للمالك والموظفين والمناديب والتجار',
  receiptHeaderText: 'إيصال استلام وتوثيق شحنات',
  receiptFooterText: 'شكراً لتعاملكم معنا — FastPickup Logistics',
  dispatchNoteTemplate: 'يرجى التواصل مع التاجر قبل الوصول بـ 10 دقائق',
  whatsappTemplate: '*{receiptHeader}*\nالمتجر: {merchant}\nالنوع: {type}\nعدد الشحنات: {count} طرد\nإجمالي التحصيل: {cod}\nرقم الإيصال: {receipt}',
  pickupLabel: 'بيك أب',
  pullLabel: 'سحب شحنة',
  returnLabel: 'مرتجع',
  courierAppTitle: 'جهاز المندوب الميداني',
  merchantPortalTitle: 'بوابة التاجر',
  currencyLabel: 'ج.م',
  customReasons: [
    'التاجر غير جاهز',
    'تأجيل بناءً على طلب التاجر',
    'كنسل / إلغاء من التاجر',
    'رقم الهاتف مغلق',
    'العنوان غير واضح',
  ],
  shipmentConditions: [
    'سليمة ومغلّفة ✅',
    'تم الفحص والتطابق 📦',
    'يوجد تلف بالتغليف ⚠️',
    'مرتجع بحالة المصنع ↩️',
  ],
  warehouseZones: ['A-01', 'A-02', 'B-01', 'RET-01'],
  defaultExpectedCount: 5,
  gpsPollIntervalSec: 4,
  maxCodLimit: 0,
  requireProductPhoto: true,
  requireSignature: true,
  enableWhatsAppShare: true,
  autoArchiveAfterHub: false,
  allowMerchantLocationLink: true,
  allowCourierQuickScan: true,
  allowAutoWaybillCamera: true,
  accentTheme: 'amber',
};

function playDispatchChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.11);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore audio context block before user gesture
  }
}

export default function App() {
  const [statusLoading, setStatusLoading] = useState(true);
  const [adminClaimed, setAdminClaimed] = useState(true);
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SETTINGS);

  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [couriers, setCouriers] = useState<Courier[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryShipment[]>([]);
  const [attendance, setAttendance] = useState<AttendanceEntry[]>([]);
  const [activities, setActivities] = useState<ActivityEntry[]>([]);
  const [liveBanner, setLiveBanner] = useState<string | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const [token, setToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem('fp_token');
    } catch {
      return null;
    }
  });
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const raw = localStorage.getItem('fp_user');
      return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch {
      return null;
    }
  });

  const handleAuthenticated = useCallback((newToken: string, newUser: AuthUser) => {
    setToken(newToken);
    setUser(newUser);
    try {
      localStorage.setItem('fp_token', newToken);
      localStorage.setItem('fp_user', JSON.stringify(newUser));
    } catch {
      // ignore
    }
  }, []);

  const clearSessionState = useCallback((notice?: string) => {
    setToken(null);
    setUser(null);
    try {
      localStorage.removeItem('fp_token');
      localStorage.removeItem('fp_user');
    } catch {
      // ignore
    }
    setCouriers([]);
    setDrivers([]);
    setEmployees([]);
    setMerchants([]);
    setMissions([]);
    setDeliveries([]);
    setAttendance([]);
    setActivities([]);
    setLiveBanner(null);
    if (notice) setAuthNotice(notice);
  }, []);

  useEffect(() => {
    setStatusLoading(false);
  }, []);

  const refreshData = useCallback(async () => {
    if (!token || !user) return;
    if (user.role === 'admin' || user.role === 'employee') {
      const data = await apiRequest<{
        couriers: Courier[];
        drivers?: Driver[];
        employees: Employee[];
        merchants: Merchant[];
        missions: Mission[];
        deliveries: DeliveryShipment[];
        attendance: AttendanceEntry[];
        activities: ActivityEntry[];
        settings?: SystemSettings;
      }>('/api/admin/overview', { token });
      setCouriers(data.couriers);
      setDrivers(data.drivers ?? []);
      setEmployees(data.employees);
      setMerchants(data.merchants);
      setMissions(data.missions);
      setDeliveries(data.deliveries);
      setAttendance(data.attendance);
      setActivities(data.activities);
      if (data.settings) setSettings(data.settings);
    } else if (user.role === 'merchant') {
      const data = await apiRequest<{
        missions: Mission[];
        deliveries: DeliveryShipment[];
        settings?: SystemSettings;
      }>('/api/merchant/overview', { token });
      setMissions(data.missions);
      setDeliveries(data.deliveries);
      if (data.settings) setSettings(data.settings);
    } else {
      const data = await apiRequest<{
        missions: Mission[];
        deliveries?: DeliveryShipment[];
        drivers?: Driver[];
        settings?: SystemSettings;
      }>('/api/courier/missions', { token });
      setMissions(data.missions);
      setDeliveries(data.deliveries ?? []);
      setDrivers(data.drivers ?? []);
      if (data.settings) setSettings(data.settings);
    }
  }, [token, user]);

  useEffect(() => {
    if (token && user) {
      void refreshData();
    }
  }, [token, user, refreshData]);

  // Real-time Server-Sent Events (SSE) across Laptop <-> Phone <-> Merchant <-> Staff
  useEffect(() => {
    if (!token || !user) return;
    let es: EventSource | null = null;
    let cancelled = false;
    let reconnectTimer: number | null = null;

    const connect = async () => {
      try {
        const { ticket } = await apiRequest<{ ticket: string }>('/api/auth/sse-ticket', {
          method: 'POST',
          token,
        });
        if (cancelled) return;

        es = new EventSource(`/api/events?ticket=${encodeURIComponent(ticket)}`);

        es.addEventListener('mission_created', (event) => {
          try {
            const payload = JSON.parse((event as MessageEvent).data) as { mission: Mission };
            if (user.role === 'courier' || user.role === 'driver' || user.role === 'merchant') {
              playDispatchChime();
              setLiveBanner(
                user.role === 'merchant'
                  ? `تم تسجيل طلب ${payload.mission.missionCode} بنجاح`
                  : `أمر جديد من الإدارة: ${payload.mission.merchantName} — ${payload.mission.address}`,
              );
            }
          } catch {
            // ignore
          }
          void refreshData();
        });

        es.addEventListener('mission_updated', () => {
          void refreshData();
        });

        es.addEventListener('mission_deleted', () => {
          void refreshData();
        });

        es.addEventListener('delivery_updated', () => {
          if (user.role === 'courier' || user.role === 'driver') {
            playDispatchChime();
            setLiveBanner('تم تحديث أو إرسال شحنة تسليم جديدة لهاتفك 🚚');
          }
          void refreshData();
        });

        es.addEventListener('attendance_updated', () => {
          void refreshData();
        });

        es.addEventListener('settings_updated', (event) => {
          try {
            const payload = JSON.parse((event as MessageEvent).data) as { settings: SystemSettings };
            if (payload.settings) setSettings(payload.settings);
          } catch {
            // ignore
          }
          void refreshData();
        });

        es.addEventListener('courier_updated', () => {
          if (user.role === 'admin' || user.role === 'employee') {
            void refreshData();
          }
        });

        es.addEventListener('user_updated', () => {
          if (user.role === 'admin' || user.role === 'employee' || user.role === 'courier' || user.role === 'driver') {
            void refreshData();
          }
        });

        es.addEventListener('factory_reset', () => {
          void refreshData();
        });

        es.onerror = () => {
          es?.close();
          if (!cancelled) {
            reconnectTimer = window.setTimeout(() => void connect(), 5000);
          }
        };
      } catch {
        if (!cancelled) {
          reconnectTimer = window.setTimeout(() => void connect(), 5000);
        }
      }
    };

    void connect();

    // Reliable background sync fallback for serverless hosting (e.g. Vercel) where SSE connections cycle periodically
    const syncPollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshData();
      }
    }, 8000);

    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      window.clearInterval(syncPollTimer);
      es?.close();
    };
  }, [token, user, refreshData]);



  const handleLogout = () => {
    setAuthNotice(null);
    void apiRequest('/api/auth/logout', { method: 'POST', token }).catch(() => {});
    clearSessionState();
  };

  if (statusLoading) {
    return (
      <div className="min-h-screen bg-black text-amber-400 flex items-center justify-center text-sm font-bold">
        جاري تهيئة المنظومة...
      </div>
    );
  }

  const appContent = (
    <>
      {gmpQuotaExceeded && (
        <div
          dir="ltr"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {!token || !user ? (
        <LoginScreen
          adminClaimed={adminClaimed}
          settings={settings}
          authNotice={authNotice}
          onAuthenticated={handleAuthenticated}
        />
      ) : user.role === 'admin' || user.role === 'employee' ? (
        <AdminDashboard
          token={token}
          user={user}
          couriers={couriers}
          drivers={drivers}
          employees={employees}
          merchants={merchants}
          missions={missions}
          deliveries={deliveries}
          attendance={attendance}
          activities={activities}
          settings={settings}
          onRefresh={refreshData}
          onLogout={handleLogout}
          onSessionUpdated={handleAuthenticated}
        />
      ) : user.role === 'merchant' ? (
        <MerchantPortalView
          token={token}
          user={user}
          missions={missions}
          deliveries={deliveries}
          settings={settings}
          liveBanner={liveBanner}
          onDismissBanner={() => setLiveBanner(null)}
          onRefresh={refreshData}
          onLogout={handleLogout}
        />
      ) : (
        <CourierMobileView
          token={token}
          user={user}
          drivers={drivers}
          missions={missions}
          deliveries={deliveries}
          settings={settings}
          liveBanner={liveBanner}
          onDismissBanner={() => setLiveBanner(null)}
          onRefresh={refreshData}
          onLogout={handleLogout}
        />
      )}
      <OfflineIndicator />
    </>
  );

  if (!mapsApiKey) {
    return appContent;
  }

  return (
    <APIProvider apiKey={mapsApiKey} language="ar" region="EG" libraries={['marker', 'routes']}>
      {appContent}
    </APIProvider>
  );
}
