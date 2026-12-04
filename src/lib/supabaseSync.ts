import { supabase, isSupabaseConfigured } from './supabase';
import {
  Company,
  AppUser,
  Courier,
  Merchant,
  PickupTask,
  Shipment,
  AttendanceRecord,
  ActivityEvent
} from '../types';

export interface SupabaseSnapshot {
  companies?: Company[];
  appUsers?: AppUser[];
  couriers?: Courier[];
  merchants?: Merchant[];
  pickups?: PickupTask[];
  shipments?: Shipment[];
  attendanceRecords?: AttendanceRecord[];
  activityLog?: ActivityEvent[];
}

// Mappers: CamelCase <-> SnakeCase for Supabase tables
export const toDbCompany = (c: Company) => ({
  id: c.id,
  name: c.name,
  username: c.username,
  password: c.password,
  phone: c.phone,
  tracking_prefix: c.trackingPrefix,
  next_sequence: c.nextSequence,
  is_active: c.isActive,
  created_at: c.createdAt
});

export const fromDbCompany = (r: Record<string, unknown>): Company => ({
  id: String(r.id),
  name: String(r.name || ''),
  username: String(r.username || ''),
  password: String(r.password || ''),
  phone: String(r.phone || ''),
  trackingPrefix: String(r.tracking_prefix || 'SHP-'),
  nextSequence: Number(r.next_sequence || 10001),
  isActive: r.is_active !== false,
  createdAt: String(r.created_at || '')
});

export const toDbAppUser = (u: AppUser) => ({
  id: u.id,
  full_name: u.fullName,
  username: u.username,
  password: u.password,
  phone: u.phone,
  role: u.role,
  zone: u.zone || '',
  is_active: u.isActive,
  created_at: u.createdAt
});

export const fromDbAppUser = (r: Record<string, unknown>): AppUser => ({
  id: String(r.id),
  fullName: String(r.full_name || ''),
  username: String(r.username || ''),
  password: String(r.password || ''),
  phone: String(r.phone || ''),
  role: (r.role as AppUser['role']) || 'dispatcher',
  zone: String(r.zone || ''),
  isActive: r.is_active !== false,
  createdAt: String(r.created_at || '')
});

export const toDbCourier = (c: Courier) => ({
  id: c.id,
  name: c.name,
  code: c.code,
  username: c.username,
  password: c.password,
  phone: c.phone,
  email: c.email || null,
  avatar: c.avatar,
  vehicle_type: c.vehicleType,
  vehicle_plate: c.vehiclePlate,
  zone: c.zone,
  status: c.status,
  current_location_name: c.currentLocationName,
  lat: c.lat ?? null,
  lng: c.lng ?? null,
  active_tasks_count: c.activeTasksCount,
  completed_today_count: c.completedTodayCount,
  battery_level: c.batteryLevel ?? null,
  rating: c.rating ?? null
});

export const fromDbCourier = (r: Record<string, unknown>): Courier => ({
  id: String(r.id),
  name: String(r.name || ''),
  code: String(r.code || ''),
  username: String(r.username || ''),
  password: String(r.password || '123'),
  phone: String(r.phone || ''),
  email: r.email ? String(r.email) : undefined,
  avatar: String(r.avatar || ''),
  vehicleType: (r.vehicle_type as Courier['vehicleType']) || 'motorcycle',
  vehiclePlate: String(r.vehicle_plate || ''),
  zone: String(r.zone || ''),
  status: (r.status as Courier['status']) || 'active',
  currentLocationName: String(r.current_location_name || ''),
  lat: r.lat != null ? Number(r.lat) : undefined,
  lng: r.lng != null ? Number(r.lng) : undefined,
  activeTasksCount: Number(r.active_tasks_count || 0),
  completedTodayCount: Number(r.completed_today_count || 0),
  batteryLevel: r.battery_level != null ? Number(r.battery_level) : undefined,
  rating: r.rating != null ? Number(r.rating) : undefined
});

export const toDbMerchant = (m: Merchant) => ({
  id: m.id,
  name: m.name,
  store_name: m.storeName,
  code: m.code,
  phone: m.phone,
  alt_phone: m.altPhone || null,
  city: m.city,
  zone: m.zone,
  address: m.address,
  landmark: m.landmark || null,
  lat: m.lat ?? null,
  lng: m.lng ?? null,
  category: m.category,
  notes: m.notes || null,
  total_pickups_completed: m.totalPickupsCompleted
});

export const fromDbMerchant = (r: Record<string, unknown>): Merchant => ({
  id: String(r.id),
  name: String(r.name || ''),
  storeName: String(r.store_name || ''),
  code: String(r.code || ''),
  phone: String(r.phone || ''),
  altPhone: r.alt_phone ? String(r.alt_phone) : undefined,
  city: String(r.city || 'القاهرة'),
  zone: String(r.zone || ''),
  address: String(r.address || ''),
  landmark: r.landmark ? String(r.landmark) : undefined,
  lat: r.lat != null ? Number(r.lat) : undefined,
  lng: r.lng != null ? Number(r.lng) : undefined,
  category: String(r.category || 'عام'),
  notes: r.notes ? String(r.notes) : undefined,
  totalPickupsCompleted: Number(r.total_pickups_completed || 0)
});

export const toDbPickup = (p: PickupTask) => ({
  id: p.id,
  code: p.code,
  merchant_id: p.merchantId,
  merchant_data: p.merchant,
  courier_id: p.courierId ?? null,
  courier_data: p.courier ?? null,
  created_at: p.createdAt,
  scheduled_time: p.scheduledTime,
  priority: p.priority,
  expected_parcels_count: p.expectedParcelsCount,
  actual_parcels_count: p.actualParcelsCount,
  status: p.status,
  cancellation_reason: p.cancellationReason || null,
  scanned_barcodes: p.scannedBarcodes || [],
  notes: p.notes || null,
  merchant_signature: p.merchantSignature || null,
  proof_photo_url: p.proofPhotoUrl || null,
  receipt_number: p.receiptNumber || null,
  completed_at: p.completedAt || null,
  delivered_to_hub_at: p.deliveredToHubAt || null,
  history: p.history || []
});

export const fromDbPickup = (r: Record<string, unknown>): PickupTask => ({
  id: String(r.id),
  code: String(r.code || ''),
  merchantId: String(r.merchant_id || ''),
  merchant: r.merchant_data as Merchant,
  courierId: r.courier_id ? String(r.courier_id) : null,
  courier: (r.courier_data as Courier | null) ?? null,
  createdAt: String(r.created_at || ''),
  scheduledTime: String(r.scheduled_time || ''),
  priority: (r.priority as PickupTask['priority']) || 'normal',
  expectedParcelsCount: Number(r.expected_parcels_count || 1),
  actualParcelsCount: Number(r.actual_parcels_count || 0),
  status: (r.status as PickupTask['status']) || 'pending',
  cancellationReason: r.cancellation_reason ? String(r.cancellation_reason) : undefined,
  scannedBarcodes: Array.isArray(r.scanned_barcodes) ? (r.scanned_barcodes as string[]) : [],
  notes: r.notes ? String(r.notes) : undefined,
  merchantSignature: r.merchant_signature ? String(r.merchant_signature) : undefined,
  proofPhotoUrl: r.proof_photo_url ? String(r.proof_photo_url) : undefined,
  receiptNumber: r.receipt_number ? String(r.receipt_number) : undefined,
  completedAt: r.completed_at ? String(r.completed_at) : undefined,
  deliveredToHubAt: r.delivered_to_hub_at ? String(r.delivered_to_hub_at) : undefined,
  history: Array.isArray(r.history) ? (r.history as PickupTask['history']) : []
});

export const toDbShipment = (s: Shipment) => ({
  id: s.id,
  tracking_number: s.trackingNumber,
  company_id: s.companyId ?? null,
  company_name: s.companyName || null,
  sender_name: s.senderName,
  sender_phone: s.senderPhone,
  recipient_name: s.recipientName,
  recipient_phone: s.recipientPhone,
  recipient_address: s.recipientAddress,
  zone: s.zone,
  city: s.city,
  cod_amount: s.codAmount,
  shipping_fee: s.shippingFee,
  weight_kg: s.weightKg,
  pieces_count: s.piecesCount,
  product_description: s.productDescription,
  status: s.status,
  courier_id: s.courierId ?? null,
  courier_name: s.courierName || null,
  pickup_id: s.pickupId || null,
  warehouse_bin: s.warehouseBin || null,
  notes: s.notes || null,
  created_at: s.createdAt,
  updated_at: s.updatedAt
});

export const fromDbShipment = (r: Record<string, unknown>): Shipment => ({
  id: String(r.id),
  trackingNumber: String(r.tracking_number || ''),
  companyId: r.company_id ? String(r.company_id) : null,
  companyName: r.company_name ? String(r.company_name) : undefined,
  senderName: String(r.sender_name || ''),
  senderPhone: String(r.sender_phone || ''),
  recipientName: String(r.recipient_name || ''),
  recipientPhone: String(r.recipient_phone || ''),
  recipientAddress: String(r.recipient_address || ''),
  zone: String(r.zone || ''),
  city: String(r.city || 'القاهرة'),
  codAmount: Number(r.cod_amount || 0),
  shippingFee: Number(r.shipping_fee || 0),
  weightKg: Number(r.weight_kg || 1),
  piecesCount: Number(r.pieces_count || 1),
  productDescription: String(r.product_description || ''),
  status: (r.status as Shipment['status']) || 'pending_pickup',
  courierId: r.courier_id ? String(r.courier_id) : null,
  courierName: r.courier_name ? String(r.courier_name) : undefined,
  pickupId: r.pickup_id ? String(r.pickup_id) : undefined,
  warehouseBin: r.warehouse_bin ? String(r.warehouse_bin) : undefined,
  notes: r.notes ? String(r.notes) : undefined,
  createdAt: String(r.created_at || ''),
  updatedAt: String(r.updated_at || '')
});

export const toDbAttendance = (a: AttendanceRecord) => ({
  id: a.id,
  person_id: a.personId,
  person_name: a.personName,
  person_role: a.personRole,
  date: a.date,
  check_in_time: a.checkInTime || null,
  check_out_time: a.checkOutTime || null,
  status: a.status,
  zone: a.zone || '',
  notes: a.notes || ''
});

export const fromDbAttendance = (r: Record<string, unknown>): AttendanceRecord => ({
  id: String(r.id),
  personId: String(r.person_id || ''),
  personName: String(r.person_name || ''),
  personRole: (r.person_role as AttendanceRecord['personRole']) || 'courier',
  date: String(r.date || ''),
  checkInTime: r.check_in_time ? String(r.check_in_time) : undefined,
  checkOutTime: r.check_out_time ? String(r.check_out_time) : undefined,
  status: (r.status as AttendanceRecord['status']) || 'present',
  zone: r.zone ? String(r.zone) : '',
  notes: r.notes ? String(r.notes) : ''
});

export const toDbActivity = (ev: ActivityEvent) => ({
  id: ev.id,
  timestamp: ev.timestamp,
  type: ev.type,
  courier_name: ev.courierName || null,
  merchant_name: ev.merchantName,
  task_code: ev.taskCode,
  title: ev.title,
  details: ev.details
});

export const fromDbActivity = (r: Record<string, unknown>): ActivityEvent => ({
  id: String(r.id),
  timestamp: String(r.timestamp || ''),
  type: (r.type as ActivityEvent['type']) || 'status_change',
  courierName: r.courier_name ? String(r.courier_name) : undefined,
  merchantName: String(r.merchant_name || ''),
  taskCode: String(r.task_code || ''),
  title: String(r.title || ''),
  details: String(r.details || '')
});

// Safe Supabase operations (never throw 500/404 or clear local session)
export async function fetchAllFromSupabase(): Promise<SupabaseSnapshot | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  try {
    const [
      companiesRes,
      usersRes,
      couriersRes,
      merchantsRes,
      pickupsRes,
      shipmentsRes,
      attendanceRes,
      activityRes
    ] = await Promise.all([
      supabase.from('companies').select('*'),
      supabase.from('app_users').select('*'),
      supabase.from('couriers').select('*'),
      supabase.from('merchants').select('*'),
      supabase.from('pickups').select('*'),
      supabase.from('shipments').select('*'),
      supabase.from('attendance_records').select('*'),
      supabase.from('activity_logs').select('*').limit(50)
    ]);

    const snapshot: SupabaseSnapshot = {};

    if (!companiesRes.error && Array.isArray(companiesRes.data) && companiesRes.data.length > 0) {
      snapshot.companies = companiesRes.data.map(fromDbCompany);
    }
    if (!usersRes.error && Array.isArray(usersRes.data) && usersRes.data.length > 0) {
      snapshot.appUsers = usersRes.data.map(fromDbAppUser);
    }
    if (!couriersRes.error && Array.isArray(couriersRes.data) && couriersRes.data.length > 0) {
      snapshot.couriers = couriersRes.data.map(fromDbCourier);
    }
    if (!merchantsRes.error && Array.isArray(merchantsRes.data) && merchantsRes.data.length > 0) {
      snapshot.merchants = merchantsRes.data.map(fromDbMerchant);
    }
    if (!pickupsRes.error && Array.isArray(pickupsRes.data) && pickupsRes.data.length > 0) {
      snapshot.pickups = pickupsRes.data.map(fromDbPickup);
    }
    if (!shipmentsRes.error && Array.isArray(shipmentsRes.data) && shipmentsRes.data.length > 0) {
      snapshot.shipments = shipmentsRes.data.map(fromDbShipment);
    }
    if (!attendanceRes.error && Array.isArray(attendanceRes.data) && attendanceRes.data.length > 0) {
      snapshot.attendanceRecords = attendanceRes.data.map(fromDbAttendance);
    }
    if (!activityRes.error && Array.isArray(activityRes.data) && activityRes.data.length > 0) {
      snapshot.activityLog = activityRes.data.map(fromDbActivity);
    }

    return snapshot;
  } catch (err) {
    console.warn('Supabase fetch skipped (using local cache):', err);
    return null;
  }
}

export async function dbUpsert(table: string, payload: Record<string, unknown> | Record<string, unknown>[]) {
  if (!isSupabaseConfigured || !supabase) return;
  try {
    const { error } = await supabase.from(table).upsert(payload, { onConflict: 'id' });
    if (error) {
      console.warn(`Supabase upsert warning on ${table}:`, error.message);
    }
  } catch (err) {
    console.warn(`Supabase upsert error on ${table}:`, err);
  }
}

export async function dbDelete(table: string, id: string) {
  if (!isSupabaseConfigured || !supabase) return;
  try {
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) {
      console.warn(`Supabase delete warning on ${table}:`, error.message);
    }
  } catch (err) {
    console.warn(`Supabase delete error on ${table}:`, err);
  }
}
