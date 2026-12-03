import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  deleteDeliveryFromSupabase,
  deleteMissionFromSupabase,
  factoryResetInSupabase,
  insertActivityToSupabase,
  insertAttendanceToSupabase,
  isSupabaseConfigured,
  loadDatabaseStateFromSupabase,
  loadFullStateFromSupabasePostgres,
  pushFullStateToSupabasePostgres,
  scheduleDatabaseStateSyncToSupabase,
  type SupabaseSyncResult,
  upsertAdminToSupabase,
  upsertCourierToSupabase,
  upsertDeliveryToSupabase,
  upsertDriverToSupabase,
  upsertEmployeeToSupabase,
  upsertMerchantToSupabase,
  upsertMissionToSupabase,
  upsertSettingsToSupabase,
} from './supabaseSync.ts';
import type {
  ActivityLogRecord,
  AttendanceRecord,
  CourierRecord,
  DatabaseState,
  DeliveryShipmentRecord,
  DeliveryStatus,
  DriverRecord,
  EmployeePermission,
  EmployeeRecord,
  MerchantRecord,
  MissionMediaItem,
  MissionRecord,
  MissionStatus,
  MissionType,
  PublicCourier,
  PublicDriver,
  PublicEmployee,
  PublicMerchant,
  ShipmentItem,
  SystemSettings,
  UserRole,
} from './types.ts';

export const IS_SERVERLESS = Boolean(
  process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.NOW_REGION,
);

let activeBaseDir = IS_SERVERLESS ? path.join(os.tmpdir(), 'fastpickup') : process.cwd();
export let DATA_DIR = path.resolve(activeBaseDir, 'data');
let DB_FILE = path.join(DATA_DIR, 'fastpickup-db.json');
export let UPLOADS_DIR = path.resolve(activeBaseDir, 'uploads');

let inMemoryDb: DatabaseState | null = null;
let warnedMissingTables = false;

export const ALL_EMPLOYEE_PERMISSIONS: EmployeePermission[] = [
  'qr_center',
  'pickup_orders',
  'pickups_returns',
  'deliveries',
  'field_radar',
  'route_nav',
  'warehouse',
  'warehouse_stock',
  'attendance',
  'archive_ops',
  'archive_cloud',
  'system_logs',
  'fleet_merchants',
  'diagnostics',
  'users_mgmt',
  'settings',
];

export const DEFAULT_SETTINGS: SystemSettings = {
  companyName: 'FastPickup',
  companyLogoEmoji: '🚚',
  companySubtitle: 'منظومة سحب البيك أب ومتابعة المناديب لحظياً',
  announcementBanner: '',
  loginWelcomeTitle: 'تسجيل الدخول إلى المنظومة',
  loginWelcomeSubtitle: 'بوابات منفصلة ومؤمنة للمالك والموظفين والمناديب والتجار',
  receiptHeaderText: 'إيصال استلام بيك أب رسمي — FastPickup',
  receiptFooterText: 'شكراً لتعاملكم معنا · يتم حفظ الصور والتوقيع في السحابة تلقائياً',
  dispatchNoteTemplate: 'تأكد من مراجعة عدد الطرود وتصوير المنتجات وتوقيع التاجر',
  whatsappTemplate:
    '*{receiptHeader}*\nالمتجر: {merchant}\nالنوع: {type}\nعدد الشحنات: {count} طرد\nإجمالي التحصيل: {cod}\nرقم الإيصال: {receipt}',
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
    'المكان مغلق أو لا يوجد رد',
    'العنوان غير مكتمل',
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

function ensureDirs() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
  } catch {
    const tmpBase = path.join(os.tmpdir(), 'fastpickup');
    if (activeBaseDir !== tmpBase) {
      activeBaseDir = tmpBase;
      DATA_DIR = path.resolve(activeBaseDir, 'data');
      DB_FILE = path.join(DATA_DIR, 'fastpickup-db.json');
      UPLOADS_DIR = path.resolve(activeBaseDir, 'uploads');
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (!fs.existsSync(UPLOADS_DIR)) {
        fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      }
    }
  }
}

function stateHasRecords(state: DatabaseState): boolean {
  return (
    Boolean(state.admin) ||
    state.couriers.length > 0 ||
    state.drivers.length > 0 ||
    state.employees.length > 0 ||
    state.merchants.length > 0 ||
    state.missions.length > 0 ||
    state.deliveries.length > 0 ||
    state.attendance.length > 0 ||
    state.activities.length > 0 ||
    state.settings.companyName !== DEFAULT_SETTINGS.companyName
  );
}

function normalizeDatabaseState(parsed: Partial<DatabaseState>): DatabaseState {
  return {
    admin: parsed.admin ?? null,
    couriers: Array.isArray(parsed.couriers) ? parsed.couriers : [],
    drivers: Array.isArray(parsed.drivers) ? parsed.drivers : [],
    employees: Array.isArray(parsed.employees) ? parsed.employees : [],
    merchants: Array.isArray(parsed.merchants) ? parsed.merchants : [],
    missions: Array.isArray(parsed.missions) ? parsed.missions : [],
    deliveries: Array.isArray(parsed.deliveries) ? parsed.deliveries : [],
    attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
    activities: Array.isArray(parsed.activities) ? parsed.activities : [],
    settings: {
      ...DEFAULT_SETTINGS,
      ...(parsed.settings ?? {}),
      customReasons: Array.isArray(parsed.settings?.customReasons)
        ? parsed.settings!.customReasons
        : [...DEFAULT_SETTINGS.customReasons],
      shipmentConditions: Array.isArray(parsed.settings?.shipmentConditions)
        ? parsed.settings!.shipmentConditions
        : [...DEFAULT_SETTINGS.shipmentConditions],
      warehouseZones: Array.isArray(parsed.settings?.warehouseZones)
        ? parsed.settings!.warehouseZones
        : [...DEFAULT_SETTINGS.warehouseZones],
    },
  };
}

function readDb(): DatabaseState {
  if (inMemoryDb) {
    return inMemoryDb;
  }
  ensureDirs();
  if (!fs.existsSync(DB_FILE)) {
    const empty = normalizeDatabaseState({});
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(empty, null, 2), 'utf8');
    } catch {
      // Keep inMemoryDb active even if ephemeral disk write fails
    }
    inMemoryDb = empty;
    return empty;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    inMemoryDb = normalizeDatabaseState(parsed);
    return inMemoryDb;
  } catch {
    inMemoryDb = normalizeDatabaseState({});
    return inMemoryDb;
  }
}

function writeDb(state: DatabaseState, skipCloudSnapshot = false): void {
  inMemoryDb = state;
  try {
    ensureDirs();
    const tempFile = `${DB_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tempFile, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tempFile, DB_FILE);
  } catch {
    // Ephemeral disk writes are best-effort in serverless environments; Supabase Postgres is authoritative
  }  if (!skipCloudSnapshot) {
    scheduleDatabaseStateSyncToSupabase(state);
  }
}

function checkSyncError(res: SupabaseSyncResult): string | null {
  if (res.ok) return null;
  if (res.missingTables) {
    if (!warnedMissingTables) {
      warnedMissingTables = true;
      console.warn('Supabase SQL tables not created yet — run /supabase/schema.sql in Supabase SQL Editor.');
    }
    return null;
  }
  return res.error || 'خطأ في الحفظ السحابي بقاعدة البيانات';
}

export async function hydrateFromSupabaseOnBoot(): Promise<boolean> {
  const local = readDb();
  if (!isSupabaseConfigured()) return false;

  // 1) Try authoritative Supabase PostgreSQL tables first
  const pg = await loadFullStateFromSupabasePostgres(DEFAULT_SETTINGS);
  if (pg.tablesReady && pg.state) {
    if (stateHasRecords(pg.state)) {
      writeDb(pg.state, true);
      console.log('Hydrated FastPickup state directly from Supabase PostgreSQL tables.');
      return true;
    }

    // Postgres tables exist & are empty: push local or Storage snapshot up so existing data isn't lost
    if (stateHasRecords(local)) {
      await pushFullStateToSupabasePostgres(local);
      console.log('Seeded Supabase PostgreSQL tables from local mirror.');
      return true;
    }

    const remoteSnap = await loadDatabaseStateFromSupabase();
    if (remoteSnap) {
      const normalized = normalizeDatabaseState(remoteSnap);
      if (stateHasRecords(normalized)) {
        writeDb(normalized, true);
        await pushFullStateToSupabasePostgres(normalized);
        console.log('Migrated FastPickup Storage backup into Supabase PostgreSQL tables.');
        return true;
      }
    }
    return false;
  }

  // 2) Tables not created yet -> fall back to Storage snapshot if local is empty
  if (stateHasRecords(local)) {
    scheduleDatabaseStateSyncToSupabase(local);
    return false;
  }

  const remote = await loadDatabaseStateFromSupabase();
  if (!remote) return false;

  const remoteNormalized = normalizeDatabaseState(remote);
  if (!stateHasRecords(remoteNormalized)) return false;

  writeDb(remoteNormalized, true);
  console.log('Restored FastPickup state from cloud backup snapshot.');
  return true;
}

export async function reloadStateFromSupabasePostgres(): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const pg = await loadFullStateFromSupabasePostgres(DEFAULT_SETTINGS);
  if (!pg.tablesReady || !pg.state) return false;
  writeDb(pg.state, true);
  return true;
}

export function exportDatabaseBackup(): DatabaseState {
  return readDb();
}

export async function importDatabaseBackup(
  raw: unknown,
): Promise<{ ok: true; state: DatabaseState } | { ok: false; error: string }> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'ملف النسخة الاحتياطية غير صالح.' };
  }
  const normalized = normalizeDatabaseState(raw as Partial<DatabaseState>);
  const syncRes = await pushFullStateToSupabasePostgres(normalized);
  const syncErr = checkSyncError(syncRes);
  if (syncErr) {
    return { ok: false, error: `تعذر حفظ النسخة الاحتياطية في Supabase: ${syncErr}` };
  }
  writeDb(normalized);
  return { ok: true, state: normalized };
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt ?? crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function toPublicCourier(c: CourierRecord): PublicCourier {
  return {
    id: c.id,
    username: c.username,
    fullName: c.fullName,
    phone: c.phone,
    zone: c.zone,
    driverName: c.driverName || '',
    driverPhone: c.driverPhone || '',
    vehiclePlate: c.vehiclePlate || '',
    vehicleType: c.vehicleType || '',
    lat: c.lat ?? 30.055,
    lng: c.lng ?? 31.335,
    heading: c.heading,
    speedKmh: c.speedKmh,
    gpsAccuracy: c.gpsAccuracy,
    gpsActive: c.gpsActive,
    lastSeenAt: c.lastSeenAt,
    isActive: c.isActive,
    createdAt: c.createdAt,
  };
}

export function toPublicDriver(d: DriverRecord): PublicDriver {
  return {
    id: d.id,
    username: d.username,
    fullName: d.fullName,
    phone: d.phone,
    vehicleType: d.vehicleType || 'سيارة نقل / فان',
    vehiclePlate: d.vehiclePlate || '',
    isActive: d.isActive,
    createdAt: d.createdAt,
  };
}

export function toPublicEmployee(e: EmployeeRecord): PublicEmployee {
  return {
    id: e.id,
    username: e.username,
    fullName: e.fullName,
    phone: e.phone,
    jobTitle: e.jobTitle,
    permissions: Array.isArray(e.permissions) ? e.permissions : [],
    trackAccountCode: e.trackAccountCode,
    isActive: e.isActive,
    createdAt: e.createdAt,
  };
}

export function toPublicMerchant(m: MerchantRecord): PublicMerchant {
  return {
    id: m.id,
    username: m.username,
    fullName: m.fullName,
    phone: m.phone,
    address: m.address,
    zone: m.zone,
    trackAccountCode: m.trackAccountCode,
    isActive: m.isActive,
    createdAt: m.createdAt,
  };
}

export function findMediaStoragePath(filename: string): string | null {
  const db = readDb();
  for (const m of db.missions) {
    const found = m.media.find((item) => item.filename === filename);
    if (found) return found.storagePath || `missions/${m.id}/${filename}`;
  }
  for (const d of db.deliveries) {
    const found = d.media.find((item) => item.filename === filename);
    if (found) return found.storagePath || `missions/${d.id}/${filename}`;
  }
  return null;
}

export function getFreshAuthUser(userId: string, role: UserRole) {
  const db = readDb();
  if (role === 'admin') {
    return {
      id: 'admin-root',
      username: db.admin?.username || 'admin',
      fullName: db.admin?.fullName || 'المالك ومدير العمليات',
      role: 'admin' as const,
      permissions: [...ALL_EMPLOYEE_PERMISSIONS],
    };
  }
  if (role === 'employee') {
    const emp = db.employees.find((e) => e.id === userId);
    if (!emp || !emp.isActive) return null;
    return {
      id: emp.id,
      username: emp.username,
      fullName: emp.fullName,
      role: 'employee' as const,
      phone: emp.phone,
      jobTitle: emp.jobTitle,
      permissions: emp.permissions,
      trackAccountCode: emp.trackAccountCode,
    };
  }
  if (role === 'courier') {
    const c = db.couriers.find((x) => x.id === userId);
    if (!c || !c.isActive) return null;
    return {
      id: c.id,
      username: c.username,
      fullName: c.fullName,
      role: 'courier' as const,
      phone: c.phone,
      zone: c.zone,
      driverName: c.driverName || '',
      driverPhone: c.driverPhone || '',
      vehiclePlate: c.vehiclePlate || '',
      vehicleType: c.vehicleType || '',
      lat: c.lat ?? 30.055,
      lng: c.lng ?? 31.335,
      heading: c.heading,
      speedKmh: c.speedKmh,
      gpsAccuracy: c.gpsAccuracy,
      gpsActive: c.gpsActive,
    };
  }
  if (role === 'driver') {
    const d = db.drivers.find((x) => x.id === userId);
    if (!d || !d.isActive) return null;
    return {
      id: d.id,
      username: d.username,
      fullName: d.fullName,
      role: 'driver' as const,
      phone: d.phone,
      vehiclePlate: d.vehiclePlate,
      vehicleType: d.vehicleType,
    };
  }
  if (role === 'merchant') {
    const m = db.merchants.find((x) => x.id === userId);
    if (!m || !m.isActive) return null;
    return {
      id: m.id,
      username: m.username,
      fullName: m.fullName,
      role: 'merchant' as const,
      phone: m.phone,
      zone: m.zone,
      address: m.address,
      trackAccountCode: m.trackAccountCode,
    };
  }
  return null;
}

export async function logActivity(input: {
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  actionType: string;
  summary: string;
  targetId?: string;
}): Promise<ActivityLogRecord> {
  const db = readDb();
  const entry: ActivityLogRecord = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    actorId: input.actorId,
    actorName: input.actorName,
    actorRole: input.actorRole,
    actionType: input.actionType,
    summary: input.summary,
    targetId: input.targetId,
  };
  db.activities.unshift(entry);
  if (db.activities.length > 500) {
    db.activities = db.activities.slice(0, 500);
  }
  writeDb(db);
  await insertActivityToSupabase(entry);
  return entry;
}

export function listActivities(): ActivityLogRecord[] {
  return readDb().activities;
}

export function isAdminClaimed(): boolean {
  if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) {
    return true;
  }
  const db = readDb();
  return db.admin !== null;
}

export async function claimAdminAccount(
  username: string,
  password: string,
  fullName: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) {
    return { ok: false, error: 'تم تعيين كلمة مرور المالك عبر إعدادات الخادم بالفعل.' };
  }
  const db = readDb();
  if (db.admin !== null) {
    return { ok: false, error: 'تم إعداد حساب المالك مسبقاً ولا يمكن إعادة تعيينه.' };
  }
  const { hash, salt } = hashPassword(password);
  const adminRecord = {
    username: username.trim().toLowerCase(),
    fullName: fullName.trim() || 'المالك ومدير العمليات',
    passwordHash: hash,
    salt,
    createdAt: new Date().toISOString(),
  };
  const syncErr = checkSyncError(await upsertAdminToSupabase(adminRecord));
  if (syncErr) return { ok: false, error: syncErr };

  db.admin = adminRecord;
  writeDb(db);
  return { ok: true };
}

export async function updateOwnerCredentials(input: {
  currentPassword: string;
  newUsername?: string;
  newPassword?: string;
  fullName?: string;
}): Promise<{ ok: true; username: string; fullName: string } | { ok: false; error: string }> {
  const db = readDb();
  const envPass = process.env.ADMIN_PASSCODE?.trim();

  let verified = false;
  if (db.admin && verifyPassword(input.currentPassword, db.admin.passwordHash, db.admin.salt)) {
    verified = true;
  } else if (envPass && envPass.length > 0) {
    const a = Buffer.from(input.currentPassword, 'utf8');
    const b = Buffer.from(envPass, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      verified = true;
    }
  }

  if (!verified) {
    return { ok: false, error: 'كلمة المرور الحالية غير صحيحة.' };
  }

  const nextUsername =
    typeof input.newUsername === 'string' && input.newUsername.trim().length > 0
      ? input.newUsername.trim().toLowerCase()
      : db.admin?.username || 'admin';

  if (!/^[a-z0-9_.-]{3,32}$/.test(nextUsername)) {
    return { ok: false, error: 'اسم المستخدم يجب أن يكون بالإنجليزية (3-32 حرفاً، أحرف وأرقام فقط).' };
  }

  const collision =
    db.couriers.some((c) => c.username === nextUsername) ||
    db.drivers.some((d) => d.username === nextUsername) ||
    db.employees.some((e) => e.username === nextUsername) ||
    db.merchants.some((m) => m.username === nextUsername);
  if (collision) {
    return { ok: false, error: 'اسم المستخدم الجديد مستخدم بالفعل لحساب آخر.' };
  }

  const nextFullName =
    typeof input.fullName === 'string' && input.fullName.trim().length > 0
      ? input.fullName.trim()
      : db.admin?.fullName || 'المالك ومدير العمليات';

  let passwordHash = db.admin?.passwordHash || '';
  let salt = db.admin?.salt || '';

  if (typeof input.newPassword === 'string' && input.newPassword.length > 0) {
    if (input.newPassword.length < 6) {
      return { ok: false, error: 'كلمة المرور الجديدة يجب أن لا تقل عن 6 أحرف.' };
    }
    const hashed = hashPassword(input.newPassword);
    passwordHash = hashed.hash;
    salt = hashed.salt;
  } else if (!passwordHash || !salt) {
    const hashed = hashPassword(input.currentPassword);
    passwordHash = hashed.hash;
    salt = hashed.salt;
  }

  const nextAdmin = {
    username: nextUsername,
    fullName: nextFullName,
    passwordHash,
    salt,
    createdAt: db.admin?.createdAt || new Date().toISOString(),
  };

  const syncErr = checkSyncError(await upsertAdminToSupabase(nextAdmin));
  if (syncErr) return { ok: false, error: syncErr };

  db.admin = nextAdmin;
  writeDb(db);
  return { ok: true, username: nextAdmin.username, fullName: nextAdmin.fullName };
}

export type LoginPortal = 'staff' | 'courier' | 'merchant';

export async function authenticateUser(
  username: string,
  password: string,
  portal?: LoginPortal,
): Promise<
  | {
      ok: true;
      user: {
        id: string;
        username: string;
        fullName: string;
        role: UserRole;
        phone?: string;
        zone?: string;
        address?: string;
        driverName?: string;
        driverPhone?: string;
        vehiclePlate?: string;
        vehicleType?: string;
        jobTitle?: string;
        permissions?: EmployeePermission[];
        trackAccountCode?: string;
        lat?: number;
        lng?: number;
        heading?: number;
        speedKmh?: number;
        gpsAccuracy?: number;
        gpsActive?: boolean;
      };
    }
  | { ok: false; error: string }
> {
  const cleanUser = username.trim().toLowerCase();
  const db = readDb();

  // 1) Staff Portal (Owner + Employees on same portal)
  if (!portal || portal === 'staff') {
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass && envPass.length > 0 && (cleanUser === 'admin' || (db.admin && cleanUser === db.admin.username))) {
      const a = Buffer.from(password, 'utf8');
      const b = Buffer.from(envPass, 'utf8');
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        return {
          ok: true,
          user: {
            id: 'admin-root',
            username: cleanUser,
            fullName: db.admin?.fullName || 'المالك ومدير العمليات',
            role: 'admin',
            permissions: [...ALL_EMPLOYEE_PERMISSIONS],
          },
        };
      }
    }

    if (db.admin && cleanUser === db.admin.username) {
      if (verifyPassword(password, db.admin.passwordHash, db.admin.salt)) {
        return {
          ok: true,
          user: {
            id: 'admin-root',
            username: db.admin.username,
            fullName: db.admin.fullName,
            role: 'admin',
            permissions: [...ALL_EMPLOYEE_PERMISSIONS],
          },
        };
      }
      return { ok: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' };
    }

    const employee = db.employees.find((e) => e.username === cleanUser);
    if (employee) {
      if (!employee.isActive) {
        return { ok: false, error: 'تم إيقاف حساب الموظف من قِبل المالك.' };
      }
      if (!verifyPassword(password, employee.passwordHash, employee.salt)) {
        return { ok: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' };
      }
      return {
        ok: true,
        user: {
          id: employee.id,
          username: employee.username,
          fullName: employee.fullName,
          role: 'employee',
          phone: employee.phone,
          jobTitle: employee.jobTitle,
          permissions: employee.permissions,
          trackAccountCode: employee.trackAccountCode,
        },
      };
    }

    if (portal === 'staff') {
      return { ok: false, error: 'بيانات المالك أو الموظف غير صحيحة.' };
    }
  }

  // 2) Courier & Driver Field Portal
  if (!portal || portal === 'courier') {
    const courier = db.couriers.find((c) => c.username === cleanUser);
    if (courier) {
      if (!courier.isActive) {
        return { ok: false, error: 'تم إيقاف حساب المندوب من قِبل الإدارة.' };
      }
      if (!verifyPassword(password, courier.passwordHash, courier.salt)) {
        return { ok: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' };
      }
      courier.lastSeenAt = new Date().toISOString();
      writeDb(db);
      await upsertCourierToSupabase(courier);
      return {
        ok: true,
        user: {
          id: courier.id,
          username: courier.username,
          fullName: courier.fullName,
          role: 'courier',
          phone: courier.phone,
          zone: courier.zone,
          driverName: courier.driverName || '',
          driverPhone: courier.driverPhone || '',
          vehiclePlate: courier.vehiclePlate || '',
          vehicleType: courier.vehicleType || '',
          lat: courier.lat ?? 30.055,
          lng: courier.lng ?? 31.335,
          heading: courier.heading,
          speedKmh: courier.speedKmh,
          gpsAccuracy: courier.gpsAccuracy,
          gpsActive: courier.gpsActive,
        },
      };
    }

    const driver = db.drivers.find((d) => d.username === cleanUser);
    if (driver) {
      if (!driver.isActive) {
        return { ok: false, error: 'تم إيقاف حساب السائق من قِبل الإدارة.' };
      }
      if (!verifyPassword(password, driver.passwordHash, driver.salt)) {
        return { ok: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' };
      }
      return {
        ok: true,
        user: {
          id: driver.id,
          username: driver.username,
          fullName: driver.fullName,
          role: 'driver',
          phone: driver.phone,
          vehiclePlate: driver.vehiclePlate,
          vehicleType: driver.vehicleType,
        },
      };
    }

    if (portal === 'courier') {
      return { ok: false, error: 'بيانات دخول المندوب أو السائق غير صحيحة (تأكد من اختيار البوابة المناسبة).' };
    }
  }

  // 3) Merchant Portal
  if (!portal || portal === 'merchant') {
    const merchant = db.merchants.find((m) => m.username === cleanUser);
    if (merchant) {
      if (!merchant.isActive) {
        return { ok: false, error: 'تم إيقاف حساب التاجر من قِبل الإدارة.' };
      }
      if (!verifyPassword(password, merchant.passwordHash, merchant.salt)) {
        return { ok: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' };
      }
      return {
        ok: true,
        user: {
          id: merchant.id,
          username: merchant.username,
          fullName: merchant.fullName,
          role: 'merchant',
          phone: merchant.phone,
          zone: merchant.zone,
          address: merchant.address,
          trackAccountCode: merchant.trackAccountCode,
        },
      };
    }
    if (portal === 'merchant') {
      return { ok: false, error: 'بيانات دخول التاجر غير صحيحة.' };
    }
  }

  return { ok: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' };
}

function isUsernameTaken(db: DatabaseState, cleanUsername: string): boolean {
  if (cleanUsername === 'admin' || (db.admin && db.admin.username === cleanUsername)) return true;
  if (db.couriers.some((c) => c.username === cleanUsername)) return true;
  if (db.drivers.some((d) => d.username === cleanUsername)) return true;
  if (db.employees.some((e) => e.username === cleanUsername)) return true;
  if (db.merchants.some((m) => m.username === cleanUsername)) return true;
  return false;
}

export function listCouriers(): PublicCourier[] {
  return readDb().couriers.map(toPublicCourier);
}

export async function createCourier(input: {
  username: string;
  password: string;
  fullName: string;
  phone: string;
  zone: string;
  driverName?: string;
  driverPhone?: string;
  vehiclePlate?: string;
  vehicleType?: string;
}): Promise<{ ok: true; courier: PublicCourier } | { ok: false; error: string }> {
  const cleanUsername = input.username.trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,32}$/.test(cleanUsername)) {
    return { ok: false, error: 'اسم المستخدم يجب أن يكون بالإنجليزية (3-32 حرفاً، أحرف وأرقام فقط).' };
  }
  if (input.password.length < 6) {
    return { ok: false, error: 'كلمة المرور يجب أن لا تقل عن 6 أحرف.' };
  }

  const db = readDb();
  if (isUsernameTaken(db, cleanUsername)) {
    return { ok: false, error: 'اسم المستخدم مستخدم بالفعل لحساب آخر.' };
  }

  const { hash, salt } = hashPassword(input.password);
  const offset = db.couriers.length * 0.018;
  const courier: CourierRecord = {
    id: crypto.randomUUID(),
    username: cleanUsername,
    fullName: input.fullName.trim(),
    phone: input.phone.trim(),
    zone: input.zone.trim(),
    driverName: input.driverName?.trim() || '',
    driverPhone: input.driverPhone?.trim() || '',
    vehiclePlate: input.vehiclePlate?.trim() || '',
    vehicleType: input.vehicleType?.trim() || '',
    lat: 30.045 + (offset % 0.06),
    lng: 31.235 + (offset % 0.09),
    passwordHash: hash,
    salt,
    isActive: true,
    createdAt: new Date().toISOString(),
  };

  const syncErr = checkSyncError(await upsertCourierToSupabase(courier));
  if (syncErr) return { ok: false, error: syncErr };

  db.couriers.unshift(courier);
  writeDb(db);
  return { ok: true, courier: toPublicCourier(courier) };
}

export function listDrivers(): PublicDriver[] {
  return readDb().drivers.map(toPublicDriver);
}

export async function createDriver(input: {
  username: string;
  password: string;
  fullName: string;
  phone: string;
  vehicleType: string;
  vehiclePlate: string;
}): Promise<{ ok: true; driver: PublicDriver } | { ok: false; error: string }> {
  const cleanUsername = input.username.trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,32}$/.test(cleanUsername)) {
    return { ok: false, error: 'اسم المستخدم يجب أن يكون بالإنجليزية (3-32 حرفاً، أحرف وأرقام فقط).' };
  }
  if (input.password.length < 6) {
    return { ok: false, error: 'كلمة المرور يجب أن لا تقل عن 6 أحرف.' };
  }

  const db = readDb();
  if (isUsernameTaken(db, cleanUsername)) {
    return { ok: false, error: 'اسم المستخدم مستخدم بالفعل لحساب آخر.' };
  }

  const { hash, salt } = hashPassword(input.password);
  const driver: DriverRecord = {
    id: crypto.randomUUID(),
    username: cleanUsername,
    fullName: input.fullName.trim(),
    phone: input.phone.trim(),
    vehicleType: input.vehicleType.trim() || 'سيارة نقل / فان',
    vehiclePlate: input.vehiclePlate.trim(),
    passwordHash: hash,
    salt,
    isActive: true,
    createdAt: new Date().toISOString(),
  };

  const syncErr = checkSyncError(await upsertDriverToSupabase(driver));
  if (syncErr) return { ok: false, error: syncErr };

  db.drivers.unshift(driver);
  writeDb(db);
  return { ok: true, driver: toPublicDriver(driver) };
}

export async function updateDriver(
  id: string,
  patch: {
    isActive?: boolean;
    password?: string;
    phone?: string;
    vehicleType?: string;
    vehiclePlate?: string;
  },
): Promise<{ ok: true; driver: PublicDriver } | { ok: false; error: string }> {
  const db = readDb();
  const idx = db.drivers.findIndex((d) => d.id === id);
  if (idx === -1) return { ok: false, error: 'السائق غير موجود.' };
  const target = { ...db.drivers[idx] };
  if (typeof patch.isActive === 'boolean') target.isActive = patch.isActive;
  if (typeof patch.phone === 'string') target.phone = patch.phone.trim();
  if (typeof patch.vehicleType === 'string' && patch.vehicleType.trim()) {
    target.vehicleType = patch.vehicleType.trim();
  }
  if (typeof patch.vehiclePlate === 'string') {
    target.vehiclePlate = patch.vehiclePlate.trim();
  }
  if (typeof patch.password === 'string' && patch.password.length > 0) {
    if (patch.password.length < 6) {
      return { ok: false, error: 'كلمة المرور الجديدة يجب أن لا تقل عن 6 أحرف.' };
    }
    const { hash, salt } = hashPassword(patch.password);
    target.passwordHash = hash;
    target.salt = salt;
  }

  const syncErr = checkSyncError(await upsertDriverToSupabase(target));
  if (syncErr) return { ok: false, error: syncErr };

  db.drivers[idx] = target;
  writeDb(db);
  return { ok: true, driver: toPublicDriver(target) };
}

export async function updateCourier(
  id: string,
  patch: {
    isActive?: boolean;
    password?: string;
    zone?: string;
    phone?: string;
    driverName?: string;
    driverPhone?: string;
    vehiclePlate?: string;
    vehicleType?: string;
    lat?: number;
    lng?: number;
    heading?: number;
    speedKmh?: number;
    gpsAccuracy?: number;
    gpsActive?: boolean;
  },
): Promise<{ ok: true; courier: PublicCourier } | { ok: false; error: string }> {
  const db = readDb();
  const idx = db.couriers.findIndex((c) => c.id === id);
  if (idx === -1) {
    return { ok: false, error: 'المندوب غير موجود.' };
  }
  const target = { ...db.couriers[idx] };
  if (typeof patch.isActive === 'boolean') target.isActive = patch.isActive;
  if (typeof patch.zone === 'string') target.zone = patch.zone.trim();
  if (typeof patch.phone === 'string') target.phone = patch.phone.trim();
  if (typeof patch.driverName === 'string') target.driverName = patch.driverName.trim();
  if (typeof patch.driverPhone === 'string') target.driverPhone = patch.driverPhone.trim();
  if (typeof patch.vehiclePlate === 'string' && patch.vehiclePlate.trim()) {
    target.vehiclePlate = patch.vehiclePlate.trim();
  }
  if (typeof patch.vehicleType === 'string' && patch.vehicleType.trim()) {
    target.vehicleType = patch.vehicleType.trim();
  }
  if (typeof patch.lat === 'number' && Number.isFinite(patch.lat)) target.lat = patch.lat;
  if (typeof patch.lng === 'number' && Number.isFinite(patch.lng)) target.lng = patch.lng;
  if (typeof patch.heading === 'number' && Number.isFinite(patch.heading)) target.heading = patch.heading;
  if (typeof patch.speedKmh === 'number' && Number.isFinite(patch.speedKmh)) target.speedKmh = patch.speedKmh;
  if (typeof patch.gpsAccuracy === 'number' && Number.isFinite(patch.gpsAccuracy)) target.gpsAccuracy = patch.gpsAccuracy;
  if (typeof patch.gpsActive === 'boolean') target.gpsActive = patch.gpsActive;
  target.lastSeenAt = new Date().toISOString();

  if (typeof patch.password === 'string' && patch.password.length > 0) {
    if (patch.password.length < 6) {
      return { ok: false, error: 'كلمة المرور الجديدة يجب أن لا تقل عن 6 أحرف.' };
    }
    const { hash, salt } = hashPassword(patch.password);
    target.passwordHash = hash;
    target.salt = salt;
  }

  const syncErr = checkSyncError(await upsertCourierToSupabase(target));
  if (syncErr) return { ok: false, error: syncErr };

  db.couriers[idx] = target;
  writeDb(db);
  return { ok: true, courier: toPublicCourier(target) };
}

export function listEmployees(): PublicEmployee[] {
  return readDb().employees.map(toPublicEmployee);
}

export async function createEmployee(input: {
  username: string;
  password: string;
  fullName: string;
  phone: string;
  jobTitle: string;
  permissions: EmployeePermission[];
  trackAccountCode?: string;
}): Promise<{ ok: true; employee: PublicEmployee } | { ok: false; error: string }> {
  const cleanUsername = input.username.trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,32}$/.test(cleanUsername)) {
    return { ok: false, error: 'اسم المستخدم يجب أن يكون بالإنجليزية (3-32 حرفاً).' };
  }
  if (input.password.length < 6) {
    return { ok: false, error: 'كلمة المرور يجب أن لا تقل عن 6 أحرف.' };
  }
  const db = readDb();
  if (isUsernameTaken(db, cleanUsername)) {
    return { ok: false, error: 'اسم المستخدم مستخدم بالفعل لحساب آخر.' };
  }

  const { hash, salt } = hashPassword(input.password);
  const validPerms = (Array.isArray(input.permissions) ? input.permissions : []).filter((p) =>
    ALL_EMPLOYEE_PERMISSIONS.includes(p),
  );
  const employee: EmployeeRecord = {
    id: crypto.randomUUID(),
    username: cleanUsername,
    fullName: input.fullName.trim(),
    phone: input.phone.trim(),
    jobTitle: input.jobTitle.trim() || 'مشرف تشغيل',
    permissions: validPerms.length > 0 ? validPerms : ['pickup_orders', 'pickups_returns', 'deliveries', 'attendance'],
    trackAccountCode: input.trackAccountCode?.trim().toUpperCase() || undefined,
    passwordHash: hash,
    salt,
    isActive: true,
    createdAt: new Date().toISOString(),
  };

  const syncErr = checkSyncError(await upsertEmployeeToSupabase(employee));
  if (syncErr) return { ok: false, error: syncErr };

  db.employees.unshift(employee);
  writeDb(db);
  return { ok: true, employee: toPublicEmployee(employee) };
}

export async function updateEmployee(
  id: string,
  patch: {
    isActive?: boolean;
    password?: string;
    jobTitle?: string;
    phone?: string;
    permissions?: EmployeePermission[];
    trackAccountCode?: string;
  },
): Promise<{ ok: true; employee: PublicEmployee } | { ok: false; error: string }> {
  const db = readDb();
  const idx = db.employees.findIndex((e) => e.id === id);
  if (idx === -1) return { ok: false, error: 'الموظف غير موجود.' };
  const target = { ...db.employees[idx] };
  if (typeof patch.isActive === 'boolean') target.isActive = patch.isActive;
  if (typeof patch.jobTitle === 'string') target.jobTitle = patch.jobTitle.trim();
  if (typeof patch.phone === 'string') target.phone = patch.phone.trim();
  if (typeof patch.trackAccountCode === 'string') {
    target.trackAccountCode = patch.trackAccountCode.trim().toUpperCase() || undefined;
  }
  if (Array.isArray(patch.permissions)) {
    target.permissions = patch.permissions.filter((p) => ALL_EMPLOYEE_PERMISSIONS.includes(p));
  }
  if (typeof patch.password === 'string' && patch.password.length > 0) {
    if (patch.password.length < 6) {
      return { ok: false, error: 'كلمة المرور يجب أن لا تقل عن 6 أحرف.' };
    }
    const { hash, salt } = hashPassword(patch.password);
    target.passwordHash = hash;
    target.salt = salt;
  }

  const syncErr = checkSyncError(await upsertEmployeeToSupabase(target));
  if (syncErr) return { ok: false, error: syncErr };

  db.employees[idx] = target;
  writeDb(db);
  return { ok: true, employee: toPublicEmployee(target) };
}

export function listMerchants(): PublicMerchant[] {
  return readDb().merchants.map(toPublicMerchant);
}

export async function createMerchant(input: {
  username: string;
  password: string;
  fullName: string;
  phone: string;
  address: string;
  zone: string;
  trackAccountCode?: string;
}): Promise<{ ok: true; merchant: PublicMerchant } | { ok: false; error: string }> {
  const cleanUsername = input.username.trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,32}$/.test(cleanUsername)) {
    return { ok: false, error: 'اسم المستخدم يجب أن يكون بالإنجليزية (3-32 حرفاً).' };
  }
  if (input.password.length < 6) {
    return { ok: false, error: 'كلمة المرور يجب أن لا تقل عن 6 أحرف.' };
  }
  const db = readDb();
  if (isUsernameTaken(db, cleanUsername)) {
    return { ok: false, error: 'اسم المستخدم مستخدم بالفعل لحساب آخر.' };
  }

  const { hash, salt } = hashPassword(input.password);
  const trackCode =
    input.trackAccountCode?.trim().toUpperCase() || `TRK-${Math.floor(1000 + Math.random() * 9000)}`;

  const merchant: MerchantRecord = {
    id: crypto.randomUUID(),
    username: cleanUsername,
    fullName: input.fullName.trim(),
    phone: input.phone.trim(),
    address: input.address.trim(),
    zone: input.zone.trim(),
    trackAccountCode: trackCode,
    passwordHash: hash,
    salt,
    isActive: true,
    createdAt: new Date().toISOString(),
  };

  const syncErr = checkSyncError(await upsertMerchantToSupabase(merchant));
  if (syncErr) return { ok: false, error: syncErr };

  db.merchants.unshift(merchant);
  writeDb(db);
  return { ok: true, merchant: toPublicMerchant(merchant) };
}

export async function updateMerchant(
  id: string,
  patch: {
    isActive?: boolean;
    password?: string;
    phone?: string;
    address?: string;
    zone?: string;
    trackAccountCode?: string;
  },
): Promise<{ ok: true; merchant: PublicMerchant } | { ok: false; error: string }> {
  const db = readDb();
  const idx = db.merchants.findIndex((m) => m.id === id);
  if (idx === -1) return { ok: false, error: 'التاجر غير موجود.' };
  const target = { ...db.merchants[idx] };
  if (typeof patch.isActive === 'boolean') target.isActive = patch.isActive;
  if (typeof patch.phone === 'string') target.phone = patch.phone.trim();
  if (typeof patch.address === 'string') target.address = patch.address.trim();
  if (typeof patch.zone === 'string') target.zone = patch.zone.trim();
  if (typeof patch.trackAccountCode === 'string' && patch.trackAccountCode.trim()) {
    target.trackAccountCode = patch.trackAccountCode.trim().toUpperCase();
  }
  if (typeof patch.password === 'string' && patch.password.length > 0) {
    if (patch.password.length < 6) {
      return { ok: false, error: 'كلمة المرور يجب أن لا تقل عن 6 أحرف.' };
    }
    const { hash, salt } = hashPassword(patch.password);
    target.passwordHash = hash;
    target.salt = salt;
  }

  const syncErr = checkSyncError(await upsertMerchantToSupabase(target));
  if (syncErr) return { ok: false, error: syncErr };

  db.merchants[idx] = target;
  writeDb(db);
  return { ok: true, merchant: toPublicMerchant(target) };
}

export function listMissions(filter?: {
  courierId?: string;
  participantId?: string;
  merchantId?: string;
}): MissionRecord[] {
  const db = readDb();
  let list = db.missions;
  if (filter?.participantId) {
    list = list.filter((m) => m.courierId === filter.participantId || m.driverId === filter.participantId);
  } else if (filter?.courierId) {
    list = list.filter((m) => m.courierId === filter.courierId);
  }
  if (filter?.merchantId) {
    list = list.filter((m) => m.merchantId === filter.merchantId);
  }
  return list;
}

export function getMissionById(missionId: string): MissionRecord | null {
  return readDb().missions.find((m) => m.id === missionId) ?? null;
}

export async function createMission(input: {
  id?: string;
  courierId?: string | null;
  driverId?: string | null;
  merchantId?: string | null;
  missionType: MissionType;
  merchantName: string;
  merchantPhone: string;
  address: string;
  locationUrl?: string;
  expectedCount: number;
  notes: string;
  trackCode?: string;
  lat?: number;
  lng?: number;
  shipments?: Array<{
    trackingNumber: string;
    customerName: string;
    address: string;
    codAmount: number;
    scannedByAi?: boolean;
  }>;
  media?: MissionMediaItem[];
}): Promise<{ ok: true; mission: MissionRecord } | { ok: false; error: string }> {
  const db = readDb();
  let assignedCourier: CourierRecord | null = null;
  if (input.courierId && input.courierId.trim().length > 0) {
    assignedCourier = db.couriers.find((c) => c.id === input.courierId) ?? null;
    if (!assignedCourier) return { ok: false, error: 'المندوب المختار غير موجود.' };
    if (!assignedCourier.isActive) return { ok: false, error: 'حساب المندوب موقوف حالياً.' };
  }

  let assignedDriver: DriverRecord | null = null;
  if (input.driverId && input.driverId.trim().length > 0) {
    assignedDriver = db.drivers.find((d) => d.id === input.driverId) ?? null;
    if (!assignedDriver) return { ok: false, error: 'السائق المختار غير موجود.' };
    if (!assignedDriver.isActive) return { ok: false, error: 'حساب السائق موقوف حالياً.' };
  }

  let linkedMerchant: MerchantRecord | null = null;
  if (input.merchantId && input.merchantId.trim().length > 0) {
    linkedMerchant = db.merchants.find((m) => m.id === input.merchantId) ?? null;
  }

  const now = new Date().toISOString();
  const codeNum = Math.floor(1000 + Math.random() * 9000);
  const prefix = input.missionType === 'return' ? 'RET' : input.missionType === 'pull' ? 'PUL' : 'PK';
  const shipments: ShipmentItem[] = (input.shipments ?? []).map((s) => ({
    id: crypto.randomUUID(),
    trackingNumber: String(s.trackingNumber || '').trim(),
    customerName: String(s.customerName || '').trim(),
    address: String(s.address || '').trim(),
    codAmount: Math.max(0, Number(s.codAmount) || 0),
    scannedByAi: Boolean(s.scannedByAi),
    createdAt: now,
  }));

  const mission: MissionRecord = {
    id: input.id || crypto.randomUUID(),
    missionCode: `${prefix}-${codeNum}`,
    missionType: input.missionType,
    status: assignedCourier ? 'assigned' : 'pending',
    courierId: assignedCourier ? assignedCourier.id : null,
    courierName: assignedCourier ? assignedCourier.fullName : '',
    driverId: assignedDriver ? assignedDriver.id : null,
    driverName: assignedDriver ? assignedDriver.fullName : '',
    driverPhone: assignedDriver ? assignedDriver.phone : '',
    vehiclePlate: assignedDriver ? assignedDriver.vehiclePlate : '',
    merchantId: linkedMerchant ? linkedMerchant.id : input.merchantId ?? null,
    merchantName: input.merchantName.trim(),
    merchantPhone: input.merchantPhone.trim(),
    address: input.address.trim(),
    expectedCount: Math.max(1, Number(input.expectedCount) || shipments.length || 1),
    notes: input.notes.trim(),
    trackCode: input.trackCode?.trim().toUpperCase() || linkedMerchant?.trackAccountCode,
    locationUrl: input.locationUrl?.trim() || undefined,
    lat: typeof input.lat === 'number' && Number.isFinite(input.lat) ? input.lat : 30.03 + Math.random() * 0.055,
    lng: typeof input.lng === 'number' && Number.isFinite(input.lng) ? input.lng : 31.21 + Math.random() * 0.11,
    shipments,
    media: input.media ?? [],
    totalCod: shipments.reduce((acc, s) => acc + s.codAmount, 0),
    createdAt: now,
  };

  const syncErr = checkSyncError(await upsertMissionToSupabase(mission));
  if (syncErr) return { ok: false, error: syncErr };

  db.missions.unshift(mission);
  writeDb(db);
  return { ok: true, mission };
}

export async function assignMissionCourier(
  missionId: string,
  courierId: string,
  driverId?: string | null,
): Promise<{ ok: true; mission: MissionRecord } | { ok: false; error: string }> {
  const db = readDb();
  const idx = db.missions.findIndex((m) => m.id === missionId);
  if (idx === -1) return { ok: false, error: 'المهمة غير موجودة.' };
  const courier = db.couriers.find((c) => c.id === courierId);
  if (!courier) return { ok: false, error: 'المندوب المختار غير موجود.' };
  if (!courier.isActive) return { ok: false, error: 'حساب المندوب موقوف حالياً.' };

  const mission = { ...db.missions[idx] };
  mission.courierId = courier.id;
  mission.courierName = courier.fullName;

  if (driverId !== undefined) {
    if (driverId && driverId.trim().length > 0) {
      const driver = db.drivers.find((d) => d.id === driverId.trim());
      if (!driver) return { ok: false, error: 'السائق المختار غير موجود.' };
      if (!driver.isActive) return { ok: false, error: 'حساب السائق موقوف حالياً.' };
      mission.driverId = driver.id;
      mission.driverName = driver.fullName;
      mission.driverPhone = driver.phone;
      mission.vehiclePlate = driver.vehiclePlate;
    } else {
      mission.driverId = null;
      mission.driverName = '';
      mission.driverPhone = '';
      mission.vehiclePlate = '';
    }
  }

  if (mission.status === 'pending' || mission.status === 'postponed' || mission.status === 'merchant_not_ready') {
    mission.status = 'assigned';
  }

  const syncErr = checkSyncError(await upsertMissionToSupabase(mission));
  if (syncErr) return { ok: false, error: syncErr };

  db.missions[idx] = mission;
  writeDb(db);
  return { ok: true, mission };
}

export async function updateMissionStatus(
  missionId: string,
  courierId: string | null,
  status: MissionStatus,
  extra?: {
    statusReason?: string;
    postponedTo?: string;
    warehouseRack?: string;
    mediaItem?: MissionMediaItem;
    archived?: boolean;
  },
): Promise<{ ok: true; mission: MissionRecord } | { ok: false; error: string }> {
  const db = readDb();
  const idx = db.missions.findIndex((m) => m.id === missionId);
  if (idx === -1) return { ok: false, error: 'المهمة غير موجودة.' };
  const mission = { ...db.missions[idx] };
  if (courierId && mission.courierId !== courierId && mission.driverId !== courierId) {
    return { ok: false, error: 'غير مصرح لك بتعديل هذه المهمة.' };
  }

  mission.status = status;
  if (extra?.statusReason !== undefined) mission.statusReason = extra.statusReason.trim();
  if (extra?.postponedTo !== undefined) mission.postponedTo = extra.postponedTo.trim();
  if (extra?.warehouseRack !== undefined) {
    mission.warehouseRack = extra.warehouseRack.trim();
    mission.warehouseShelvedAt = new Date().toISOString();
  }
  if (extra?.mediaItem) {
    mission.media = [...mission.media, extra.mediaItem];
  }
  if (typeof extra?.archived === 'boolean') {
    mission.archived = extra.archived;
  } else if (status === 'warehouse_stocked' && db.settings.autoArchiveAfterHub) {
    mission.archived = true;
  }

  const syncErr = checkSyncError(await upsertMissionToSupabase(mission));
  if (syncErr) return { ok: false, error: syncErr };

  db.missions[idx] = mission;
  writeDb(db);
  return { ok: true, mission };
}

export async function addMissionMedia(
  missionId: string,
  item: MissionMediaItem,
): Promise<{ ok: true; mission: MissionRecord } | { ok: false; error: string }> {
  const db = readDb();
  const idx = db.missions.findIndex((m) => m.id === missionId);
  if (idx === -1) return { ok: false, error: 'المهمة غير موجودة.' };
  const mission = { ...db.missions[idx] };
  mission.media = [...mission.media, item];

  const syncErr = checkSyncError(await upsertMissionToSupabase(mission));
  if (syncErr) return { ok: false, error: syncErr };

  db.missions[idx] = mission;
  writeDb(db);
  return { ok: true, mission };
}

export async function deleteMission(missionId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = readDb();
  const idx = db.missions.findIndex((m) => m.id === missionId);
  if (idx === -1) return { ok: false, error: 'المهمة غير موجودة.' };

  const syncErr = checkSyncError(await deleteMissionFromSupabase(missionId));
  if (syncErr) return { ok: false, error: syncErr };

  db.missions.splice(idx, 1);
  writeDb(db);
  return { ok: true };
}

export function saveBase64MediaFile(dataUrl: string): { filename: string; mimeType: string; buffer: Buffer } | null {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl.trim());
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const buffer = Buffer.from(match[2].replace(/\s/g, ''), 'base64');
  if (buffer.length === 0 || buffer.length > 8 * 1024 * 1024) {
    return null;
  }

  ensureDirs();
  const filename = `${crypto.randomUUID()}.${ext}`;
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  try {
    fs.writeFileSync(resolved, buffer);
  } catch {
    // Ephemeral disk write is best-effort; media is uploaded directly to Supabase Storage
  }
  return { filename, mimeType, buffer };
}

export async function completeMission(
  missionId: string,
  courierId: string | null,
  input: {
    shipments: Array<{
      trackingNumber: string;
      customerName: string;
      address: string;
      codAmount: number;
      scannedByAi?: boolean;
    }>;
    media: MissionMediaItem[];
    notes?: string;
    driverId?: string | null;
  },
): Promise<{ ok: true; mission: MissionRecord } | { ok: false; error: string }> {
  const db = readDb();
  const idx = db.missions.findIndex((m) => m.id === missionId);
  if (idx === -1) return { ok: false, error: 'المهمة غير موجودة.' };
  const mission = { ...db.missions[idx] };
  if (courierId && mission.courierId !== courierId && mission.driverId !== courierId) {
    return { ok: false, error: 'غير مصرح لك بتأكيد هذه المهمة.' };
  }
  if (mission.status === 'completed' || mission.status === 'delivered_to_hub' || mission.status === 'warehouse_stocked') {
    return { ok: false, error: 'تم تأكيد استلام هذه المهمة مسبقاً.' };
  }

  if (input.driverId !== undefined) {
    if (input.driverId && input.driverId.trim().length > 0) {
      const driver = db.drivers.find((d) => d.id === input.driverId!.trim());
      if (!driver) return { ok: false, error: 'السائق المختار غير موجود.' };
      if (!driver.isActive) return { ok: false, error: 'حساب السائق موقوف حالياً.' };
      mission.driverId = driver.id;
      mission.driverName = driver.fullName;
      mission.driverPhone = driver.phone;
      mission.vehiclePlate = driver.vehiclePlate;
    } else {
      mission.driverId = null;
      mission.driverName = '';
      mission.driverPhone = '';
      mission.vehiclePlate = '';
    }
  }

  const now = new Date().toISOString();
  const shipments: ShipmentItem[] = input.shipments.map((s) => ({
    id: crypto.randomUUID(),
    trackingNumber: String(s.trackingNumber || '').trim(),
    customerName: String(s.customerName || '').trim(),
    address: String(s.address || '').trim(),
    codAmount: Math.max(0, Number(s.codAmount) || 0),
    scannedByAi: Boolean(s.scannedByAi),
    createdAt: now,
  }));

  const totalCod = shipments.reduce((acc, s) => acc + s.codAmount, 0);
  const receiptCode = `FP-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;

  mission.status = 'completed';
  mission.shipments = shipments;
  mission.media = [...mission.media, ...input.media];
  mission.totalCod = totalCod;
  mission.receiptCode = receiptCode;
  mission.completedAt = now;
  if (input.notes && input.notes.trim()) {
    mission.notes = input.notes.trim();
  }

  const syncErr = checkSyncError(await upsertMissionToSupabase(mission));
  if (syncErr) return { ok: false, error: syncErr };

  db.missions[idx] = mission;
  writeDb(db);
  return { ok: true, mission };
}

// --- Delivery Shipments ---
export function listDeliveries(filter?: { courierId?: string; participantId?: string; merchantId?: string }): DeliveryShipmentRecord[] {
  const db = readDb();
  let list = db.deliveries;
  if (filter?.participantId) {
    list = list.filter((d) => d.courierId === filter.participantId || d.driverId === filter.participantId);
  } else if (filter?.courierId) {
    list = list.filter((d) => d.courierId === filter.courierId);
  }
  if (filter?.merchantId) list = list.filter((d) => d.merchantId === filter.merchantId);
  return list;
}

export async function createDelivery(input: {
  id?: string;
  trackingNumber?: string;
  customerName: string;
  customerPhone: string;
  address: string;
  codAmount: number;
  courierId?: string | null;
  driverId?: string | null;
  merchantId?: string | null;
  merchantName: string;
  notes?: string;
  lat?: number;
  lng?: number;
  media?: MissionMediaItem[];
}): Promise<{ ok: true; delivery: DeliveryShipmentRecord } | { ok: false; error: string }> {
  const db = readDb();
  let assignedCourier: CourierRecord | null = null;
  if (input.courierId && input.courierId.trim()) {
    assignedCourier = db.couriers.find((c) => c.id === input.courierId) ?? null;
    if (!assignedCourier) return { ok: false, error: 'المندوب المختار غير موجود.' };
  }

  let assignedDriver: DriverRecord | null = null;
  if (input.driverId && input.driverId.trim()) {
    assignedDriver = db.drivers.find((d) => d.id === input.driverId) ?? null;
    if (!assignedDriver) return { ok: false, error: 'السائق المختار غير موجود.' };
  }

  const now = new Date().toISOString();
  const delivery: DeliveryShipmentRecord = {
    id: input.id || crypto.randomUUID(),
    trackingNumber: input.trackingNumber?.trim().toUpperCase() || `DLV-${Math.floor(100000 + Math.random() * 900000)}`,
    customerName: input.customerName.trim(),
    customerPhone: input.customerPhone.trim(),
    address: input.address.trim(),
    codAmount: Math.max(0, Number(input.codAmount) || 0),
    status: assignedCourier ? 'assigned' : 'pending',
    courierId: assignedCourier ? assignedCourier.id : null,
    courierName: assignedCourier ? assignedCourier.fullName : '',
    driverId: assignedDriver ? assignedDriver.id : null,
    driverName: assignedDriver ? assignedDriver.fullName : '',
    driverPhone: assignedDriver ? assignedDriver.phone : '',
    vehiclePlate: assignedDriver ? assignedDriver.vehiclePlate : '',
    merchantId: input.merchantId ?? null,
    merchantName: input.merchantName.trim() || 'تاجر عام',
    notes: input.notes?.trim() || '',
    lat: typeof input.lat === 'number' && Number.isFinite(input.lat) ? input.lat : 30.03 + Math.random() * 0.055,
    lng: typeof input.lng === 'number' && Number.isFinite(input.lng) ? input.lng : 31.21 + Math.random() * 0.11,
    media: input.media ?? [],
    createdAt: now,
    updatedAt: now,
  };

  const syncErr = checkSyncError(await upsertDeliveryToSupabase(delivery));
  if (syncErr) return { ok: false, error: syncErr };

  db.deliveries.unshift(delivery);
  writeDb(db);
  return { ok: true, delivery };
}

export async function updateDelivery(
  id: string,
  courierFilter: string | null,
  patch: {
    status?: DeliveryStatus;
    courierId?: string;
    driverId?: string | null;
    statusReason?: string;
    warehouseRack?: string;
    archived?: boolean;
    mediaItem?: MissionMediaItem;
  },
): Promise<{ ok: true; delivery: DeliveryShipmentRecord } | { ok: false; error: string }> {
  const db = readDb();
  const idx = db.deliveries.findIndex((d) => d.id === id);
  if (idx === -1) return { ok: false, error: 'شحنة التسليم غير موجودة.' };
  const target = { ...db.deliveries[idx] };
  if (courierFilter && target.courierId !== courierFilter && target.driverId !== courierFilter) {
    return { ok: false, error: 'غير مصرح لك بتعديل هذه الشحنة.' };
  }
  if (patch.courierId) {
    const c = db.couriers.find((x) => x.id === patch.courierId);
    if (!c) return { ok: false, error: 'المندوب غير موجود.' };
    target.courierId = c.id;
    target.courierName = c.fullName;
    if (target.status === 'pending') target.status = 'assigned';
  }
  if (patch.driverId !== undefined) {
    if (patch.driverId && patch.driverId.trim()) {
      const d = db.drivers.find((x) => x.id === patch.driverId!.trim());
      if (!d) return { ok: false, error: 'السائق غير موجود.' };
      target.driverId = d.id;
      target.driverName = d.fullName;
      target.driverPhone = d.phone;
      target.vehiclePlate = d.vehiclePlate;
    } else {
      target.driverId = null;
      target.driverName = '';
      target.driverPhone = '';
      target.vehiclePlate = '';
    }
  }
  if (patch.status) target.status = patch.status;
  if (patch.statusReason !== undefined) target.statusReason = patch.statusReason.trim();
  if (patch.warehouseRack !== undefined) target.warehouseRack = patch.warehouseRack.trim();
  if (typeof patch.archived === 'boolean') target.archived = patch.archived;
  if (patch.mediaItem) target.media = [...target.media, patch.mediaItem];
  target.updatedAt = new Date().toISOString();

  const syncErr = checkSyncError(await upsertDeliveryToSupabase(target));
  if (syncErr) return { ok: false, error: syncErr };

  db.deliveries[idx] = target;
  writeDb(db);
  return { ok: true, delivery: target };
}

export async function bulkCreateDeliveries(
  rows: Array<{
    trackingNumber?: string;
    customerName: string;
    customerPhone?: string;
    address: string;
    codAmount?: number;
    merchantName?: string;
    notes?: string;
  }>,
): Promise<{ ok: true; createdCount: number; skippedCount: number; deliveries: DeliveryShipmentRecord[] } | { ok: false; error: string }> {
  const db = readDb();
  const created: DeliveryShipmentRecord[] = [];
  let skippedCount = 0;
  const now = new Date().toISOString();

  for (const row of rows) {
    const customerName = String(row.customerName || '').trim();
    const address = String(row.address || '').trim();
    if (!customerName || !address) {
      skippedCount += 1;
      continue;
    }

    const rawMerchant = String(row.merchantName || '').trim();
    const matchedMerchant = rawMerchant
      ? db.merchants.find((m) => m.fullName.trim().toLowerCase() === rawMerchant.toLowerCase()) ?? null
      : null;

    const cleanTrack = String(row.trackingNumber || '').trim().toUpperCase();
    const delivery: DeliveryShipmentRecord = {
      id: crypto.randomUUID(),
      trackingNumber: cleanTrack || `DLV-${Math.floor(100000 + Math.random() * 900000)}`,
      customerName,
      customerPhone: String(row.customerPhone || '').trim(),
      address,
      codAmount: Math.max(0, Number(row.codAmount) || 0),
      status: 'pending',
      courierId: null,
      courierName: '',
      driverId: null,
      driverName: '',
      driverPhone: '',
      vehiclePlate: '',
      merchantId: matchedMerchant?.id ?? null,
      merchantName: matchedMerchant?.fullName || rawMerchant || 'تاجر عام',
      notes: String(row.notes || '').trim(),
      media: [],
      createdAt: now,
      updatedAt: now,
    };

    const syncErr = checkSyncError(await upsertDeliveryToSupabase(delivery));
    if (syncErr) {
      return { ok: false, error: syncErr };
    }
    created.push(delivery);
  }

  if (created.length === 0) {
    return { ok: false, error: 'لم يتم العثور على صفوف صالحة تحتوي على اسم العميل والعنوان في الملف.' };
  }

  db.deliveries = [...created, ...db.deliveries];
  writeDb(db);
  return { ok: true, createdCount: created.length, skippedCount, deliveries: created };
}

export async function deleteDelivery(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = readDb();
  const idx = db.deliveries.findIndex((d) => d.id === id);
  if (idx === -1) return { ok: false, error: 'الشحنة غير موجودة.' };

  const syncErr = checkSyncError(await deleteDeliveryFromSupabase(id));
  if (syncErr) return { ok: false, error: syncErr };

  db.deliveries.splice(idx, 1);
  writeDb(db);
  return { ok: true };
}

// --- Attendance ---
export function listAttendance(): AttendanceRecord[] {
  return readDb().attendance;
}

export async function recordAttendance(input: {
  userId: string;
  userName: string;
  userRole: UserRole;
  action: 'check_in' | 'check_out';
  notes?: string;
  vehiclePlate?: string;
  lat?: number;
  lng?: number;
  locationUrl?: string;
}): Promise<{ ok: true; entry: AttendanceRecord } | { ok: false; error: string }> {
  const db = readDb();
  const hasCoords =
    typeof input.lat === 'number' &&
    typeof input.lng === 'number' &&
    Number.isFinite(input.lat) &&
    Number.isFinite(input.lng);
  const rec: AttendanceRecord = {
    id: crypto.randomUUID(),
    userId: input.userId,
    userName: input.userName,
    userRole: input.userRole,
    action: input.action,
    timestamp: new Date().toISOString(),
    notes: input.notes?.trim() || '',
    vehiclePlate: input.vehiclePlate,
    lat: hasCoords ? input.lat : undefined,
    lng: hasCoords ? input.lng : undefined,
    locationUrl:
      input.locationUrl?.trim() ||
      (hasCoords ? `https://www.google.com/maps?q=${input.lat!.toFixed(6)},${input.lng!.toFixed(6)}` : undefined),
  };

  const syncErr = checkSyncError(await insertAttendanceToSupabase(rec));
  if (syncErr) return { ok: false, error: syncErr };

  db.attendance.unshift(rec);
  if (db.attendance.length > 1000) db.attendance = db.attendance.slice(0, 1000);
  writeDb(db);
  return { ok: true, entry: rec };
}

// --- Settings & Factory Reset ---
export function getSettings(): SystemSettings {
  return readDb().settings;
}

export async function updateSettings(
  patch: Partial<SystemSettings>,
): Promise<{ ok: true; settings: SystemSettings } | { ok: false; error: string }> {
  const db = readDb();
  const allowedThemes = ['amber', 'emerald', 'sky', 'rose'] as const;
  const theme =
    patch.accentTheme && allowedThemes.includes(patch.accentTheme)
      ? patch.accentTheme
      : db.settings.accentTheme || 'amber';

  const next: SystemSettings = {
    ...DEFAULT_SETTINGS,
    ...db.settings,
    ...patch,
    companyName: String(patch.companyName ?? db.settings.companyName).trim() || DEFAULT_SETTINGS.companyName,
    companyLogoEmoji: String(patch.companyLogoEmoji ?? db.settings.companyLogoEmoji).trim() || '🚚',
    companySubtitle: String(patch.companySubtitle ?? db.settings.companySubtitle).trim(),
    announcementBanner: String(patch.announcementBanner ?? db.settings.announcementBanner).trim(),
    loginWelcomeTitle:
      String(patch.loginWelcomeTitle ?? db.settings.loginWelcomeTitle).trim() || DEFAULT_SETTINGS.loginWelcomeTitle,
    loginWelcomeSubtitle: String(patch.loginWelcomeSubtitle ?? db.settings.loginWelcomeSubtitle).trim(),
    receiptHeaderText: String(patch.receiptHeaderText ?? db.settings.receiptHeaderText).trim(),
    receiptFooterText: String(patch.receiptFooterText ?? db.settings.receiptFooterText).trim(),
    dispatchNoteTemplate: String(patch.dispatchNoteTemplate ?? db.settings.dispatchNoteTemplate).trim(),
    whatsappTemplate:
      String(patch.whatsappTemplate ?? db.settings.whatsappTemplate).trim() || DEFAULT_SETTINGS.whatsappTemplate,
    pickupLabel: String(patch.pickupLabel ?? db.settings.pickupLabel).trim() || 'بيك أب',
    pullLabel: String(patch.pullLabel ?? db.settings.pullLabel).trim() || 'سحب شحنة',
    returnLabel: String(patch.returnLabel ?? db.settings.returnLabel).trim() || 'مرتجع',
    courierAppTitle:
      String(patch.courierAppTitle ?? db.settings.courierAppTitle).trim() || DEFAULT_SETTINGS.courierAppTitle,
    merchantPortalTitle:
      String(patch.merchantPortalTitle ?? db.settings.merchantPortalTitle).trim() || DEFAULT_SETTINGS.merchantPortalTitle,
    currencyLabel: String(patch.currencyLabel ?? db.settings.currencyLabel).trim() || 'ج.م',
    customReasons: Array.isArray(patch.customReasons)
      ? patch.customReasons.map((r) => String(r).trim()).filter(Boolean)
      : db.settings.customReasons,
    shipmentConditions: Array.isArray(patch.shipmentConditions)
      ? patch.shipmentConditions.map((c) => String(c).trim()).filter(Boolean)
      : db.settings.shipmentConditions,
    warehouseZones: Array.isArray(patch.warehouseZones)
      ? patch.warehouseZones.map((z) => String(z).trim()).filter(Boolean)
      : db.settings.warehouseZones,
    defaultExpectedCount: Math.max(
      1,
      Math.min(500, Math.round(Number(patch.defaultExpectedCount ?? db.settings.defaultExpectedCount) || 5)),
    ),
    gpsPollIntervalSec: Math.max(
      2,
      Math.min(60, Math.round(Number(patch.gpsPollIntervalSec ?? db.settings.gpsPollIntervalSec) || 4)),
    ),
    maxCodLimit: Math.max(0, Number(patch.maxCodLimit ?? db.settings.maxCodLimit) || 0),
    requireProductPhoto:
      typeof patch.requireProductPhoto === 'boolean' ? patch.requireProductPhoto : db.settings.requireProductPhoto,
    requireSignature:
      typeof patch.requireSignature === 'boolean' ? patch.requireSignature : db.settings.requireSignature,
    enableWhatsAppShare:
      typeof patch.enableWhatsAppShare === 'boolean' ? patch.enableWhatsAppShare : db.settings.enableWhatsAppShare,
    autoArchiveAfterHub:
      typeof patch.autoArchiveAfterHub === 'boolean' ? patch.autoArchiveAfterHub : db.settings.autoArchiveAfterHub,
    allowMerchantLocationLink:
      typeof patch.allowMerchantLocationLink === 'boolean'
        ? patch.allowMerchantLocationLink
        : db.settings.allowMerchantLocationLink,
    allowCourierQuickScan:
      typeof patch.allowCourierQuickScan === 'boolean' ? patch.allowCourierQuickScan : db.settings.allowCourierQuickScan,
    allowAutoWaybillCamera:
      typeof patch.allowAutoWaybillCamera === 'boolean'
        ? patch.allowAutoWaybillCamera
        : db.settings.allowAutoWaybillCamera,
    accentTheme: theme,
  };

  const syncErr = checkSyncError(await upsertSettingsToSupabase(next));
  if (syncErr) return { ok: false, error: syncErr };

  db.settings = next;
  writeDb(db);
  return { ok: true, settings: next };
}

export async function factoryReset(
  scope: 'operations' | 'full',
): Promise<{ ok: true; settings: SystemSettings } | { ok: false; error: string }> {
  const syncErr = checkSyncError(await factoryResetInSupabase(scope, { ...DEFAULT_SETTINGS }));
  if (syncErr) return { ok: false, error: syncErr };

  const db = readDb();
  db.missions = [];
  db.deliveries = [];
  db.attendance = [];
  db.activities = [];
  if (scope === 'full') {
    db.couriers = [];
    db.drivers = [];
    db.employees = [];
    db.merchants = [];
    db.settings = { ...DEFAULT_SETTINGS };
  }
  writeDb(db);
  return { ok: true, settings: db.settings };
}

export function getDiagnosticsStats() {
  const db = readDb();
  let uploadsBytes = 0;
  try {
    if (fs.existsSync(UPLOADS_DIR)) {
      for (const file of fs.readdirSync(UPLOADS_DIR)) {
        const stat = fs.statSync(path.join(UPLOADS_DIR, file));
        if (stat.isFile()) uploadsBytes += stat.size;
      }
    }
  } catch {
    // ignore fs read errors
  }

  const today = new Date().toISOString().slice(0, 10);
  const mediaFiles =
    db.missions.reduce((acc, m) => acc + m.media.length, 0) +
    db.deliveries.reduce((acc, d) => acc + d.media.length, 0);

  return {
    counts: {
      couriers: db.couriers.length,
      activeCouriers: db.couriers.filter((c) => c.isActive).length,
      drivers: db.drivers.length,
      employees: db.employees.length,
      merchants: db.merchants.length,
      missions: db.missions.length,
      deliveries: db.deliveries.length,
      mediaFiles,
      attendanceToday: db.attendance.filter((a) => a.timestamp.startsWith(today)).length,
      activities: db.activities.length,
    },
    uploadsBytes,
  };
}

export function lookupTrackCode(rawCode: string) {
  const code = rawCode.trim().toUpperCase();
  if (!code) return null;
  const db = readDb();

  const matchedMissions = db.missions.filter(
    (m) =>
      m.missionCode.toUpperCase() === code ||
      m.receiptCode?.toUpperCase() === code ||
      m.trackCode?.toUpperCase() === code ||
      m.shipments.some((s) => s.trackingNumber.toUpperCase() === code),
  );

  const matchedDeliveries = db.deliveries.filter((d) => d.trackingNumber.toUpperCase() === code);

  const matchedMerchant = db.merchants.find((m) => m.trackAccountCode.toUpperCase() === code);
  const merchantMissions = matchedMerchant
    ? db.missions.filter((m) => m.merchantId === matchedMerchant.id || m.trackCode?.toUpperCase() === code)
    : [];

  const combinedMissions = Array.from(
    new Map([...matchedMissions, ...merchantMissions].map((m) => [m.id, m])).values(),
  );

  if (combinedMissions.length === 0 && matchedDeliveries.length === 0 && !matchedMerchant) {
    return null;
  }

  return {
    trackCode: code,
    merchantName:
      matchedMerchant?.fullName || combinedMissions[0]?.merchantName || matchedDeliveries[0]?.merchantName || '',
    missions: combinedMissions.map((m) => {
      const courier = db.couriers.find((c) => c.id === m.courierId);
      const driver = db.drivers.find((d) => d.id === m.driverId);
      return {
        id: m.id,
        missionCode: m.missionCode,
        missionType: m.missionType,
        status: m.status,
        statusReason: m.statusReason,
        warehouseRack: m.warehouseRack,
        merchantName: m.merchantName,
        address: m.address,
        expectedCount: m.expectedCount,
        shipmentsCount: m.shipments.length,
        totalCod: m.totalCod,
        receiptCode: m.receiptCode,
        courierName: m.courierName,
        driverName: m.driverName || driver?.fullName || courier?.driverName || '',
        vehiclePlate: m.vehiclePlate || driver?.vehiclePlate || courier?.vehiclePlate || '',
        createdAt: m.createdAt,
        completedAt: m.completedAt,
      };
    }),
    deliveries: matchedDeliveries.map((d) => ({
      id: d.id,
      trackingNumber: d.trackingNumber,
      customerName: d.customerName,
      address: d.address,
      codAmount: d.codAmount,
      status: d.status,
      statusReason: d.statusReason,
      courierName: d.courierName,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    })),
  };
}

export interface TrackTimelineEvent {
  timestamp: string;
  title: string;
  details: string;
  actor?: string;
  tone: 'amber' | 'sky' | 'emerald' | 'red';
}

export function lookupShipmentFullHistory(rawCode: string) {
  const query = rawCode.trim();
  const code = query.toUpperCase();
  if (!code) return null;
  const db = readDb();

  const matchesExactOrPartial = (value?: string | null) => {
    if (!value) return false;
    const norm = value.trim().toUpperCase();
    return norm === code || norm.includes(code);
  };

  const matchedMissions = db.missions.filter(
    (m) =>
      matchesExactOrPartial(m.missionCode) ||
      matchesExactOrPartial(m.receiptCode) ||
      matchesExactOrPartial(m.trackCode) ||
      m.shipments.some((s) => matchesExactOrPartial(s.trackingNumber)),
  );

  const matchedDeliveries = db.deliveries.filter(
    (d) => matchesExactOrPartial(d.trackingNumber) || matchesExactOrPartial(d.customerPhone),
  );

  if (matchedMissions.length === 0 && matchedDeliveries.length === 0) {
    return null;
  }

  const timeline: TrackTimelineEvent[] = [];
  const relatedMissionIds = new Set(matchedMissions.map((m) => m.id));
  const relatedDeliveryIds = new Set(matchedDeliveries.map((d) => d.id));
  const relatedCodes = new Set<string>([code]);

  for (const m of matchedMissions) {
    relatedCodes.add(m.missionCode.toUpperCase());
    if (m.receiptCode) relatedCodes.add(m.receiptCode.toUpperCase());
    for (const s of m.shipments) {
      if (matchesExactOrPartial(s.trackingNumber)) {
        relatedCodes.add(s.trackingNumber.toUpperCase());
      }
    }

    const typeAr = m.missionType === 'return' ? 'مرتجع' : m.missionType === 'pull' ? 'سحب شحنة' : 'بيك أب';
    timeline.push({
      timestamp: m.createdAt,
      title: `إنشاء أمر ${typeAr} (${m.missionCode})`,
      details: `التاجر: ${m.merchantName} · العنوان: ${m.address}${
        m.courierName ? ` · المندوب: ${m.courierName}` : ' · في انتظار الإسناد'
      }${m.driverName ? ` · السائق: ${m.driverName}${m.vehiclePlate ? ` (${m.vehiclePlate})` : ''}` : ''}`,
      actor: m.courierName || 'الإدارة',
      tone: 'amber',
    });

    if (m.completedAt) {
      timeline.push({
        timestamp: m.completedAt,
        title: `استلام البوالص والشحنات (${m.shipments.length} طرد)`,
        details: `رقم الإيصال: ${m.receiptCode || '—'} · إجمالي التحصيل: ${m.totalCod} ج.م · بواسطة ${
          m.courierName || 'المندوب'
        }${m.driverName ? ` برفقة ${m.driverName}` : ''}`,
        actor: m.courierName || 'المندوب',
        tone: 'emerald',
      });
    }

    if (m.warehouseShelvedAt || m.status === 'delivered_to_hub' || m.status === 'warehouse_stocked') {
      timeline.push({
        timestamp: m.warehouseShelvedAt || m.completedAt || m.createdAt,
        title: m.status === 'warehouse_stocked' ? `دخول وتسكين بالمخزن (رف ${m.warehouseRack || 'عام'})` : 'وصول إلى الهاب / المخزن',
        details: `العملية ${m.missionCode} دخلت المخزن${m.courierName ? ` بتوريد من ${m.courierName}` : ''}`,
        actor: 'المخزن والهاب',
        tone: 'sky',
      });
    }

    if (['cancelled', 'merchant_not_ready', 'postponed'].includes(m.status)) {
      timeline.push({
        timestamp: m.completedAt || m.createdAt,
        title:
          m.status === 'cancelled'
            ? 'إلغاء / كنسل المهمة'
            : m.status === 'merchant_not_ready'
            ? 'التاجر غير جاهز'
            : 'تأجيل المهمة',
        details: `${m.statusReason || 'بدون سبب محدد'}${m.postponedTo ? ` — الموعد الجديد: ${m.postponedTo}` : ''}`,
        actor: m.courierName || 'المندوب',
        tone: 'red',
      });
    }
  }

  for (const d of matchedDeliveries) {
    relatedCodes.add(d.trackingNumber.toUpperCase());
    timeline.push({
      timestamp: d.createdAt,
      title: `تسجيل شحنة تسليم (${d.trackingNumber})`,
      details: `العميل: ${d.customerName} · العنوان: ${d.address} · المبلغ: ${d.codAmount} ج.م${
        d.merchantName ? ` · التاجر: ${d.merchantName}` : ''
      }`,
      actor: 'الإدارة',
      tone: 'amber',
    });

    if (d.updatedAt && d.updatedAt !== d.createdAt) {
      const stLabels: Record<string, string> = {
        pending: 'في الانتظار',
        assigned: 'مسند للمندوب',
        out_for_delivery: 'خرج للتسليم',
        delivered: 'تم التسليم للعميل ✅',
        returned: 'مرتجع للمخزن ↩️',
        postponed: 'مؤجل 📅',
        cancelled: 'ملغي ❌',
      };
      timeline.push({
        timestamp: d.updatedAt,
        title: `تحديث حالة التسليم: ${stLabels[d.status] || d.status}`,
        details: `${d.courierName ? `المندوب: ${d.courierName}` : 'غير مسند'}${
          d.driverName ? ` · السائق: ${d.driverName}${d.vehiclePlate ? ` (${d.vehiclePlate})` : ''}` : ''
        }${d.warehouseRack ? ` · رف المخزن: ${d.warehouseRack}` : ''}${d.statusReason ? ` · ${d.statusReason}` : ''}`,
        actor: d.courierName || 'النظام',
        tone: d.status === 'delivered' ? 'emerald' : d.status === 'returned' || d.status === 'cancelled' ? 'red' : 'sky',
      });
    }
  }

  for (const act of db.activities) {
    const matchedTarget = act.targetId && (relatedMissionIds.has(act.targetId) || relatedDeliveryIds.has(act.targetId));
    const upperSummary = act.summary.toUpperCase();
    const matchedCode = Array.from(relatedCodes).some((c) => upperSummary.includes(c));
    if (matchedTarget || matchedCode) {
      timeline.push({
        timestamp: act.timestamp,
        title: act.summary,
        details: `سجل نشاط النظام (${act.actionType})`,
        actor: act.actorName,
        tone: 'sky',
      });
    }
  }

  timeline.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  return {
    query: code,
    missions: matchedMissions,
    deliveries: matchedDeliveries,
    timeline,
  };
}

