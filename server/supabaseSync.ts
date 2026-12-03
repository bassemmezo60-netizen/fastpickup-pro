import crypto from 'node:crypto';
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type {
  ActivityLogRecord,
  AdminRecord,
  AttendanceRecord,
  CourierRecord,
  DatabaseState,
  DeliveryShipmentRecord,
  DriverRecord,
  EmployeePermission,
  EmployeeRecord,
  MerchantRecord,
  MissionMediaItem,
  MissionRecord,
  SystemSettings,
} from './types.ts';

const MEDIA_BUCKET = 'pickup-media';
const STATE_SNAPSHOT_PATH = 'system/fastpickup-state.json';
const ADMIN_PROFILE_UUID = '00000000-0000-4000-8000-000000000001';

const REQUIRED_TABLES = [
  'profiles',
  'missions',
  'shipments',
  'mission_media',
  'deliveries',
  'attendance',
  'activities',
  'app_settings',
] as const;

let cachedClient: SupabaseClient | null = null;
let bucketEnsured = false;
let realtimeChannel: RealtimeChannel | null = null;
let realtimeSubscribed = false;
let lastLocalWriteAt = 0;

// Serialized queue so rapid consecutive state snapshots never race out of order in cloud backup
let snapshotSyncInFlight = false;
let pendingSnapshotState: DatabaseState | null = null;

export interface SupabaseSyncResult {
  ok: boolean;
  missingTables?: boolean;
  permissionDenied?: boolean;
  error?: string;
}

export interface SupabaseSchemaStatus {
  configured: boolean;
  bucketReady: boolean;
  tablesReady: boolean;
  missingTables: string[];
  permissionDenied: boolean;
  keyRole: 'service_role' | 'anon' | 'missing' | 'unknown';
  realtimeActive: boolean;
}

export function inspectServiceRoleKeyRole(): 'service_role' | 'anon' | 'missing' | 'unknown' {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key) return 'missing';
  if (key.startsWith('sb_secret_')) return 'service_role';
  if (key.startsWith('sb_publishable_')) return 'anon';
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { role?: unknown };
      if (payload.role === 'service_role') return 'service_role';
      if (payload.role === 'anon' || payload.role === 'authenticated') return 'anon';
    } catch {
      return 'unknown';
    }
  }
  return 'unknown';
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL &&
      process.env.SUPABASE_URL.trim().length > 0 &&
      process.env.SUPABASE_SERVICE_ROLE_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY.trim().length > 0,
  );
}

function getSupabaseAdmin(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(
      process.env.SUPABASE_URL!.trim(),
      process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(),
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
  }
  return cachedClient;
}

function markLocalWrite() {
  lastLocalWriteAt = Date.now();
}

function isMissingTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

function isPermissionDeniedError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || '').toLowerCase();
  return (
    code === '42501' ||
    msg.includes('permission denied') ||
    msg.includes('row-level security') ||
    msg.includes('insufficient privilege')
  );
}

function buildSupabaseErrorResult(err: { code?: string; message?: string }): SupabaseSyncResult {
  const missingTables = isMissingTableError(err);
  const permissionDenied = isPermissionDeniedError(err);
  if (permissionDenied) {
    const keyRole = inspectServiceRoleKeyRole();
    const detail =
      keyRole === 'anon'
        ? 'المفتاح المضاف في SUPABASE_SERVICE_ROLE_KEY هو مفتاح عام (anon) وليس مفتاح الخدمة السري (service_role). يرجى وضع مفتاح service_role من إعدادات Supabase API.'
        : 'تم رفض صلاحية الكتابة على جدول Supabase (permission denied). يرجى تنفيذ أوامر GRANT المحدثة في ملف supabase/schema.sql داخل Supabase SQL Editor.';
    return { ok: false, missingTables, permissionDenied: true, error: detail };
  }
  return { ok: false, missingTables, permissionDenied: false, error: err.message || 'خطأ في Supabase' };
}

function isUuid(val: string | null | undefined): val is string {
  if (!val) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
}

async function ensureBucket(client: SupabaseClient): Promise<boolean> {
  if (bucketEnsured) return true;
  try {
    const { data: buckets, error: listErr } = await client.storage.listBuckets();
    if (!listErr && buckets?.some((b) => b.name === MEDIA_BUCKET)) {
      bucketEnsured = true;
      return true;
    }
    const { error } = await client.storage.createBucket(MEDIA_BUCKET, { public: false });
    if (!error || error.message.toLowerCase().includes('already exists')) {
      bucketEnsured = true;
      return true;
    }
    return false;
  } catch (err) {
    console.warn('Supabase bucket ensure warning:', err);
    return false;
  }
}

export async function checkSupabaseSchemaStatus(): Promise<SupabaseSchemaStatus> {
  const keyRole = inspectServiceRoleKeyRole();
  const client = getSupabaseAdmin();
  if (!client) {
    return {
      configured: false,
      bucketReady: false,
      tablesReady: false,
      missingTables: [...REQUIRED_TABLES],
      permissionDenied: false,
      keyRole,
      realtimeActive: false,
    };
  }

  const bucketReady = await ensureBucket(client);
  let permissionDenied = false;
  const probes = await Promise.all(
    REQUIRED_TABLES.map(async (table) => {
      const { error } = await client.from(table).select('*', { head: true, count: 'exact' }).limit(1);
      if (error) {
        if (isPermissionDeniedError(error)) {
          permissionDenied = true;
        }
        if (isMissingTableError(error)) {
          return table;
        }
      }
      return null;
    }),
  );

  const missingTables = probes.filter((t): t is (typeof REQUIRED_TABLES)[number] => Boolean(t));
  return {
    configured: true,
    bucketReady,
    tablesReady: missingTables.length === 0 && !permissionDenied,
    missingTables,
    permissionDenied,
    keyRole,
    realtimeActive: realtimeSubscribed,
  };
}

export async function uploadMediaToSupabase(
  folderId: string,
  filename: string,
  buffer: Buffer,
  mimeType: string,
): Promise<{ storagePath: string; signedUrl?: string } | undefined> {
  const client = getSupabaseAdmin();
  if (!client) return undefined;

  try {
    await ensureBucket(client);
    const storagePath = `missions/${folderId}/${filename}`;
    const { error } = await client.storage
      .from(MEDIA_BUCKET)
      .upload(storagePath, buffer, { contentType: mimeType, upsert: true });

    if (error) {
      console.warn('Supabase storage upload warning:', error.message);
      return undefined;
    }

    const { data } = await client.storage
      .from(MEDIA_BUCKET)
      .createSignedUrl(storagePath, 60 * 60 * 24 * 30);

    return { storagePath, signedUrl: data?.signedUrl };
  } catch (err) {
    console.warn('Supabase storage sync skipped:', err);
    return undefined;
  }
}

export async function downloadMediaFromSupabase(
  storagePath: string,
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const client = getSupabaseAdmin();
  if (!client || !storagePath) return null;

  try {
    const { data, error } = await client.storage.from(MEDIA_BUCKET).download(storagePath);
    if (error || !data) return null;
    const arrayBuffer = await data.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      contentType: data.type || 'image/jpeg',
    };
  } catch {
    return null;
  }
}

const SESSION_SECRET_PATH = 'system/session-secret.json';
let cachedSharedSessionSecret: string | null = null;

export async function getOrCreateSharedSessionSecret(): Promise<string | null> {
  if (cachedSharedSessionSecret) return cachedSharedSessionSecret;
  const client = getSupabaseAdmin();
  if (!client) return null;

  try {
    await ensureBucket(client);
    const { data, error } = await client.storage.from(MEDIA_BUCKET).download(SESSION_SECRET_PATH);
    if (!error && data) {
      const parsed = JSON.parse(await data.text()) as { secret?: unknown };
      if (typeof parsed.secret === 'string' && parsed.secret.length >= 32) {
        cachedSharedSessionSecret = parsed.secret;
        return cachedSharedSessionSecret;
      }
    }

    const generated = crypto.randomBytes(32).toString('hex');
    const { error: uploadErr } = await client.storage
      .from(MEDIA_BUCKET)
      .upload(SESSION_SECRET_PATH, Buffer.from(JSON.stringify({ secret: generated }), 'utf8'), {
        contentType: 'application/json',
        upsert: false,
      });

    if (uploadErr) {
      // Another instance may have created it concurrently — try downloading once more
      const retry = await client.storage.from(MEDIA_BUCKET).download(SESSION_SECRET_PATH);
      if (!retry.error && retry.data) {
        const parsedRetry = JSON.parse(await retry.data.text()) as { secret?: unknown };
        if (typeof parsedRetry.secret === 'string' && parsedRetry.secret.length >= 32) {
          cachedSharedSessionSecret = parsedRetry.secret;
          return cachedSharedSessionSecret;
        }
      }
      return null;
    }

    cachedSharedSessionSecret = generated;
    return cachedSharedSessionSecret;
  } catch {
    return null;
  }
}

export function scheduleDatabaseStateSyncToSupabase(state: DatabaseState): void {
  if (!isSupabaseConfigured()) return;
  pendingSnapshotState = JSON.parse(JSON.stringify(state)) as DatabaseState;
  if (snapshotSyncInFlight) return;

  void (async () => {
    snapshotSyncInFlight = true;
    try {
      while (pendingSnapshotState) {
        const nextState = pendingSnapshotState;
        pendingSnapshotState = null;
        const client = getSupabaseAdmin();
        if (!client) break;
        await ensureBucket(client);
        const payload = Buffer.from(JSON.stringify(nextState), 'utf8');
        const { error } = await client.storage
          .from(MEDIA_BUCKET)
          .upload(STATE_SNAPSHOT_PATH, payload, {
            contentType: 'application/json',
            upsert: true,
          });
        if (error) {
          console.warn('Supabase full-state backup warning:', error.message);
        }
      }
    } catch (err) {
      console.warn('Supabase full-state backup skipped:', err);
    } finally {
      snapshotSyncInFlight = false;
    }
  })();
}

export async function loadDatabaseStateFromSupabase(): Promise<Partial<DatabaseState> | null> {
  const client = getSupabaseAdmin();
  if (!client) return null;

  try {
    await ensureBucket(client);
    const { data, error } = await client.storage.from(MEDIA_BUCKET).download(STATE_SNAPSHOT_PATH);
    if (error || !data) {
      return null;
    }
    const text = await data.text();
    const parsed = JSON.parse(text) as Partial<DatabaseState>;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function loadFullStateFromSupabasePostgres(
  defaultSettings: SystemSettings,
): Promise<{ tablesReady: boolean; state: DatabaseState | null }> {
  const client = getSupabaseAdmin();
  if (!client) return { tablesReady: false, state: null };

  const [
    profilesRes,
    missionsRes,
    shipmentsRes,
    mediaRes,
    deliveriesRes,
    attendanceRes,
    activitiesRes,
    settingsRes,
  ] = await Promise.all([
    client.from('profiles').select('*').order('created_at', { ascending: false }),
    client.from('missions').select('*').order('created_at', { ascending: false }),
    client.from('shipments').select('*').order('created_at', { ascending: true }),
    client.from('mission_media').select('*').order('created_at', { ascending: true }),
    client.from('deliveries').select('*').order('created_at', { ascending: false }),
    client.from('attendance').select('*').order('timestamp', { ascending: false }).limit(500),
    client.from('activities').select('*').order('timestamp', { ascending: false }).limit(500),
    client.from('app_settings').select('*').eq('id', 'default').maybeSingle(),
  ]);

  const errors = [
    profilesRes.error,
    missionsRes.error,
    shipmentsRes.error,
    mediaRes.error,
    deliveriesRes.error,
    attendanceRes.error,
    activitiesRes.error,
    settingsRes.error,
  ].filter(Boolean);

  if (errors.some((e) => isMissingTableError(e))) {
    return { tablesReady: false, state: null };
  }

  let admin: AdminRecord | null = null;
  const couriers: CourierRecord[] = [];
  const drivers: DriverRecord[] = [];
  const employees: EmployeeRecord[] = [];
  const merchants: MerchantRecord[] = [];

  for (const row of (profilesRes.data ?? []) as Array<Record<string, unknown>>) {
    const role = String(row.role || '');
    const id = String(row.id || '');
    const username = String(row.username || '');
    const fullName = String(row.full_name || '');
    const passwordHash = String(row.password_hash || '');
    const salt = String(row.salt || '');
    const createdAt = String(row.created_at || new Date().toISOString());

    if (role === 'admin') {
      if (passwordHash && salt) {
        admin = { username, fullName, passwordHash, salt, createdAt };
      }
      continue;
    }

    if (role === 'courier') {
      couriers.push({
        id,
        username,
        fullName,
        phone: String(row.phone || ''),
        zone: String(row.zone || ''),
        driverName: String(row.driver_name || ''),
        driverPhone: String(row.driver_phone || ''),
        vehiclePlate: String(row.vehicle_plate || ''),
        vehicleType: String(row.vehicle_type || ''),
        lat: typeof row.lat === 'number' ? row.lat : 30.055,
        lng: typeof row.lng === 'number' ? row.lng : 31.335,
        heading: typeof row.heading === 'number' ? row.heading : undefined,
        speedKmh: typeof row.speed_kmh === 'number' ? row.speed_kmh : undefined,
        gpsAccuracy: typeof row.gps_accuracy === 'number' ? row.gps_accuracy : undefined,
        gpsActive: Boolean(row.gps_active),
        lastSeenAt: row.last_seen_at ? String(row.last_seen_at) : undefined,
        passwordHash,
        salt,
        isActive: row.is_active !== false,
        createdAt,
      });
      continue;
    }

    if (role === 'driver') {
      drivers.push({
        id,
        username,
        fullName,
        phone: String(row.phone || ''),
        vehicleType: String(row.vehicle_type || 'سيارة نقل / فان'),
        vehiclePlate: String(row.vehicle_plate || ''),
        passwordHash,
        salt,
        isActive: row.is_active !== false,
        createdAt,
      });
      continue;
    }

    if (role === 'employee') {
      const perms = Array.isArray(row.permissions) ? (row.permissions as EmployeePermission[]) : [];
      employees.push({
        id,
        username,
        fullName,
        phone: String(row.phone || ''),
        jobTitle: String(row.job_title || row.zone || 'مشرف تشغيل'),
        permissions: perms,
        trackAccountCode: row.track_account_code ? String(row.track_account_code) : undefined,
        passwordHash,
        salt,
        isActive: row.is_active !== false,
        createdAt,
      });
      continue;
    }

    if (role === 'merchant') {
      merchants.push({
        id,
        username,
        fullName,
        phone: String(row.phone || ''),
        address: String(row.address || ''),
        zone: String(row.zone || ''),
        trackAccountCode: String(row.track_account_code || ''),
        passwordHash,
        salt,
        isActive: row.is_active !== false,
        createdAt,
      });
    }
  }

  const shipmentsByMission = new Map<string, MissionRecord['shipments']>();
  for (const s of (shipmentsRes.data ?? []) as Array<Record<string, unknown>>) {
    const mId = String(s.mission_id || '');
    if (!mId) continue;
    const list = shipmentsByMission.get(mId) ?? [];
    list.push({
      id: String(s.id || ''),
      trackingNumber: String(s.tracking_number || ''),
      customerName: String(s.customer_name || ''),
      address: String(s.address || ''),
      codAmount: Number(s.cod_amount || 0),
      scannedByAi: Boolean(s.scanned_by_ai),
      createdAt: String(s.created_at || new Date().toISOString()),
    });
    shipmentsByMission.set(mId, list);
  }

  const mediaByMission = new Map<string, MissionMediaItem[]>();
  for (const m of (mediaRes.data ?? []) as Array<Record<string, unknown>>) {
    const mId = String(m.mission_id || '');
    if (!mId) continue;
    const storagePath = String(m.storage_path || '');
    const rawFilename = String(m.filename || '') || (storagePath.split('/').pop() ?? '');
    const publicUrl = m.public_url ? String(m.public_url) : undefined;
    const list = mediaByMission.get(mId) ?? [];
    list.push({
      id: String(m.id || ''),
      type: (String(m.media_type || 'product_photo') as MissionMediaItem['type']),
      filename: rawFilename,
      mimeType: String(m.mime_type || 'image/jpeg'),
      storagePath: storagePath || undefined,
      supabaseUrl: publicUrl && publicUrl.startsWith('http') ? publicUrl : undefined,
      label: m.label ? String(m.label) : undefined,
      createdAt: String(m.created_at || new Date().toISOString()),
    });
    mediaByMission.set(mId, list);
  }

  const courierNameMap = new Map(couriers.map((c) => [c.id, c.fullName]));
  const driverMap = new Map(drivers.map((d) => [d.id, d]));

  const missions: MissionRecord[] = ((missionsRes.data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const id = String(row.id || '');
    const cId = row.courier_id ? String(row.courier_id) : null;
    const dId = row.driver_id ? String(row.driver_id) : null;
    const matchedDriver = dId ? driverMap.get(dId) : undefined;
    return {
      id,
      missionCode: String(row.mission_code || ''),
      missionType: (String(row.mission_type || 'pickup') as MissionRecord['missionType']),
      status: (String(row.status || 'pending') as MissionRecord['status']),
      courierId: cId,
      courierName: String(row.courier_name || (cId ? courierNameMap.get(cId) || '' : '')),
      driverId: dId,
      driverName: String(row.driver_name || matchedDriver?.fullName || ''),
      driverPhone: String(row.driver_phone || matchedDriver?.phone || ''),
      vehiclePlate: String(row.vehicle_plate || matchedDriver?.vehiclePlate || ''),
      merchantId: row.merchant_id ? String(row.merchant_id) : null,
      merchantName: String(row.merchant_name || ''),
      merchantPhone: String(row.merchant_phone || ''),
      address: String(row.address || ''),
      locationUrl: row.location_url ? String(row.location_url) : undefined,
      expectedCount: Number(row.expected_count || 1),
      notes: String(row.notes || ''),
      trackCode: row.track_code ? String(row.track_code) : undefined,
      statusReason: row.status_reason ? String(row.status_reason) : undefined,
      postponedTo: row.postponed_to ? String(row.postponed_to) : undefined,
      warehouseRack: row.warehouse_rack ? String(row.warehouse_rack) : undefined,
      warehouseShelvedAt: row.warehouse_shelved_at ? String(row.warehouse_shelved_at) : undefined,
      archived: Boolean(row.archived),
      lat: typeof row.lat === 'number' ? row.lat : undefined,
      lng: typeof row.lng === 'number' ? row.lng : undefined,
      shipments: shipmentsByMission.get(id) ?? [],
      media: mediaByMission.get(id) ?? [],
      receiptCode: row.receipt_code ? String(row.receipt_code) : undefined,
      totalCod: Number(row.total_cod || 0),
      createdAt: String(row.created_at || new Date().toISOString()),
      completedAt: row.completed_at ? String(row.completed_at) : undefined,
    };
  });

  const deliveries: DeliveryShipmentRecord[] = ((deliveriesRes.data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const cId = row.courier_id ? String(row.courier_id) : null;
    const dId = row.driver_id ? String(row.driver_id) : null;
    const matchedDriver = dId ? driverMap.get(dId) : undefined;
    const rawMedia = Array.isArray(row.media) ? (row.media as MissionMediaItem[]) : [];
    return {
      id: String(row.id || ''),
      trackingNumber: String(row.tracking_number || ''),
      customerName: String(row.customer_name || ''),
      customerPhone: String(row.customer_phone || ''),
      address: String(row.address || ''),
      codAmount: Number(row.cod_amount || 0),
      status: (String(row.status || 'pending') as DeliveryShipmentRecord['status']),
      courierId: cId,
      courierName: String(row.courier_name || (cId ? courierNameMap.get(cId) || '' : '')),
      driverId: dId,
      driverName: String(row.driver_name || matchedDriver?.fullName || ''),
      driverPhone: String(row.driver_phone || matchedDriver?.phone || ''),
      vehiclePlate: String(row.vehicle_plate || matchedDriver?.vehiclePlate || ''),
      merchantId: row.merchant_id ? String(row.merchant_id) : null,
      merchantName: String(row.merchant_name || ''),
      notes: String(row.notes || ''),
      statusReason: row.status_reason ? String(row.status_reason) : undefined,
      warehouseRack: row.warehouse_rack ? String(row.warehouse_rack) : undefined,
      archived: Boolean(row.archived),
      lat: typeof row.lat === 'number' ? row.lat : undefined,
      lng: typeof row.lng === 'number' ? row.lng : undefined,
      media: rawMedia,
      createdAt: String(row.created_at || new Date().toISOString()),
      updatedAt: String(row.updated_at || new Date().toISOString()),
    };
  });

  const attendance: AttendanceRecord[] = ((attendanceRes.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id || ''),
    userId: String(row.user_id || ''),
    userName: String(row.user_name || ''),
    userRole: (String(row.user_role || 'courier') as AttendanceRecord['userRole']),
    action: (String(row.action || 'check_in') as AttendanceRecord['action']),
    timestamp: String(row.timestamp || new Date().toISOString()),
    notes: String(row.notes || ''),
    vehiclePlate: row.vehicle_plate ? String(row.vehicle_plate) : undefined,
    lat: typeof row.lat === 'number' ? row.lat : undefined,
    lng: typeof row.lng === 'number' ? row.lng : undefined,
    locationUrl: row.location_url ? String(row.location_url) : undefined,
  }));

  const activities: ActivityLogRecord[] = ((activitiesRes.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id || ''),
    timestamp: String(row.timestamp || new Date().toISOString()),
    actorId: String(row.actor_id || ''),
    actorName: String(row.actor_name || ''),
    actorRole: (String(row.actor_role || 'admin') as ActivityLogRecord['actorRole']),
    actionType: String(row.action_type || ''),
    summary: String(row.summary || ''),
    targetId: row.target_id ? String(row.target_id) : undefined,
  }));

  const settingsJson =
    settingsRes.data && typeof settingsRes.data === 'object' && 'settings' in settingsRes.data
      ? (settingsRes.data.settings as Partial<SystemSettings>)
      : {};

  return {
    tablesReady: true,
    state: {
      admin,
      couriers,
      drivers,
      employees,
      merchants,
      missions,
      deliveries,
      attendance,
      activities,
      settings: {
        ...defaultSettings,
        ...settingsJson,
        customReasons: Array.isArray(settingsJson.customReasons)
          ? settingsJson.customReasons
          : [...defaultSettings.customReasons],
        shipmentConditions: Array.isArray(settingsJson.shipmentConditions)
          ? settingsJson.shipmentConditions
          : [...defaultSettings.shipmentConditions],
        warehouseZones: Array.isArray(settingsJson.warehouseZones)
          ? settingsJson.warehouseZones
          : [...defaultSettings.warehouseZones],
      },
    },
  };
}

export async function upsertAdminToSupabase(admin: AdminRecord): Promise<SupabaseSyncResult> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: true };
  markLocalWrite();
  const { error } = await client.from('profiles').upsert({
    id: ADMIN_PROFILE_UUID,
    username: admin.username,
    full_name: admin.fullName,
    role: 'admin',
    password_hash: admin.passwordHash,
    salt: admin.salt,
    is_active: true,
    created_at: admin.createdAt,
  });
  if (error) {
    return buildSupabaseErrorResult(error);
  }
  return { ok: true };
}

export async function upsertCourierToSupabase(courier: CourierRecord): Promise<SupabaseSyncResult> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: true };
  markLocalWrite();
  const { error } = await client.from('profiles').upsert({
    id: courier.id,
    username: courier.username,
    full_name: courier.fullName,
    phone: courier.phone,
    zone: courier.zone,
    driver_name: courier.driverName ?? '',
    driver_phone: courier.driverPhone ?? '',
    vehicle_plate: courier.vehiclePlate ?? '',
    vehicle_type: courier.vehicleType ?? '',
    role: 'courier',
    password_hash: courier.passwordHash,
    salt: courier.salt,
    lat: courier.lat ?? 30.055,
    lng: courier.lng ?? 31.335,
    heading: courier.heading ?? null,
    speed_kmh: courier.speedKmh ?? null,
    gps_accuracy: courier.gpsAccuracy ?? null,
    gps_active: Boolean(courier.gpsActive),
    last_seen_at: courier.lastSeenAt ?? null,
    is_active: courier.isActive,
    created_at: courier.createdAt,
  });
  if (error) {
    return buildSupabaseErrorResult(error);
  }
  return { ok: true };
}

export async function upsertDriverToSupabase(driver: DriverRecord): Promise<SupabaseSyncResult> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: true };
  markLocalWrite();
  const { error } = await client.from('profiles').upsert({
    id: driver.id,
    username: driver.username,
    full_name: driver.fullName,
    phone: driver.phone,
    vehicle_type: driver.vehicleType,
    vehicle_plate: driver.vehiclePlate,
    role: 'driver',
    password_hash: driver.passwordHash,
    salt: driver.salt,
    is_active: driver.isActive,
    created_at: driver.createdAt,
  });
  if (error) {
    return buildSupabaseErrorResult(error);
  }
  return { ok: true };
}

export async function upsertEmployeeToSupabase(employee: EmployeeRecord): Promise<SupabaseSyncResult> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: true };
  markLocalWrite();
  const { error } = await client.from('profiles').upsert({
    id: employee.id,
    username: employee.username,
    full_name: employee.fullName,
    phone: employee.phone,
    zone: employee.jobTitle,
    job_title: employee.jobTitle,
    permissions: employee.permissions,
    track_account_code: employee.trackAccountCode ?? '',
    role: 'employee',
    password_hash: employee.passwordHash,
    salt: employee.salt,
    is_active: employee.isActive,
    created_at: employee.createdAt,
  });
  if (error) {
    return buildSupabaseErrorResult(error);
  }
  return { ok: true };
}

export async function upsertMerchantToSupabase(merchant: MerchantRecord): Promise<SupabaseSyncResult> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: true };
  markLocalWrite();
  const { error } = await client.from('profiles').upsert({
    id: merchant.id,
    username: merchant.username,
    full_name: merchant.fullName,
    phone: merchant.phone,
    address: merchant.address,
    zone: merchant.zone,
    track_account_code: merchant.trackAccountCode,
    role: 'merchant',
    password_hash: merchant.passwordHash,
    salt: merchant.salt,
    is_active: merchant.isActive,
    created_at: merchant.createdAt,
  });
  if (error) {
    return buildSupabaseErrorResult(error);
  }
  return { ok: true };
}

export async function upsertMissionToSupabase(mission: MissionRecord): Promise<SupabaseSyncResult> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: true };
  markLocalWrite();

  const { error: missionErr } = await client.from('missions').upsert({
    id: mission.id,
    mission_code: mission.missionCode,
    mission_type: mission.missionType,
    status: mission.status,
    courier_id: isUuid(mission.courierId) ? mission.courierId : null,
    courier_name: mission.courierName,
    driver_id: isUuid(mission.driverId) ? mission.driverId : null,
    driver_name: mission.driverName ?? '',
    driver_phone: mission.driverPhone ?? '',
    vehicle_plate: mission.vehiclePlate ?? '',
    merchant_id: isUuid(mission.merchantId) ? mission.merchantId : null,
    merchant_name: mission.merchantName,
    merchant_phone: mission.merchantPhone,
    address: mission.address,
    location_url: mission.locationUrl ?? '',
    expected_count: mission.expectedCount,
    notes: mission.notes,
    track_code: mission.trackCode ?? '',
    status_reason: mission.statusReason ?? '',
    postponed_to: mission.postponedTo ?? '',
    warehouse_rack: mission.warehouseRack ?? '',
    warehouse_shelved_at: mission.warehouseShelvedAt ?? null,
    archived: Boolean(mission.archived),
    lat: mission.lat ?? null,
    lng: mission.lng ?? null,
    receipt_code: mission.receiptCode ?? null,
    total_cod: mission.totalCod,
    created_at: mission.createdAt,
    completed_at: mission.completedAt ?? null,
  });

  if (missionErr) {
    return buildSupabaseErrorResult(missionErr);
  }

  if (mission.shipments.length > 0) {
    const { error: shipErr } = await client.from('shipments').upsert(
      mission.shipments.map((s) => ({
        id: s.id,
        mission_id: mission.id,
        tracking_number: s.trackingNumber,
        customer_name: s.customerName,
        address: s.address,
        cod_amount: s.codAmount,
        scanned_by_ai: s.scannedByAi,
        created_at: s.createdAt,
      })),
    );
    if (shipErr) {
      return { ok: false, missingTables: isMissingTableError(shipErr), error: shipErr.message };
    }
  }

  if (mission.media.length > 0) {
    const { error: mediaErr } = await client.from('mission_media').upsert(
      mission.media.map((m) => ({
        id: m.id,
        mission_id: mission.id,
        media_type: m.type,
        filename: m.filename,
        mime_type: m.mimeType,
        label: m.label ?? '',
        storage_path: m.storagePath || `missions/${mission.id}/${m.filename}`,
        public_url: m.supabaseUrl ?? `/api/uploads/${m.filename}`,
        created_at: m.createdAt,
      })),
    );
    if (mediaErr) {
      return { ok: false, missingTables: isMissingTableError(mediaErr), error: mediaErr.message };
    }
  }

  return { ok: true };
}

export async function deleteMissionFromSupabase(id: string): Promise<SupabaseSyncResult> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: true };
  markLocalWrite();
  const { error } = await client.from('missions').delete().eq('id', id);
  if (error) {
    return { ok: false, missingTables: isMissingTableError(error), error: error.message };
  }
  return { ok: true };
}

export async function upsertDeliveryToSupabase(delivery: DeliveryShipmentRecord): Promise<SupabaseSyncResult> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: true };
  markLocalWrite();
  const { error } = await client.from('deliveries').upsert({
    id: delivery.id,
    tracking_number: delivery.trackingNumber,
    customer_name: delivery.customerName,
    customer_phone: delivery.customerPhone,
    address: delivery.address,
    cod_amount: delivery.codAmount,
    status: delivery.status,
    courier_id: isUuid(delivery.courierId) ? delivery.courierId : null,
    courier_name: delivery.courierName,
    driver_id: isUuid(delivery.driverId) ? delivery.driverId : null,
    driver_name: delivery.driverName ?? '',
    driver_phone: delivery.driverPhone ?? '',
    vehicle_plate: delivery.vehiclePlate ?? '',
    merchant_id: isUuid(delivery.merchantId) ? delivery.merchantId : null,
    merchant_name: delivery.merchantName,
    notes: delivery.notes,
    status_reason: delivery.statusReason ?? '',
    warehouse_rack: delivery.warehouseRack ?? '',
    archived: Boolean(delivery.archived),
    lat: delivery.lat ?? null,
    lng: delivery.lng ?? null,
    media: delivery.media,
    created_at: delivery.createdAt,
    updated_at: delivery.updatedAt,
  });
  if (error) {
    return buildSupabaseErrorResult(error);
  }
  return { ok: true };
}

export async function deleteDeliveryFromSupabase(id: string): Promise<SupabaseSyncResult> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: true };
  markLocalWrite();
  const { error } = await client.from('deliveries').delete().eq('id', id);
  if (error) {
    return { ok: false, missingTables: isMissingTableError(error), error: error.message };
  }
  return { ok: true };
}

export async function insertAttendanceToSupabase(entry: AttendanceRecord): Promise<SupabaseSyncResult> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: true };
  markLocalWrite();
  const basePayload = {
    id: entry.id,
    user_id: entry.userId,
    user_name: entry.userName,
    user_role: entry.userRole,
    action: entry.action,
    timestamp: entry.timestamp,
    notes: entry.notes,
    vehicle_plate: entry.vehiclePlate ?? '',
  };
  const { error } = await client.from('attendance').upsert({
    ...basePayload,
    lat: typeof entry.lat === 'number' && Number.isFinite(entry.lat) ? entry.lat : null,
    lng: typeof entry.lng === 'number' && Number.isFinite(entry.lng) ? entry.lng : null,
    location_url: entry.locationUrl ?? '',
  });
  if (error) {
    const code = String(error.code || '').toUpperCase();
    const msg = String(error.message || '').toLowerCase();
    if (code === '42703' || code === 'PGRST204' || msg.includes('column') || msg.includes('schema cache')) {
      const retry = await client.from('attendance').upsert(basePayload);
      if (!retry.error) return { ok: true };
      return { ok: false, missingTables: isMissingTableError(retry.error), error: retry.error.message };
    }
    return { ok: false, missingTables: isMissingTableError(error), error: error.message };
  }
  return { ok: true };
}

export async function insertActivityToSupabase(entry: ActivityLogRecord): Promise<SupabaseSyncResult> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: true };
  markLocalWrite();
  const { error } = await client.from('activities').upsert({
    id: entry.id,
    timestamp: entry.timestamp,
    actor_id: entry.actorId,
    actor_name: entry.actorName,
    actor_role: entry.actorRole,
    action_type: entry.actionType,
    summary: entry.summary,
    target_id: entry.targetId ?? null,
  });
  if (error) {
    return { ok: false, missingTables: isMissingTableError(error), error: error.message };
  }
  return { ok: true };
}

export async function upsertSettingsToSupabase(settings: SystemSettings): Promise<SupabaseSyncResult> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: true };
  markLocalWrite();
  const { error } = await client.from('app_settings').upsert({
    id: 'default',
    settings,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    return { ok: false, missingTables: isMissingTableError(error), error: error.message };
  }
  return { ok: true };
}

export async function factoryResetInSupabase(
  scope: 'operations' | 'full',
  defaultSettings: SystemSettings,
): Promise<SupabaseSyncResult> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: true };
  markLocalWrite();

  const tablesToClear = ['shipments', 'mission_media', 'missions', 'deliveries', 'attendance', 'activities'];
  for (const t of tablesToClear) {
    const { error } = await client.from(t).delete().neq('id', '00000000-0000-0000-0000-000000000000');
    if (error) {
      return { ok: false, missingTables: isMissingTableError(error), error: error.message };
    }
  }

  if (scope === 'full') {
    const { error: profErr } = await client
      .from('profiles')
      .delete()
      .in('role', ['courier', 'driver', 'employee', 'merchant']);
    if (profErr) {
      return buildSupabaseErrorResult(profErr);
    }
    const setRes = await upsertSettingsToSupabase(defaultSettings);
    if (!setRes.ok) return setRes;
  }

  return { ok: true };
}

export async function pushFullStateToSupabasePostgres(state: DatabaseState): Promise<SupabaseSyncResult> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: true };

  if (state.admin) {
    const res = await upsertAdminToSupabase(state.admin);
    if (!res.ok) return res;
  }
  for (const c of state.couriers) {
    const res = await upsertCourierToSupabase(c);
    if (!res.ok) return res;
  }
  for (const d of state.drivers) {
    const res = await upsertDriverToSupabase(d);
    if (!res.ok) return res;
  }
  for (const e of state.employees) {
    const res = await upsertEmployeeToSupabase(e);
    if (!res.ok) return res;
  }
  for (const m of state.merchants) {
    const res = await upsertMerchantToSupabase(m);
    if (!res.ok) return res;
  }
  for (const mission of state.missions) {
    const res = await upsertMissionToSupabase(mission);
    if (!res.ok) return res;
  }
  for (const del of state.deliveries) {
    const res = await upsertDeliveryToSupabase(del);
    if (!res.ok) return res;
  }
  for (const att of state.attendance.slice(0, 200)) {
    const res = await insertAttendanceToSupabase(att);
    if (!res.ok) return res;
  }
  for (const act of state.activities.slice(0, 200)) {
    const res = await insertActivityToSupabase(act);
    if (!res.ok) return res;
  }
  return upsertSettingsToSupabase(state.settings);
}

export function startSupabaseRealtime(onRemoteChange: (table: string) => void): void {
  const client = getSupabaseAdmin();
  if (!client || realtimeChannel) return;

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let lastTable = 'missions';

  realtimeChannel = client.channel('fastpickup-db-sync');
  for (const table of REQUIRED_TABLES) {
    realtimeChannel = realtimeChannel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table },
      () => {
        // Ignore rapid echoes immediately caused by this server instance's own writes
        if (Date.now() - lastLocalWriteAt < 900) return;
        lastTable = table;
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          onRemoteChange(lastTable);
        }, 350);
      },
    );
  }

  realtimeChannel.subscribe((status) => {
    realtimeSubscribed = status === 'SUBSCRIBED';
  });
}
