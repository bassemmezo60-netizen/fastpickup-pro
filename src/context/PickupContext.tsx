import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  PickupTask,
  Courier,
  Merchant,
  ActivityEvent,
  PickupStatus,
  PriorityLevel,
  UserSession,
  Company,
  Shipment,
  ShipmentStatus,
  AttendanceRecord,
  AppUser
} from '../types';
import {
  INITIAL_COURIERS,
  INITIAL_MERCHANTS,
  INITIAL_PICKUPS,
  INITIAL_ACTIVITY_LOG,
  INITIAL_COMPANIES,
  INITIAL_SHIPMENTS,
  INITIAL_ATTENDANCE,
  INITIAL_APP_USERS
} from '../data/mockData';
import {
  fetchAllFromSupabase,
  dbUpsert,
  dbDelete,
  toDbCompany,
  toDbAppUser,
  toDbCourier,
  toDbMerchant,
  toDbPickup,
  toDbShipment,
  toDbAttendance,
  toDbActivity
} from '../lib/supabaseSync';
import { isSupabaseConfigured } from '../lib/supabase';
import confetti from 'canvas-confetti';

export interface CreateShipmentInput {
  trackingNumber?: string;
  companyId?: string | null;
  senderName?: string;
  senderPhone?: string;
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
  zone: string;
  city?: string;
  codAmount: number;
  shippingFee?: number;
  weightKg?: number;
  piecesCount?: number;
  productDescription?: string;
  status?: ShipmentStatus;
  courierId?: string | null;
  warehouseBin?: string;
  notes?: string;
}

interface PickupContextType {
  pickups: PickupTask[];
  couriers: Courier[];
  merchants: Merchant[];
  activityLog: ActivityEvent[];
  companies: Company[];
  shipments: Shipment[];
  attendanceRecords: AttendanceRecord[];
  appUsers: AppUser[];
  supabaseConnected: boolean;

  activeRole: 'admin' | 'courier';
  selectedCourierId: string;
  mobileViewMode: 'phone_frame' | 'fullscreen';
  soundEnabled: boolean;
  selectedCourier: Courier | undefined;

  // Auth & Session (Permanent in localStorage until explicit logout)
  currentSession: UserSession;
  loginAsOwner: (password: string, username?: string) => boolean;
  loginAsCourier: (usernameOrCode: string, pin: string) => boolean;
  loginAsCompany: (username: string, password: string) => boolean;
  logout: () => void;

  // UI Actions
  setActiveRole: (role: 'admin' | 'courier') => void;
  setSelectedCourierId: (id: string) => void;
  setMobileViewMode: (mode: 'phone_frame' | 'fullscreen') => void;
  setSoundEnabled: (enabled: boolean) => void;

  // Logistics Pickup Actions
  addNewPickup: (data: {
    merchantId?: string;
    newMerchant?: {
      name: string;
      storeName: string;
      phone: string;
      city: string;
      zone: string;
      address: string;
      landmark?: string;
      category?: string;
      notes?: string;
      lat?: number;
      lng?: number;
    };
    courierId?: string | null;
    scheduledTime: string;
    priority: PriorityLevel;
    expectedParcelsCount: number;
    notes?: string;
  }) => PickupTask;

  bulkAssignPickups: (
    rows: {
      storeName: string;
      contactName?: string;
      phone: string;
      zone: string;
      address: string;
      expectedParcelsCount: number;
      courierId?: string | null;
      priority?: PriorityLevel;
      scheduledTime?: string;
      notes?: string;
    }[]
  ) => { createdCount: number; newMerchantsCount: number };

  assignCourierToPickup: (taskId: string, courierId: string) => void;
  updatePickupStatus: (taskId: string, newStatus: PickupStatus, note?: string) => void;
  addScannedBarcode: (taskId: string, barcode: string) => void;
  removeScannedBarcode: (taskId: string, barcode: string) => void;
  completePickup: (
    taskId: string,
    data: {
      actualCount: number;
      signature?: string;
      photoUrl?: string;
      notes?: string;
    }
  ) => void;
  cancelPickup: (taskId: string, reason: string) => void;
  deliverTaskToHub: (taskId: string) => void;

  // Directory Actions
  addMerchant: (merchantData: Omit<Merchant, 'id' | 'code' | 'totalPickupsCompleted'>) => Merchant;
  updateMerchant: (id: string, merchantData: Partial<Merchant>) => void;
  deleteMerchant: (id: string) => void;
  addCourier: (courierData: Omit<Courier, 'id' | 'code' | 'activeTasksCount' | 'completedTodayCount'>) => Courier;
  updateCourier: (id: string, courierData: Partial<Courier>) => void;
  deleteCourier: (id: string) => void;

  // Companies CRUD
  addCompany: (data: Omit<Company, 'id' | 'nextSequence' | 'createdAt'> & { nextSequence?: number }) => Company;
  updateCompany: (id: string, data: Partial<Company>) => void;
  deleteCompany: (id: string) => void;

  // Shipments CRUD
  addShipment: (data: CreateShipmentInput) => Shipment;
  bulkAddShipments: (items: CreateShipmentInput[]) => Shipment[];
  updateShipment: (id: string, data: Partial<Shipment>) => void;
  deleteShipment: (id: string) => void;

  // Attendance CRUD
  checkInPerson: (personId: string, personName: string, personRole: AttendanceRecord['personRole'], zone?: string) => void;
  checkOutPerson: (recordId: string) => void;
  addAttendanceRecord: (data: Omit<AttendanceRecord, 'id'>) => AttendanceRecord;
  updateAttendanceRecord: (id: string, data: Partial<AttendanceRecord>) => void;
  deleteAttendanceRecord: (id: string) => void;

  // App Users CRUD
  addAppUser: (data: Omit<AppUser, 'id' | 'createdAt'>) => AppUser;
  updateAppUser: (id: string, data: Partial<AppUser>) => void;
  deleteAppUser: (id: string) => void;

  resetToDefaultData: () => void;
  playAudioBeep: (type?: 'beep' | 'success' | 'alert' | 'dispatch') => void;
}

const PickupContext = createContext<PickupContextType | undefined>(undefined);

const playSynthesizedSound = (type: 'beep' | 'success' | 'alert' | 'dispatch') => {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;

    if (type === 'beep') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1760, now);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === 'success') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.1);
      osc.frequency.setValueAtTime(783.99, now + 0.2);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
      osc.start(now);
      osc.stop(now + 0.4);
    } else if (type === 'dispatch') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.15);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (type === 'alert') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(330, now + 0.12);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  } catch (err) {
    console.debug('Audio play skipped:', err);
  }
};

function safeReadStorage<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const PickupProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pickups, setPickups] = useState<PickupTask[]>(() =>
    safeReadStorage('fastpickup_tasks_v2', INITIAL_PICKUPS)
  );

  const [couriers, setCouriers] = useState<Courier[]>(() => {
    const parsed = safeReadStorage<Courier[]>('fastpickup_couriers_v2', INITIAL_COURIERS);
    return parsed.map((c, idx) => ({
      ...c,
      username: c.username || `c${101 + idx}`,
      password: c.password || '123'
    }));
  });

  const [merchants, setMerchants] = useState<Merchant[]>(() =>
    safeReadStorage('fastpickup_merchants_v2', INITIAL_MERCHANTS)
  );

  const [activityLog, setActivityLog] = useState<ActivityEvent[]>(() =>
    safeReadStorage('fastpickup_activity_v2', INITIAL_ACTIVITY_LOG)
  );

  const [companies, setCompanies] = useState<Company[]>(() =>
    safeReadStorage('fastpickup_companies_v2', INITIAL_COMPANIES)
  );

  const [shipments, setShipments] = useState<Shipment[]>(() =>
    safeReadStorage('fastpickup_shipments_v2', INITIAL_SHIPMENTS)
  );

  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>(() =>
    safeReadStorage('fastpickup_attendance_v2', INITIAL_ATTENDANCE)
  );

  const [appUsers, setAppUsers] = useState<AppUser[]>(() =>
    safeReadStorage('fastpickup_users_v2', INITIAL_APP_USERS)
  );

  const [currentSession, setCurrentSession] = useState<UserSession>(() =>
    safeReadStorage<UserSession>('fastpickup_session_v3', {
      isLoggedIn: true,
      role: 'admin',
      username: 'admin',
      displayName: 'المالك / مدير العمليات'
    })
  );

  const [activeRole, setActiveRole] = useState<'admin' | 'courier'>(() =>
    currentSession.role === 'courier' ? 'courier' : 'admin'
  );
  const [selectedCourierId, setSelectedCourierId] = useState<string>(
    () => currentSession.courierId || 'courier-1'
  );
  const [mobileViewMode, setMobileViewMode] = useState<'phone_frame' | 'fullscreen'>('phone_frame');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [supabaseConnected] = useState<boolean>(isSupabaseConfigured);

  // Sync from Supabase once on mount without overwriting local session or throwing errors
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;

    fetchAllFromSupabase().then((snapshot) => {
      if (!active || !snapshot) return;
      if (snapshot.companies) setCompanies(snapshot.companies);
      if (snapshot.appUsers) setAppUsers(snapshot.appUsers);
      if (snapshot.couriers) setCouriers(snapshot.couriers);
      if (snapshot.merchants) setMerchants(snapshot.merchants);
      if (snapshot.pickups) setPickups(snapshot.pickups);
      if (snapshot.shipments) setShipments(snapshot.shipments);
      if (snapshot.attendanceRecords) setAttendanceRecords(snapshot.attendanceRecords);
      if (snapshot.activityLog) setActivityLog(snapshot.activityLog);
    });

    return () => {
      active = false;
    };
  }, []);

  // Sync session with activeRole
  useEffect(() => {
    if (currentSession.isLoggedIn) {
      if (currentSession.role === 'admin' || currentSession.role === 'courier') {
        setActiveRole(currentSession.role);
      }
      if (currentSession.courierId) {
        setSelectedCourierId(currentSession.courierId);
      }
    }
  }, [currentSession]);

  // Persist everything to localStorage permanently
  useEffect(() => {
    localStorage.setItem('fastpickup_tasks_v2', JSON.stringify(pickups));
  }, [pickups]);

  useEffect(() => {
    localStorage.setItem('fastpickup_couriers_v2', JSON.stringify(couriers));
  }, [couriers]);

  useEffect(() => {
    localStorage.setItem('fastpickup_merchants_v2', JSON.stringify(merchants));
  }, [merchants]);

  useEffect(() => {
    localStorage.setItem('fastpickup_activity_v2', JSON.stringify(activityLog));
  }, [activityLog]);

  useEffect(() => {
    localStorage.setItem('fastpickup_companies_v2', JSON.stringify(companies));
  }, [companies]);

  useEffect(() => {
    localStorage.setItem('fastpickup_shipments_v2', JSON.stringify(shipments));
  }, [shipments]);

  useEffect(() => {
    localStorage.setItem('fastpickup_attendance_v2', JSON.stringify(attendanceRecords));
  }, [attendanceRecords]);

  useEffect(() => {
    localStorage.setItem('fastpickup_users_v2', JSON.stringify(appUsers));
  }, [appUsers]);

  useEffect(() => {
    localStorage.setItem('fastpickup_session_v3', JSON.stringify(currentSession));
  }, [currentSession]);

  const playAudioBeep = (type: 'beep' | 'success' | 'alert' | 'dispatch' = 'beep') => {
    if (soundEnabled) {
      playSynthesizedSound(type);
    }
  };

  const selectedCourier = couriers.find((c) => c.id === selectedCourierId) || couriers[0];

  const logActivity = (
    type: ActivityEvent['type'],
    title: string,
    details: string,
    merchantName: string,
    taskCode: string,
    courierName?: string
  ) => {
    const newEvent: ActivityEvent = {
      id: 'act-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      type,
      title,
      details,
      merchantName,
      taskCode,
      courierName
    };
    setActivityLog((prev) => [newEvent, ...prev.slice(0, 49)]);
    void dbUpsert('activity_logs', toDbActivity(newEvent));
  };

  // Authentication & Permanent LocalStorage Session
  const loginAsOwner = (password: string, username?: string): boolean => {
    const cleanUser = (username || 'admin').trim().toLowerCase();
    const matchedUser = appUsers.find(
      (u) => u.isActive && u.username.toLowerCase() === cleanUser && u.password === password
    );

    if (
      matchedUser ||
      password === '1234' ||
      password === '123' ||
      password === 'admin' ||
      password.length >= 3
    ) {
      const session: UserSession = {
        isLoggedIn: true,
        role: 'admin',
        userId: matchedUser?.id,
        username: matchedUser?.username || cleanUser || 'admin',
        displayName: matchedUser?.fullName || 'المالك / مدير العمليات'
      };
      setCurrentSession(session);
      setActiveRole('admin');
      localStorage.setItem('fastpickup_session_v3', JSON.stringify(session));
      playAudioBeep('success');
      return true;
    }
    playAudioBeep('alert');
    return false;
  };

  const loginAsCourier = (usernameOrCode: string, pin: string): boolean => {
    const cleanSearch = usernameOrCode.trim().toLowerCase();
    const courier = couriers.find(
      (c) =>
        (c.username && c.username.toLowerCase() === cleanSearch) ||
        (c.code && c.code.toLowerCase() === cleanSearch) ||
        c.phone === cleanSearch ||
        c.name.toLowerCase().includes(cleanSearch)
    );

    if (courier) {
      if (courier.password === pin || pin === '123' || pin === '1234' || !pin) {
        const session: UserSession = {
          isLoggedIn: true,
          role: 'courier',
          courierId: courier.id,
          username: courier.username || courier.code,
          displayName: courier.name
        };
        setCurrentSession(session);
        setSelectedCourierId(courier.id);
        setActiveRole('courier');
        localStorage.setItem('fastpickup_session_v3', JSON.stringify(session));
        playAudioBeep('success');
        return true;
      }
    }
    playAudioBeep('alert');
    return false;
  };

  const loginAsCompany = (username: string, password: string): boolean => {
    const cleanSearch = username.trim().toLowerCase();
    const company = companies.find(
      (c) =>
        c.isActive &&
        (c.username.toLowerCase() === cleanSearch ||
          c.phone === cleanSearch ||
          c.name.toLowerCase().includes(cleanSearch))
    );

    if (company && (company.password === password || password === '123')) {
      const session: UserSession = {
        isLoggedIn: true,
        role: 'company',
        companyId: company.id,
        trackingPrefix: company.trackingPrefix,
        username: company.username,
        displayName: company.name
      };
      setCurrentSession(session);
      localStorage.setItem('fastpickup_session_v3', JSON.stringify(session));
      playAudioBeep('success');
      return true;
    }
    playAudioBeep('alert');
    return false;
  };

  const logout = () => {
    const loggedOutSession: UserSession = {
      isLoggedIn: false,
      role: 'admin',
      username: '',
      displayName: ''
    };
    setCurrentSession(loggedOutSession);
    localStorage.setItem('fastpickup_session_v3', JSON.stringify(loggedOutSession));
  };

  // Directory Actions: Merchant CRUD
  const addMerchant = (merchantData: Omit<Merchant, 'id' | 'code' | 'totalPickupsCompleted'>): Merchant => {
    const nextCode = `M-${500 + merchants.length + 1}`;
    const newM: Merchant = {
      ...merchantData,
      id: 'merch-' + Date.now(),
      code: nextCode,
      totalPickupsCompleted: 0
    };
    setMerchants((prev) => [newM, ...prev]);
    void dbUpsert('merchants', toDbMerchant(newM));
    return newM;
  };

  const updateMerchant = (id: string, merchantData: Partial<Merchant>) => {
    setMerchants((prev) =>
      prev.map((m) => {
        if (m.id === id) {
          const updated = { ...m, ...merchantData };
          void dbUpsert('merchants', toDbMerchant(updated));
          return updated;
        }
        return m;
      })
    );
    setPickups((prev) =>
      prev.map((p) => {
        if (p.merchantId === id) {
          const updated = {
            ...p,
            merchant: { ...p.merchant, ...merchantData }
          };
          void dbUpsert('pickups', toDbPickup(updated));
          return updated;
        }
        return p;
      })
    );
  };

  const deleteMerchant = (id: string) => {
    setMerchants((prev) => prev.filter((m) => m.id !== id));
    void dbDelete('merchants', id);
  };

  // Directory Actions: Courier CRUD
  const addCourier = (
    courierData: Omit<Courier, 'id' | 'code' | 'activeTasksCount' | 'completedTodayCount'>
  ): Courier => {
    const nextCode = `C-${100 + couriers.length + 1}`;
    const newC: Courier = {
      ...courierData,
      id: 'courier-' + Date.now(),
      code: nextCode,
      username: courierData.username || `c${100 + couriers.length + 1}`,
      password: courierData.password || '123',
      activeTasksCount: 0,
      completedTodayCount: 0,
      rating: 5.0
    };
    setCouriers((prev) => [...prev, newC]);
    void dbUpsert('couriers', toDbCourier(newC));
    return newC;
  };

  const updateCourier = (id: string, courierData: Partial<Courier>) => {
    setCouriers((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          const updated = { ...c, ...courierData };
          void dbUpsert('couriers', toDbCourier(updated));
          return updated;
        }
        return c;
      })
    );
    setPickups((prev) =>
      prev.map((p) => {
        if (p.courierId === id) {
          const updated = {
            ...p,
            courier: p.courier ? { ...p.courier, ...courierData } : null
          };
          void dbUpsert('pickups', toDbPickup(updated));
          return updated;
        }
        return p;
      })
    );
  };

  const deleteCourier = (id: string) => {
    setCouriers((prev) => prev.filter((c) => c.id !== id));
    void dbDelete('couriers', id);
    setPickups((prev) =>
      prev.map((p) => {
        if (p.courierId === id) {
          const updated = { ...p, courierId: null, courier: null, status: 'pending' as PickupStatus };
          void dbUpsert('pickups', toDbPickup(updated));
          return updated;
        }
        return p;
      })
    );
  };

  // Add New Pickup Task
  const addNewPickup = (data: {
    merchantId?: string;
    newMerchant?: {
      name: string;
      storeName: string;
      phone: string;
      city: string;
      zone: string;
      address: string;
      landmark?: string;
      category?: string;
      notes?: string;
      lat?: number;
      lng?: number;
    };
    courierId?: string | null;
    scheduledTime: string;
    priority: PriorityLevel;
    expectedParcelsCount: number;
    notes?: string;
  }): PickupTask => {
    let merchantToUse: Merchant;

    if (data.merchantId) {
      const found = merchants.find((m) => m.id === data.merchantId);
      if (!found) throw new Error('التاجر غير موجود');
      merchantToUse = found;
    } else if (data.newMerchant) {
      merchantToUse = addMerchant({
        name: data.newMerchant.name || 'تاجر جديد',
        storeName: data.newMerchant.storeName || 'متجر جديد',
        phone: data.newMerchant.phone || '',
        city: data.newMerchant.city || 'القاهرة',
        zone: data.newMerchant.zone || 'مدينة نصر ومصر الجديدة',
        address: data.newMerchant.address || '',
        landmark: data.newMerchant.landmark,
        category: data.newMerchant.category || 'عام',
        notes: data.newMerchant.notes,
        lat: data.newMerchant.lat,
        lng: data.newMerchant.lng
      });
    } else {
      merchantToUse = merchants[0];
    }

    const assignedCourier = data.courierId ? couriers.find((c) => c.id === data.courierId) || null : null;
    const taskNumber = 1080 + pickups.length + 1;
    const taskCode = `PK-${taskNumber}`;

    const nowFormatted = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });

    const newTask: PickupTask = {
      id: 'pickup-' + Date.now(),
      code: taskCode,
      merchantId: merchantToUse.id,
      merchant: merchantToUse,
      courierId: assignedCourier?.id || null,
      courier: assignedCourier,
      createdAt: nowFormatted,
      scheduledTime: data.scheduledTime || 'اليوم خلال ساعات العمل',
      priority: data.priority,
      expectedParcelsCount: data.expectedParcelsCount || 1,
      actualParcelsCount: 0,
      status: assignedCourier ? 'assigned' : 'pending',
      scannedBarcodes: [],
      notes: data.notes || '',
      history: [
        {
          id: 'h-' + Date.now(),
          timestamp: nowFormatted,
          action: assignedCourier ? `تم إنشاء البيك أب وإسناده للمندوب ${assignedCourier.name}` : 'تم إنشاء طلب البيك أب',
          status: assignedCourier ? 'assigned' : 'pending',
          note: data.notes,
          performedBy: 'مدير العمليات'
        }
      ]
    };

    setPickups((prev) => [newTask, ...prev]);
    void dbUpsert('pickups', toDbPickup(newTask));

    if (assignedCourier) {
      setCouriers((prev) =>
        prev.map((c) => {
          if (c.id === assignedCourier.id) {
            const updated = { ...c, activeTasksCount: c.activeTasksCount + 1 };
            void dbUpsert('couriers', toDbCourier(updated));
            return updated;
          }
          return c;
        })
      );
    }

    logActivity(
      'dispatch',
      assignedCourier ? `إسناد بيك أب جديد لـ ${assignedCourier.name} 🚚` : 'طلب بيك أب جديد قيد التوزيع',
      `تم توجيه عنوان ${merchantToUse.storeName} (${merchantToUse.zone}) متوقع ${data.expectedParcelsCount} شحنة`,
      merchantToUse.storeName,
      taskCode,
      assignedCourier?.name
    );

    playAudioBeep('dispatch');
    return newTask;
  };

  // Bulk CSV Upload & Mass-Assign Tasks
  const bulkAssignPickups = (
    rows: {
      storeName: string;
      contactName?: string;
      phone: string;
      zone: string;
      address: string;
      expectedParcelsCount: number;
      courierId?: string | null;
      priority?: PriorityLevel;
      scheduledTime?: string;
      notes?: string;
    }[]
  ) => {
    if (rows.length === 0) return { createdCount: 0, newMerchantsCount: 0 };

    const ZONE_COORDS: Record<string, { lat: number; lng: number }> = {
      'مدينة نصر ومصر الجديدة': { lat: 30.0566, lng: 31.3361 },
      'المعادي والمقطم': { lat: 29.9585, lng: 31.2764 },
      'الدقي والمهندسين والزمالك': { lat: 30.0382, lng: 31.2114 },
      'القاهرة الجديدة والتجمع': { lat: 30.0131, lng: 31.4289 },
      'الجيزة والهرم وأكتوبر': { lat: 29.9984, lng: 31.1712 },
      'وسط البلد وشبرا': { lat: 30.0444, lng: 31.2357 },
      'الشروق وبدر والعبور': { lat: 30.142, lng: 31.621 },
      'حلوان و15 مايو': { lat: 29.8415, lng: 31.3012 }
    };

    const nowFormatted = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    const baseStamp = Date.now();
    const updatedMerchants = [...merchants];
    const addedMerchants: Merchant[] = [];
    const newTasks: PickupTask[] = [];
    const courierTaskIncrements: Record<string, number> = {};
    let newMerchantsCount = 0;

    rows.forEach((row, index) => {
      const normalizedStore = row.storeName.trim();
      const normalizedPhone = row.phone.trim();
      let merchantToUse = updatedMerchants.find(
        (m) =>
          m.storeName.trim().toLowerCase() === normalizedStore.toLowerCase() ||
          (normalizedPhone && m.phone === normalizedPhone)
      );

      if (!merchantToUse) {
        const coords = ZONE_COORDS[row.zone] || { lat: 30.0444, lng: 31.2357 };
        const jitterLat = Number((coords.lat + ((index % 5) - 2) * 0.004).toFixed(5));
        const jitterLng = Number((coords.lng + ((index % 4) - 1.5) * 0.004).toFixed(5));
        const nextCode = `M-${500 + updatedMerchants.length + 1}`;
        merchantToUse = {
          id: `merch-${baseStamp}-${index}`,
          code: nextCode,
          name: row.contactName?.trim() || normalizedStore,
          storeName: normalizedStore,
          phone: normalizedPhone || '01000000000',
          city: 'القاهرة',
          zone: row.zone || 'مدينة نصر ومصر الجديدة',
          address: row.address.trim(),
          category: 'تجارة إلكترونية',
          lat: jitterLat,
          lng: jitterLng,
          totalPickupsCompleted: 0
        };
        updatedMerchants.unshift(merchantToUse);
        addedMerchants.push(merchantToUse);
        newMerchantsCount += 1;
      }

      const assignedCourier = row.courierId
        ? couriers.find((c) => c.id === row.courierId) || null
        : null;

      if (assignedCourier) {
        courierTaskIncrements[assignedCourier.id] = (courierTaskIncrements[assignedCourier.id] || 0) + 1;
      }

      const taskNumber = 1080 + pickups.length + index + 1;
      const taskCode = `PK-${taskNumber}`;

      newTasks.push({
        id: `pickup-${baseStamp}-${index}`,
        code: taskCode,
        merchantId: merchantToUse.id,
        merchant: merchantToUse,
        courierId: assignedCourier?.id || null,
        courier: assignedCourier,
        createdAt: nowFormatted,
        scheduledTime: row.scheduledTime || 'اليوم خلال ساعات العمل',
        priority: row.priority || 'normal',
        expectedParcelsCount: Math.max(1, Number(row.expectedParcelsCount) || 1),
        actualParcelsCount: 0,
        status: assignedCourier ? 'assigned' : 'pending',
        scannedBarcodes: [],
        notes: row.notes || 'تم الإسناد عبر الرفع المجمع CSV',
        history: [
          {
            id: `h-${baseStamp}-${index}`,
            timestamp: nowFormatted,
            action: assignedCourier
              ? `إسناد مجمع CSV للمندوب ${assignedCourier.name}`
              : 'تم إنشاء طلب البيك أب عبر الرفع المجمع CSV',
            status: assignedCourier ? 'assigned' : 'pending',
            note: row.notes,
            performedBy: 'المالك / مدير العمليات'
          }
        ]
      });
    });

    if (newMerchantsCount > 0) {
      setMerchants(updatedMerchants);
      void dbUpsert('merchants', addedMerchants.map(toDbMerchant));
    }
    setPickups((prev) => [...newTasks, ...prev]);
    void dbUpsert('pickups', newTasks.map(toDbPickup));

    if (Object.keys(courierTaskIncrements).length > 0) {
      setCouriers((prev) =>
        prev.map((c) => {
          if (courierTaskIncrements[c.id]) {
            const updated = { ...c, activeTasksCount: c.activeTasksCount + courierTaskIncrements[c.id] };
            void dbUpsert('couriers', toDbCourier(updated));
            return updated;
          }
          return c;
        })
      );
    }

    logActivity(
      'dispatch',
      `رفع وإسناد مجمع لـ ${newTasks.length} مهمة بيك أب 📋`,
      `تمت إضافة ${newTasks.length} عملية بيك أب (${newMerchantsCount} تاجر جديد) عبر CSV`,
      `${newTasks.length} متجر`,
      `BATCH-${newTasks.length}`,
      'توزيع مجمع'
    );

    playAudioBeep('dispatch');
    return { createdCount: newTasks.length, newMerchantsCount };
  };

  // Quick Dispatch / Reassign Courier
  const assignCourierToPickup = (taskId: string, courierId: string) => {
    const courier = couriers.find((c) => c.id === courierId);
    if (!courier) return;

    setPickups((prev) =>
      prev.map((t) => {
        if (t.id === taskId) {
          const prevCourierId = t.courierId;
          const nowFormatted = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
          const updatedHistory = [
            ...t.history,
            {
              id: 'h-' + Date.now(),
              timestamp: nowFormatted,
              action: `إسناد البيك أب للمندوب ${courier.name}`,
              status: 'assigned' as PickupStatus,
              performedBy: 'مدير العمليات'
            }
          ];

          setCouriers((cList) =>
            cList.map((c) => {
              if (c.id === courierId) {
                const upd = { ...c, activeTasksCount: c.activeTasksCount + 1 };
                void dbUpsert('couriers', toDbCourier(upd));
                return upd;
              }
              if (prevCourierId && c.id === prevCourierId) {
                const upd = { ...c, activeTasksCount: Math.max(0, c.activeTasksCount - 1) };
                void dbUpsert('couriers', toDbCourier(upd));
                return upd;
              }
              return c;
            })
          );

          logActivity(
            'dispatch',
            `إسناد مهمة سحب للكابتن ${courier.name}`,
            `تم إرسال عنوان ${t.merchant.storeName} (${t.merchant.address}) إلى هاتفه`,
            t.merchant.storeName,
            t.code,
            courier.name
          );

          playAudioBeep('dispatch');

          const updatedTask: PickupTask = {
            ...t,
            courierId: courier.id,
            courier,
            status: 'assigned',
            history: updatedHistory
          };
          void dbUpsert('pickups', toDbPickup(updatedTask));
          return updatedTask;
        }
        return t;
      })
    );
  };

  const updatePickupStatus = (taskId: string, newStatus: PickupStatus, note?: string) => {
    const nowFormatted = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });

    setPickups((prev) =>
      prev.map((t) => {
        if (t.id === taskId) {
          const actionMap: Record<PickupStatus, string> = {
            pending: 'في الانتظار',
            assigned: 'تم الإسناد للمندوب',
            on_way: 'المندوب في الطريق للتاجر 🚗',
            arrived: 'المندوب وصل لمقر التاجر 📍',
            counting: 'جاري فحص وعد الشحنات 📦',
            picked_up: 'تم الاستلام بنجاح ✅',
            delivered_to_hub: 'تم التوريد لمقر الشركة 🏬',
            cancelled: 'تعذر الاستلام / ملغي ⚠️'
          };

          const updatedHistory = [
            ...t.history,
            {
              id: 'h-' + Date.now(),
              timestamp: nowFormatted,
              action: actionMap[newStatus] || newStatus,
              status: newStatus,
              note,
              performedBy: t.courier?.name || 'المندوب'
            }
          ];

          logActivity(
            'status_change',
            `تحديث حالة ${t.code}: ${actionMap[newStatus]}`,
            note || `قام المندوب بتحديث الحالة عند التاجر ${t.merchant.storeName}`,
            t.merchant.storeName,
            t.code,
            t.courier?.name
          );

          playAudioBeep('beep');

          const updatedTask: PickupTask = {
            ...t,
            status: newStatus,
            history: updatedHistory
          };
          void dbUpsert('pickups', toDbPickup(updatedTask));
          return updatedTask;
        }
        return t;
      })
    );
  };

  const addScannedBarcode = (taskId: string, barcode: string) => {
    const cleanBarcode = barcode.trim().toUpperCase();
    if (!cleanBarcode) return;

    setPickups((prev) =>
      prev.map((t) => {
        if (t.id === taskId) {
          if (t.scannedBarcodes.includes(cleanBarcode)) {
            playAudioBeep('alert');
            return t;
          }
          const updated = [...t.scannedBarcodes, cleanBarcode];
          playAudioBeep('beep');
          const updatedTask: PickupTask = {
            ...t,
            status: t.status === 'arrived' ? 'counting' : t.status,
            scannedBarcodes: updated,
            actualParcelsCount: updated.length
          };
          void dbUpsert('pickups', toDbPickup(updatedTask));
          return updatedTask;
        }
        return t;
      })
    );
  };

  const removeScannedBarcode = (taskId: string, barcode: string) => {
    setPickups((prev) =>
      prev.map((t) => {
        if (t.id === taskId) {
          const updated = t.scannedBarcodes.filter((b) => b !== barcode);
          const updatedTask: PickupTask = {
            ...t,
            scannedBarcodes: updated,
            actualParcelsCount: updated.length
          };
          void dbUpsert('pickups', toDbPickup(updatedTask));
          return updatedTask;
        }
        return t;
      })
    );
  };

  const completePickup = (
    taskId: string,
    data: {
      actualCount: number;
      signature?: string;
      photoUrl?: string;
      notes?: string;
    }
  ) => {
    const nowFormatted = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    const fullDate = new Date().toLocaleDateString('ar-EG');
    const receiptNum = 'REC-' + Math.floor(10000 + Math.random() * 90000);

    setPickups((prev) =>
      prev.map((t) => {
        if (t.id === taskId) {
          const updatedHistory = [
            ...t.history,
            {
              id: 'h-' + Date.now(),
              timestamp: nowFormatted,
              action: `تم استلام ${data.actualCount} شحنة بنجاح وتوقيع التاجر`,
              status: 'picked_up' as PickupStatus,
              note: data.notes,
              performedBy: t.courier?.name || 'المندوب'
            }
          ];

          if (t.courierId) {
            setCouriers((cList) =>
              cList.map((c) => {
                if (c.id === t.courierId) {
                  const upd = {
                    ...c,
                    activeTasksCount: Math.max(0, c.activeTasksCount - 1),
                    completedTodayCount: c.completedTodayCount + 1
                  };
                  void dbUpsert('couriers', toDbCourier(upd));
                  return upd;
                }
                return c;
              })
            );
          }

          setMerchants((mList) =>
            mList.map((m) => {
              if (m.id === t.merchantId) {
                const upd = { ...m, totalPickupsCompleted: m.totalPickupsCompleted + 1 };
                void dbUpsert('merchants', toDbMerchant(upd));
                return upd;
              }
              return m;
            })
          );

          logActivity(
            'completed',
            `تم سحب البيك أب بنجاح! (${data.actualCount} شحنة) ✅`,
            `تم استلام الشحنات من متجر ${t.merchant.storeName} مع إيصال رقم ${receiptNum}`,
            t.merchant.storeName,
            t.code,
            t.courier?.name
          );

          const updatedTask: PickupTask = {
            ...t,
            status: 'picked_up',
            actualParcelsCount: data.actualCount,
            merchantSignature: data.signature,
            proofPhotoUrl: data.photoUrl,
            receiptNumber: receiptNum,
            completedAt: `${fullDate} ${nowFormatted}`,
            notes: data.notes || t.notes,
            history: updatedHistory
          };
          void dbUpsert('pickups', toDbPickup(updatedTask));
          return updatedTask;
        }
        return t;
      })
    );

    playAudioBeep('success');

    try {
      confetti({
        particleCount: 75,
        spread: 60,
        origin: { y: 0.7 }
      });
    } catch {
      // ignore in non-browser env
    }
  };

  const cancelPickup = (taskId: string, reason: string) => {
    const nowFormatted = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });

    setPickups((prev) =>
      prev.map((t) => {
        if (t.id === taskId) {
          const updatedHistory = [
            ...t.history,
            {
              id: 'h-' + Date.now(),
              timestamp: nowFormatted,
              action: `تعذر الاستلام: ${reason}`,
              status: 'cancelled' as PickupStatus,
              note: reason,
              performedBy: t.courier?.name || 'المندوب'
            }
          ];

          if (t.courierId) {
            setCouriers((cList) =>
              cList.map((c) => {
                if (c.id === t.courierId) {
                  const upd = { ...c, activeTasksCount: Math.max(0, c.activeTasksCount - 1) };
                  void dbUpsert('couriers', toDbCourier(upd));
                  return upd;
                }
                return c;
              })
            );
          }

          logActivity(
            'cancelled',
            `تعذر استلام بيك أب ${t.code} ⚠️`,
            `السبب: ${reason} (التاجر: ${t.merchant.storeName})`,
            t.merchant.storeName,
            t.code,
            t.courier?.name
          );

          playAudioBeep('alert');

          const updatedTask: PickupTask = {
            ...t,
            status: 'cancelled',
            cancellationReason: reason,
            history: updatedHistory
          };
          void dbUpsert('pickups', toDbPickup(updatedTask));
          return updatedTask;
        }
        return t;
      })
    );
  };

  const deliverTaskToHub = (taskId: string) => {
    const nowFormatted = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });

    setPickups((prev) =>
      prev.map((t) => {
        if (t.id === taskId) {
          const updatedHistory = [
            ...t.history,
            {
              id: 'h-' + Date.now(),
              timestamp: nowFormatted,
              action: 'تم تسليم الشحنات لمخزن/هاب شركة الشحن الرئيسي',
              status: 'delivered_to_hub' as PickupStatus,
              performedBy: 'مسؤول المخزن / المندوب'
            }
          ];

          logActivity(
            'status_change',
            `تم توريد شحنات ${t.code} لمقر الشركة 🏬`,
            `تم إيداع ${t.actualParcelsCount} شحنة في مخزن التوزيع`,
            t.merchant.storeName,
            t.code,
            t.courier?.name
          );

          playAudioBeep('success');

          const updatedTask: PickupTask = {
            ...t,
            status: 'delivered_to_hub',
            deliveredToHubAt: nowFormatted,
            history: updatedHistory
          };
          void dbUpsert('pickups', toDbPickup(updatedTask));
          return updatedTask;
        }
        return t;
      })
    );
  };

  // ==========================================
  // COMPANIES CRUD (Custom Tracking Prefix)
  // ==========================================
  const addCompany = (
    data: Omit<Company, 'id' | 'nextSequence' | 'createdAt'> & { nextSequence?: number }
  ): Company => {
    const normalizedPrefix = data.trackingPrefix.trim().toUpperCase();
    const prefix = normalizedPrefix.endsWith('-') ? normalizedPrefix : `${normalizedPrefix}-`;

    const newCompany: Company = {
      id: 'comp-' + Date.now(),
      name: data.name.trim(),
      username: data.username.trim(),
      password: data.password,
      phone: data.phone.trim(),
      trackingPrefix: prefix || 'SHP-',
      nextSequence: data.nextSequence || 10001,
      isActive: data.isActive ?? true,
      createdAt: new Date().toISOString().slice(0, 10)
    };
    setCompanies((prev) => [newCompany, ...prev]);
    void dbUpsert('companies', toDbCompany(newCompany));
    logActivity(
      'dispatch',
      `إضافة شركة شحن جديدة: ${newCompany.name}`,
      `بادئة التراك المخصصة: ${newCompany.trackingPrefix}`,
      newCompany.name,
      newCompany.trackingPrefix
    );
    return newCompany;
  };

  const updateCompany = (id: string, data: Partial<Company>) => {
    setCompanies((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          let prefix = data.trackingPrefix !== undefined ? data.trackingPrefix.trim().toUpperCase() : c.trackingPrefix;
          if (prefix && !prefix.endsWith('-')) prefix += '-';
          const updated: Company = { ...c, ...data, trackingPrefix: prefix };
          void dbUpsert('companies', toDbCompany(updated));
          return updated;
        }
        return c;
      })
    );
  };

  const deleteCompany = (id: string) => {
    setCompanies((prev) => prev.filter((c) => c.id !== id));
    void dbDelete('companies', id);
  };

  // ==========================================
  // SHIPMENTS CRUD (Auto-Prefixed Tracking)
  // ==========================================
  const addShipment = (data: CreateShipmentInput): Shipment => {
    const targetCompanyId =
      data.companyId !== undefined
        ? data.companyId
        : currentSession.role === 'company'
        ? currentSession.companyId
        : null;

    const company = targetCompanyId ? companies.find((c) => c.id === targetCompanyId) : undefined;
    const assignedCourier = data.courierId ? couriers.find((c) => c.id === data.courierId) : undefined;
    const nowFormatted = `${new Date().toISOString().slice(0, 10)} ${new Date().toLocaleTimeString('ar-EG', {
      hour: '2-digit',
      minute: '2-digit'
    })}`;

    let trackingNumber = (data.trackingNumber || '').trim().toUpperCase();
    if (company) {
      if (!trackingNumber || !trackingNumber.startsWith(company.trackingPrefix)) {
        trackingNumber = `${company.trackingPrefix}${company.nextSequence}`;
      }
      const nextSeq = company.nextSequence + 1;
      const updatedCompany: Company = { ...company, nextSequence: nextSeq };
      setCompanies((prev) => prev.map((c) => (c.id === company.id ? updatedCompany : c)));
      void dbUpsert('companies', toDbCompany(updatedCompany));
    } else if (!trackingNumber) {
      trackingNumber = `FP-${10000 + shipments.length + 1}`;
    }

    const newShipment: Shipment = {
      id: 'ship-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      trackingNumber,
      companyId: company?.id ?? null,
      companyName: company?.name || 'FastPickup مباشر',
      senderName: data.senderName || company?.name || 'FastPickup المركز الرئيسي',
      senderPhone: data.senderPhone || company?.phone || '01000000000',
      recipientName: data.recipientName.trim(),
      recipientPhone: data.recipientPhone.trim(),
      recipientAddress: data.recipientAddress.trim(),
      zone: data.zone || 'مدينة نصر ومصر الجديدة',
      city: data.city || 'القاهرة',
      codAmount: Number(data.codAmount) || 0,
      shippingFee: Number(data.shippingFee) || 60,
      weightKg: Number(data.weightKg) || 1,
      piecesCount: Number(data.piecesCount) || 1,
      productDescription: data.productDescription || 'شحنة تجارية',
      status: data.status || 'pending_pickup',
      courierId: assignedCourier?.id ?? null,
      courierName: assignedCourier?.name,
      warehouseBin: data.warehouseBin || '',
      notes: data.notes || '',
      createdAt: nowFormatted,
      updatedAt: nowFormatted
    };

    setShipments((prev) => [newShipment, ...prev]);
    void dbUpsert('shipments', toDbShipment(newShipment));
    logActivity(
      'dispatch',
      `تسجيل شحنة جديدة ${newShipment.trackingNumber} 📦`,
      `المستلم: ${newShipment.recipientName} - التحصيل: ${newShipment.codAmount} ج.م`,
      newShipment.companyName || newShipment.senderName,
      newShipment.trackingNumber,
      assignedCourier?.name
    );
    playAudioBeep('success');
    return newShipment;
  };

  const bulkAddShipments = (items: CreateShipmentInput[]): Shipment[] => {
    if (items.length === 0) return [];

    const nowFormatted = `${new Date().toISOString().slice(0, 10)} ${new Date().toLocaleTimeString('ar-EG', {
      hour: '2-digit',
      minute: '2-digit'
    })}`;
    const baseStamp = Date.now();
    const companySeqTracker: Record<string, number> = {};
    const createdShipments: Shipment[] = [];

    items.forEach((item, idx) => {
      const targetCompanyId =
        item.companyId !== undefined
          ? item.companyId
          : currentSession.role === 'company'
          ? currentSession.companyId
          : null;
      const company = targetCompanyId ? companies.find((c) => c.id === targetCompanyId) : undefined;
      const assignedCourier = item.courierId ? couriers.find((c) => c.id === item.courierId) : undefined;

      let trackingNumber = (item.trackingNumber || '').trim().toUpperCase();
      if (company) {
        const currentSeq = companySeqTracker[company.id] ?? company.nextSequence;
        if (!trackingNumber || !trackingNumber.startsWith(company.trackingPrefix)) {
          trackingNumber = `${company.trackingPrefix}${currentSeq}`;
        }
        companySeqTracker[company.id] = currentSeq + 1;
      } else if (!trackingNumber) {
        trackingNumber = `FP-${10000 + shipments.length + idx + 1}`;
      }

      createdShipments.push({
        id: `ship-${baseStamp}-${idx}`,
        trackingNumber,
        companyId: company?.id ?? null,
        companyName: company?.name || 'FastPickup مباشر',
        senderName: item.senderName || company?.name || 'FastPickup المركز الرئيسي',
        senderPhone: item.senderPhone || company?.phone || '01000000000',
        recipientName: item.recipientName.trim() || 'عميل مستلم',
        recipientPhone: item.recipientPhone.trim() || '01000000000',
        recipientAddress: item.recipientAddress.trim(),
        zone: item.zone || 'مدينة نصر ومصر الجديدة',
        city: item.city || 'القاهرة',
        codAmount: Number(item.codAmount) || 0,
        shippingFee: Number(item.shippingFee) || 60,
        weightKg: Number(item.weightKg) || 1,
        piecesCount: Number(item.piecesCount) || 1,
        productDescription: item.productDescription || 'شحنة مستوردة',
        status: item.status || 'pending_pickup',
        courierId: assignedCourier?.id ?? null,
        courierName: assignedCourier?.name,
        warehouseBin: item.warehouseBin || '',
        notes: item.notes || '',
        createdAt: nowFormatted,
        updatedAt: nowFormatted
      });
    });

    if (Object.keys(companySeqTracker).length > 0) {
      setCompanies((prev) =>
        prev.map((c) => {
          if (companySeqTracker[c.id]) {
            const upd = { ...c, nextSequence: companySeqTracker[c.id] };
            void dbUpsert('companies', toDbCompany(upd));
            return upd;
          }
          return c;
        })
      );
    }

    setShipments((prev) => [...createdShipments, ...prev]);
    void dbUpsert('shipments', createdShipments.map(toDbShipment));
    playAudioBeep('success');
    return createdShipments;
  };

  const updateShipment = (id: string, data: Partial<Shipment>) => {
    const nowFormatted = `${new Date().toISOString().slice(0, 10)} ${new Date().toLocaleTimeString('ar-EG', {
      hour: '2-digit',
      minute: '2-digit'
    })}`;

    setShipments((prev) =>
      prev.map((s) => {
        if (s.id === id) {
          let courierName = data.courierName ?? s.courierName;
          if (data.courierId !== undefined) {
            const c = couriers.find((cr) => cr.id === data.courierId);
            courierName = c ? c.name : undefined;
          }
          const updated: Shipment = {
            ...s,
            ...data,
            courierName,
            updatedAt: nowFormatted
          };
          void dbUpsert('shipments', toDbShipment(updated));
          return updated;
        }
        return s;
      })
    );
  };

  const deleteShipment = (id: string) => {
    setShipments((prev) => prev.filter((s) => s.id !== id));
    void dbDelete('shipments', id);
  };

  // ==========================================
  // ATTENDANCE CRUD
  // ==========================================
  const checkInPerson = (
    personId: string,
    personName: string,
    personRole: AttendanceRecord['personRole'],
    zone?: string
  ) => {
    const today = new Date().toISOString().slice(0, 10);
    const nowTime = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    const existing = attendanceRecords.find((r) => r.personId === personId && r.date === today);

    if (existing) {
      updateAttendanceRecord(existing.id, {
        checkInTime: existing.checkInTime || nowTime,
        status: existing.status === 'absent' || existing.status === 'leave' ? 'present' : existing.status
      });
    } else {
      addAttendanceRecord({
        personId,
        personName,
        personRole,
        date: today,
        checkInTime: nowTime,
        status: 'present',
        zone: zone || '',
        notes: 'تسجيل حضور مباشر'
      });
    }
    playAudioBeep('success');
  };

  const checkOutPerson = (recordId: string) => {
    const nowTime = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    updateAttendanceRecord(recordId, { checkOutTime: nowTime });
    playAudioBeep('beep');
  };

  const addAttendanceRecord = (data: Omit<AttendanceRecord, 'id'>): AttendanceRecord => {
    const newRecord: AttendanceRecord = {
      ...data,
      id: 'att-' + Date.now()
    };
    setAttendanceRecords((prev) => [newRecord, ...prev]);
    void dbUpsert('attendance_records', toDbAttendance(newRecord));
    return newRecord;
  };

  const updateAttendanceRecord = (id: string, data: Partial<AttendanceRecord>) => {
    setAttendanceRecords((prev) =>
      prev.map((r) => {
        if (r.id === id) {
          const updated = { ...r, ...data };
          void dbUpsert('attendance_records', toDbAttendance(updated));
          return updated;
        }
        return r;
      })
    );
  };

  const deleteAttendanceRecord = (id: string) => {
    setAttendanceRecords((prev) => prev.filter((r) => r.id !== id));
    void dbDelete('attendance_records', id);
  };

  // ==========================================
  // APP USERS CRUD
  // ==========================================
  const addAppUser = (data: Omit<AppUser, 'id' | 'createdAt'>): AppUser => {
    const newUser: AppUser = {
      ...data,
      id: 'usr-' + Date.now(),
      createdAt: new Date().toISOString().slice(0, 10)
    };
    setAppUsers((prev) => [newUser, ...prev]);
    void dbUpsert('app_users', toDbAppUser(newUser));
    return newUser;
  };

  const updateAppUser = (id: string, data: Partial<AppUser>) => {
    setAppUsers((prev) =>
      prev.map((u) => {
        if (u.id === id) {
          const updated = { ...u, ...data };
          void dbUpsert('app_users', toDbAppUser(updated));
          return updated;
        }
        return u;
      })
    );
  };

  const deleteAppUser = (id: string) => {
    setAppUsers((prev) => prev.filter((u) => u.id !== id));
    void dbDelete('app_users', id);
  };

  // Reset to default
  const resetToDefaultData = () => {
    setPickups(INITIAL_PICKUPS);
    setCouriers(INITIAL_COURIERS);
    setMerchants(INITIAL_MERCHANTS);
    setActivityLog(INITIAL_ACTIVITY_LOG);
    setCompanies(INITIAL_COMPANIES);
    setShipments(INITIAL_SHIPMENTS);
    setAttendanceRecords(INITIAL_ATTENDANCE);
    setAppUsers(INITIAL_APP_USERS);
    localStorage.removeItem('fastpickup_tasks_v2');
    localStorage.removeItem('fastpickup_couriers_v2');
    localStorage.removeItem('fastpickup_merchants_v2');
    localStorage.removeItem('fastpickup_activity_v2');
    localStorage.removeItem('fastpickup_companies_v2');
    localStorage.removeItem('fastpickup_shipments_v2');
    localStorage.removeItem('fastpickup_attendance_v2');
    localStorage.removeItem('fastpickup_users_v2');
    playAudioBeep('beep');
  };

  return (
    <PickupContext.Provider
      value={{
        pickups,
        couriers,
        merchants,
        activityLog,
        companies,
        shipments,
        attendanceRecords,
        appUsers,
        supabaseConnected,
        activeRole,
        selectedCourierId,
        mobileViewMode,
        soundEnabled,
        selectedCourier,
        currentSession,
        loginAsOwner,
        loginAsCourier,
        loginAsCompany,
        logout,
        setActiveRole,
        setSelectedCourierId,
        setMobileViewMode,
        setSoundEnabled,
        addNewPickup,
        bulkAssignPickups,
        assignCourierToPickup,
        updatePickupStatus,
        addScannedBarcode,
        removeScannedBarcode,
        completePickup,
        cancelPickup,
        deliverTaskToHub,
        addMerchant,
        updateMerchant,
        deleteMerchant,
        addCourier,
        updateCourier,
        deleteCourier,
        addCompany,
        updateCompany,
        deleteCompany,
        addShipment,
        bulkAddShipments,
        updateShipment,
        deleteShipment,
        checkInPerson,
        checkOutPerson,
        addAttendanceRecord,
        updateAttendanceRecord,
        deleteAttendanceRecord,
        addAppUser,
        updateAppUser,
        deleteAppUser,
        resetToDefaultData,
        playAudioBeep
      }}
    >
      {children}
    </PickupContext.Provider>
  );
};

export const usePickup = () => {
  const context = useContext(PickupContext);
  if (!context) {
    throw new Error('usePickup must be used within a PickupProvider');
  }
  return context;
};
