export type PriorityLevel = 'urgent' | 'high' | 'normal';

export type PickupStatus =
  | 'pending'           // في الانتظار - لم يسند بعد
  | 'assigned'          // تم الإسناد للمندوب
  | 'on_way'            // المندوب في الطريق للتاجر
  | 'arrived'           // المندوب وصل لمقر التاجر
  | 'counting'          // جاري عد ومسح الشحنات
  | 'picked_up'         // تم الاستلام بنجاح من التاجر
  | 'delivered_to_hub'  // تم التوريد لمقر/مخزن شركة الشحن
  | 'cancelled';        // ملغي / تعذر الاستلام

export type VehicleType = 'motorcycle' | 'van' | 'car' | 'bicycle';

export interface Courier {
  id: string;
  name: string;
  code: string;           // كود المندوب مثل C-101
  username: string;       // اسم المستخدم للدخول
  password: string;       // كلمة المرور أو PIN للدخول
  phone: string;
  email?: string;
  avatar: string;
  vehicleType: VehicleType;
  vehiclePlate: string;
  zone: string;           // المنطقة الرئيسية
  status: 'active' | 'busy' | 'offline';
  currentLocationName: string;
  lat?: number;
  lng?: number;
  activeTasksCount: number;
  completedTodayCount: number;
  batteryLevel?: number;
  rating?: number;
}

export interface Merchant {
  id: string;
  name: string;           // اسم التاجر / المسؤول
  storeName: string;      // اسم المتجر أو البراند
  code: string;           // كود التاجر مثل M-501
  phone: string;
  altPhone?: string;
  city: string;
  zone: string;
  address: string;
  landmark?: string;      // علامة مميزة
  lat?: number;
  lng?: number;
  category: string;       // فئة المنتجات (ملابس، إلكترونيات، مستحضرات...)
  notes?: string;         // ملاحظات التاجر
  totalPickupsCompleted: number;
}

export interface PickupTaskHistoryItem {
  id: string;
  timestamp: string;
  action: string;
  status: PickupStatus;
  note?: string;
  performedBy: string;
}

export interface PickupTask {
  id: string;
  code: string;                 // e.g., PK-1092
  merchantId: string;
  merchant: Merchant;
  courierId?: string | null;
  courier?: Courier | null;
  createdAt: string;
  scheduledTime: string;        // مثلاً: اليوم 2:00 م - 4:00 م
  priority: PriorityLevel;
  expectedParcelsCount: number;
  actualParcelsCount: number;
  status: PickupStatus;
  cancellationReason?: string;
  scannedBarcodes: string[];
  notes?: string;
  merchantSignature?: string;    // Base64 data URL
  proofPhotoUrl?: string;       // Base64 photo
  receiptNumber?: string;
  completedAt?: string;
  deliveredToHubAt?: string;
  history: PickupTaskHistoryItem[];
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  type: 'dispatch' | 'status_change' | 'scan' | 'completed' | 'cancelled' | 'alert';
  courierName?: string;
  merchantName: string;
  taskCode: string;
  title: string;
  details: string;
}

export interface Company {
  id: string;
  name: string;
  username: string;
  password: string;
  phone: string;
  trackingPrefix: string; // e.g., SHP-, AMZ-
  nextSequence: number;
  isActive: boolean;
  createdAt: string;
}

export type ShipmentStatus =
  | 'pending_pickup'
  | 'picked_up'
  | 'in_warehouse'
  | 'out_for_delivery'
  | 'delivered'
  | 'returned';

export interface Shipment {
  id: string;
  trackingNumber: string;
  companyId?: string | null;
  companyName?: string;
  senderName: string;
  senderPhone: string;
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
  zone: string;
  city: string;
  codAmount: number;
  shippingFee: number;
  weightKg: number;
  piecesCount: number;
  productDescription: string;
  status: ShipmentStatus;
  courierId?: string | null;
  courierName?: string;
  pickupId?: string;
  warehouseBin?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type AttendanceStatus = 'present' | 'late' | 'absent' | 'leave';

export interface AttendanceRecord {
  id: string;
  personId: string;
  personName: string;
  personRole: 'courier' | 'warehouse' | 'dispatcher' | 'admin';
  date: string; // YYYY-MM-DD
  checkInTime?: string;
  checkOutTime?: string;
  status: AttendanceStatus;
  zone?: string;
  notes?: string;
}

export type AppUserRole = 'admin' | 'dispatcher' | 'warehouse' | 'accountant';

export interface AppUser {
  id: string;
  fullName: string;
  username: string;
  password: string;
  phone: string;
  role: AppUserRole;
  zone?: string;
  isActive: boolean;
  createdAt: string;
}

export interface UserSession {
  isLoggedIn: boolean;
  role: 'admin' | 'courier' | 'company';
  courierId?: string; // if role === 'courier'
  companyId?: string; // if role === 'company'
  trackingPrefix?: string; // if role === 'company'
  userId?: string;
  username: string;
  displayName: string;
}
