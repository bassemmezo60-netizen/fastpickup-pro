export type UserRole = 'admin' | 'employee' | 'courier' | 'driver' | 'merchant';

export type EmployeePermission =
  | 'qr_center'
  | 'pickup_orders'
  | 'pickups_returns'
  | 'deliveries'
  | 'field_radar'
  | 'route_nav'
  | 'warehouse'
  | 'warehouse_stock'
  | 'attendance'
  | 'archive_ops'
  | 'archive_cloud'
  | 'system_logs'
  | 'fleet_merchants'
  | 'diagnostics'
  | 'users_mgmt'
  | 'settings';

export type MissionType = 'pickup' | 'pull' | 'return';

export type MissionStatus =
  | 'pending'
  | 'assigned'
  | 'en_route'
  | 'arrived'
  | 'completed'
  | 'delivered_to_hub'
  | 'warehouse_stocked'
  | 'cancelled'
  | 'merchant_not_ready'
  | 'postponed';

export type DeliveryStatus =
  | 'pending'
  | 'assigned'
  | 'out_for_delivery'
  | 'delivered'
  | 'returned'
  | 'postponed'
  | 'cancelled';

export interface AdminRecord {
  username: string;
  fullName: string;
  passwordHash: string;
  salt: string;
  createdAt: string;
}

export interface CourierRecord {
  id: string;
  username: string;
  fullName: string;
  phone: string;
  zone: string;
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
  lastSeenAt?: string;
  passwordHash: string;
  salt: string;
  isActive: boolean;
  createdAt: string;
}

export interface PublicCourier {
  id: string;
  username: string;
  fullName: string;
  phone: string;
  zone: string;
  driverName: string;
  driverPhone: string;
  vehiclePlate: string;
  vehicleType: string;
  lat: number;
  lng: number;
  heading?: number;
  speedKmh?: number;
  gpsAccuracy?: number;
  gpsActive?: boolean;
  lastSeenAt?: string;
  isActive: boolean;
  createdAt: string;
}

export interface DriverRecord {
  id: string;
  username: string;
  fullName: string;
  phone: string;
  vehicleType: string;
  vehiclePlate: string;
  passwordHash: string;
  salt: string;
  isActive: boolean;
  createdAt: string;
}

export interface PublicDriver {
  id: string;
  username: string;
  fullName: string;
  phone: string;
  vehicleType: string;
  vehiclePlate: string;
  isActive: boolean;
  createdAt: string;
}

export interface EmployeeRecord {
  id: string;
  username: string;
  fullName: string;
  phone: string;
  jobTitle: string;
  permissions: EmployeePermission[];
  trackAccountCode?: string;
  passwordHash: string;
  salt: string;
  isActive: boolean;
  createdAt: string;
}

export interface PublicEmployee {
  id: string;
  username: string;
  fullName: string;
  phone: string;
  jobTitle: string;
  permissions: EmployeePermission[];
  trackAccountCode?: string;
  isActive: boolean;
  createdAt: string;
}

export interface MerchantRecord {
  id: string;
  username: string;
  fullName: string;
  phone: string;
  address: string;
  zone: string;
  trackAccountCode: string;
  passwordHash: string;
  salt: string;
  isActive: boolean;
  createdAt: string;
}

export interface PublicMerchant {
  id: string;
  username: string;
  fullName: string;
  phone: string;
  address: string;
  zone: string;
  trackAccountCode: string;
  isActive: boolean;
  createdAt: string;
}

export interface ShipmentItem {
  id: string;
  trackingNumber: string;
  customerName: string;
  address: string;
  codAmount: number;
  scannedByAi: boolean;
  createdAt: string;
}

export interface MissionMediaItem {
  id: string;
  type: 'product_photo' | 'waybill_photo' | 'warehouse_photo' | 'signature';
  filename: string;
  mimeType: string;
  storagePath?: string;
  supabaseUrl?: string;
  label?: string;
  createdAt: string;
}

export interface MissionRecord {
  id: string;
  missionCode: string;
  missionType: MissionType;
  status: MissionStatus;
  courierId: string | null;
  courierName: string;
  driverId?: string | null;
  driverName?: string;
  driverPhone?: string;
  vehiclePlate?: string;
  merchantId?: string | null;
  merchantName: string;
  merchantPhone: string;
  address: string;
  expectedCount: number;
  notes: string;
  trackCode?: string;
  statusReason?: string;
  postponedTo?: string;
  warehouseRack?: string;
  warehouseShelvedAt?: string;
  archived?: boolean;
  locationUrl?: string;
  lat?: number;
  lng?: number;
  shipments: ShipmentItem[];
  media: MissionMediaItem[];
  receiptCode?: string;
  totalCod: number;
  createdAt: string;
  completedAt?: string;
}

export interface DeliveryShipmentRecord {
  id: string;
  trackingNumber: string;
  customerName: string;
  customerPhone: string;
  address: string;
  codAmount: number;
  status: DeliveryStatus;
  courierId: string | null;
  courierName: string;
  driverId?: string | null;
  driverName?: string;
  driverPhone?: string;
  vehiclePlate?: string;
  merchantId?: string | null;
  merchantName: string;
  notes: string;
  statusReason?: string;
  warehouseRack?: string;
  archived?: boolean;
  lat?: number;
  lng?: number;
  media: MissionMediaItem[];
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  action: 'check_in' | 'check_out';
  timestamp: string;
  notes: string;
  vehiclePlate?: string;
  lat?: number;
  lng?: number;
  locationUrl?: string;
}

export interface ActivityLogRecord {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  actionType: string;
  summary: string;
  targetId?: string;
}

export interface SystemSettings {
  companyName: string;
  companyLogoEmoji: string;
  companySubtitle: string;
  announcementBanner: string;
  loginWelcomeTitle: string;
  loginWelcomeSubtitle: string;
  receiptHeaderText: string;
  receiptFooterText: string;
  dispatchNoteTemplate: string;
  whatsappTemplate: string;
  pickupLabel: string;
  pullLabel: string;
  returnLabel: string;
  courierAppTitle: string;
  merchantPortalTitle: string;
  currencyLabel: string;
  customReasons: string[];
  shipmentConditions: string[];
  warehouseZones: string[];
  defaultExpectedCount: number;
  gpsPollIntervalSec: number;
  maxCodLimit: number;
  requireProductPhoto: boolean;
  requireSignature: boolean;
  enableWhatsAppShare: boolean;
  autoArchiveAfterHub: boolean;
  allowMerchantLocationLink: boolean;
  allowCourierQuickScan: boolean;
  allowAutoWaybillCamera: boolean;
  accentTheme: 'amber' | 'emerald' | 'sky' | 'rose';
}

export interface DatabaseState {
  admin: AdminRecord | null;
  couriers: CourierRecord[];
  drivers: DriverRecord[];
  employees: EmployeeRecord[];
  merchants: MerchantRecord[];
  missions: MissionRecord[];
  deliveries: DeliveryShipmentRecord[];
  attendance: AttendanceRecord[];
  activities: ActivityLogRecord[];
  settings: SystemSettings;
}
