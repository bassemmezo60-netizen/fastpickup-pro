import * as XLSX from 'xlsx';
import { buildGoogleMapsDirectionsUrl, formatTimeArabic, getMissionTypeLabel } from './api.ts';
import type { DeliveryShipment, Mission, SystemSettings } from '../types.ts';

export interface ParsedDeliveryExcelRow {
  trackingNumber?: string;
  customerName: string;
  customerPhone?: string;
  address: string;
  codAmount: number;
  merchantName?: string;
  notes?: string;
}

export interface WarehouseStockRow {
  id: string;
  trackingNumber: string;
  missionCode: string;
  sourceLabel: string;
  merchantName: string;
  customerName: string;
  address: string;
  locationUrl: string | null;
  codAmount: number;
  courierName: string;
  driverName: string;
  vehiclePlate: string;
  warehouseRack: string;
  statusLabel: string;
  enteredAt: string;
  missionRef?: Mission;
}

export interface MonthlyAttendanceSummaryRow {
  userId: string;
  userName: string;
  userRole: string;
  roleLabel: string;
  vehiclePlate: string;
  daysWorked: number;
  checkIns: number;
  checkOuts: number;
  lastPunchAt: string;
  lastLocationUrl: string;
}

export interface AttendanceDetailExportRow {
  userName: string;
  roleLabel: string;
  actionLabel: string;
  formattedTime: string;
  vehiclePlate: string;
  locationUrl: string;
  notes: string;
}

function safeExcelCell(value: unknown): string | number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  const str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function sanitizeRowCells(row: Record<string, unknown>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(row)) {
    out[k] = safeExcelCell(v);
  }
  return out;
}

function setSheetCols(ws: XLSX.WorkSheet, widths: number[]) {
  ws['!cols'] = widths.map((wch) => ({ wch }));
}

function normalizeHeader(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\s_\-./()]+/g, '');
}

const DELIVERY_HEADER_MAP: Record<string, keyof ParsedDeliveryExcelRow> = {
  // Tracking
  'رقمالشحنه': 'trackingNumber',
  'رقمالبوليصه': 'trackingNumber',
  'البوليصه': 'trackingNumber',
  'التراك': 'trackingNumber',
  'رقمالترك': 'trackingNumber',
  'رقمالكود': 'trackingNumber',
  tracking: 'trackingNumber',
  trackingnumber: 'trackingNumber',
  awb: 'trackingNumber',
  code: 'trackingNumber',
  barcode: 'trackingNumber',
  // Customer Name
  'اسمالعميل': 'customerName',
  'العميل': 'customerName',
  'المستلم': 'customerName',
  'اسمامستلم': 'customerName',
  'اسماالعميل': 'customerName',
  customer: 'customerName',
  customername: 'customerName',
  name: 'customerName',
  // Phone
  'الهاتف': 'customerPhone',
  'رقمالهاف': 'customerPhone',
  'رقمالهاتف': 'customerPhone',
  'الموبايل': 'customerPhone',
  'رقمالموبايل': 'customerPhone',
  'تليفون': 'customerPhone',
  phone: 'customerPhone',
  customerphone: 'customerPhone',
  mobile: 'customerPhone',
  // Address
  'العنوان': 'address',
  'عنوان': 'address',
  'عنوانالتسليم': 'address',
  'عنوانالعميل': 'address',
  address: 'address',
  location: 'address',
  // COD Amount
  'المبلغ': 'codAmount',
  'التحصيل': 'codAmount',
  'مبلغالتحصيل': 'codAmount',
  'السعر': 'codAmount',
  'الاجمالي': 'codAmount',
  cod: 'codAmount',
  codamount: 'codAmount',
  amount: 'codAmount',
  price: 'codAmount',
  // Merchant
  'التاجر': 'merchantName',
  'اسمتاجر': 'merchantName',
  'اسمالتاجر': 'merchantName',
  'المتجر': 'merchantName',
  'الراسل': 'merchantName',
  'المرسل': 'merchantName',
  merchant: 'merchantName',
  merchantname: 'merchantName',
  store: 'merchantName',
  // Notes
  'ملاحظات': 'notes',
  'ملاحظه': 'notes',
  notes: 'notes',
  note: 'notes',
};

export function downloadDeliveryImportTemplate(): void {
  const rows = [
    {
      'رقم البوليصة': 'FP-100501',
      'اسم العميل': 'أحمد محمود',
      'رقم الهاتف': '01012345678',
      'العنوان': 'مدينة نصر - شارع عباس العقاد عمارة 14',
      'المبلغ': 450,
      'التاجر': 'متجر النور فاشن',
      'ملاحظات': 'التسليم بعد الساعة 2 ظهراً',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows.map(sanitizeRowCells));
  setSheetCols(ws, [18, 22, 16, 36, 12, 22, 26]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'نموذج الشحنات');
  XLSX.writeFile(wb, 'fastpickup-shipments-template.xlsx');
}

export async function parseShipmentsExcelFile(file: File): Promise<{
  rows: ParsedDeliveryExcelRow[];
  skippedRows: number;
}> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) {
    throw new Error('ملف الإكسيل فارغ ولا يحتوي على أوراق عمل.');
  }
  const ws = wb.Sheets[firstSheet];
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
  if (rawObjects.length === 0) {
    throw new Error('لم يتم العثور على صفوف بيانات داخل ملف الإكسيل.');
  }

  const parsed: ParsedDeliveryExcelRow[] = [];
  let skippedRows = 0;

  for (const rawRow of rawObjects) {
    const mapped: Partial<ParsedDeliveryExcelRow> = {};
    for (const [colKey, cellVal] of Object.entries(rawRow)) {
      const targetField = DELIVERY_HEADER_MAP[normalizeHeader(colKey)];
      if (!targetField) continue;
      if (targetField === 'codAmount') {
        const cleanedNum = String(cellVal).replace(/[^\d.]/g, '');
        const num = Number(cleanedNum);
        mapped.codAmount = Number.isFinite(num) && num >= 0 ? num : 0;
      } else {
        mapped[targetField] = String(cellVal ?? '').trim();
      }
    }

    const customerName = (mapped.customerName || '').trim();
    const address = (mapped.address || '').trim();
    if (!customerName || !address) {
      skippedRows++;
      continue;
    }

    parsed.push({
      trackingNumber: mapped.trackingNumber?.trim() || undefined,
      customerName,
      customerPhone: mapped.customerPhone?.trim() || '',
      address,
      codAmount: mapped.codAmount ?? 0,
      merchantName: mapped.merchantName?.trim() || 'تاجر عام',
      notes: mapped.notes?.trim() || '',
    });
  }

  return { rows: parsed, skippedRows };
}

export function exportPickupsToExcel(
  missions: Mission[],
  settings: SystemSettings,
  statusLabels: Record<string, string>,
): void {
  const rows: Array<Record<string, string | number>> = [];

  for (const m of missions) {
    const typeLabel = getMissionTypeLabel(m.missionType, settings);
    const statusLabel = statusLabels[m.status] || m.status;
    const baseCreated = formatTimeArabic(m.createdAt);
    const baseCompleted = m.completedAt ? formatTimeArabic(m.completedAt) : '—';
    const baseShelved = m.warehouseShelvedAt ? formatTimeArabic(m.warehouseShelvedAt) : '—';
    const mapsUrl = buildGoogleMapsDirectionsUrl({
      locationUrl: m.locationUrl,
      lat: m.lat,
      lng: m.lng,
      address: m.address,
    });

    if (m.shipments.length === 0) {
      rows.push(
        sanitizeRowCells({
          'كود العملية': m.missionCode,
          'النوع': typeLabel,
          'تاريخ ووقت الإنشاء': baseCreated,
          'تاريخ ووقت الاستلام': baseCompleted,
          'التاجر / المتجر': m.merchantName,
          'هاتف التاجر': m.merchantPhone || '—',
          'العنوان': m.address,
          'رابط خرائط جوجل (GPS)': mapsUrl || '—',
          'المندوب': m.courierName || 'غير مسند',
          'السائق المرافق': m.driverName || '—',
          'رقم اللوحة': m.vehiclePlate || '—',
          'رقم البوليصة / التراك': m.trackCode || '—',
          'اسم العميل': '—',
          [`المبلغ (${settings.currencyLabel || 'ج.م'})`]: m.totalCod || 0,
          'عدد الطرود المتوقع': m.expectedCount,
          'الحالة': statusLabel,
          'سبب الحالة / التأجيل': [m.statusReason, m.postponedTo].filter(Boolean).join(' · ') || '—',
          'رف المخزن': m.warehouseRack || '—',
          'تاريخ دخول المخزن': baseShelved,
          'رقم الإيصال': m.receiptCode || '—',
        }),
      );
      continue;
    }

    for (const s of m.shipments) {
      rows.push(
        sanitizeRowCells({
          'كود العملية': m.missionCode,
          'النوع': typeLabel,
          'تاريخ ووقت الإنشاء': baseCreated,
          'تاريخ ووقت الاستلام': s.createdAt ? formatTimeArabic(s.createdAt) : baseCompleted,
          'التاجر / المتجر': m.merchantName,
          'هاتف التاجر': m.merchantPhone || '—',
          'العنوان': s.address || m.address,
          'رابط خرائط جوجل (GPS)': mapsUrl || '—',
          'المندوب': m.courierName || 'غير مسند',
          'السائق المرافق': m.driverName || '—',
          'رقم اللوحة': m.vehiclePlate || '—',
          'رقم البوليصة / التراك': s.trackingNumber,
          'اسم العميل': s.customerName,
          [`المبلغ (${settings.currencyLabel || 'ج.م'})`]: s.codAmount || 0,
          'عدد الطرود المتوقع': m.shipments.length,
          'الحالة': statusLabel,
          'سبب الحالة / التأجيل': [m.statusReason, m.postponedTo].filter(Boolean).join(' · ') || '—',
          'رف المخزن': m.warehouseRack || '—',
          'تاريخ دخول المخزن': baseShelved,
          'رقم الإيصال': m.receiptCode || '—',
        }),
      );
    }
  }

  const ws = XLSX.utils.json_to_sheet(rows);
  setSheetCols(ws, [14, 12, 22, 22, 20, 15, 28, 30, 18, 18, 14, 18, 18, 14, 14, 18, 22, 12, 22, 16]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'السحب والمرتجعات');
  XLSX.writeFile(wb, `fastpickup-pickups-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportWarehouseStockToExcel(
  stockRows: WarehouseStockRow[],
  settings: SystemSettings,
): void {
  const rows = stockRows.map((r) =>
    sanitizeRowCells({
      'رقم البوليصة / التراك': r.trackingNumber,
      'كود العملية': r.missionCode,
      'التصنيف': r.sourceLabel,
      'التاجر / المرسل': r.merchantName,
      'العميل': r.customerName,
      'العنوان': r.address,
      [`المبلغ (${settings.currencyLabel || 'ج.م'})`]: r.codAmount,
      'رقم الرف / الزون': r.warehouseRack || 'عام',
      'الحالة': r.statusLabel,
      'تاريخ ووقت دخول المخزن': formatTimeArabic(r.enteredAt),
      'المندوب المورد': r.courierName || '—',
      'السائق المرافق': r.driverName || '—',
      'رقم اللوحة': r.vehiclePlate || '—',
    }),
  );

  const ws = XLSX.utils.json_to_sheet(rows);
  setSheetCols(ws, [18, 14, 16, 20, 18, 28, 14, 14, 20, 22, 18, 18, 14]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'مخزن الشحنات');
  XLSX.writeFile(wb, `fastpickup-warehouse-stock-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportMonthlyAttendanceToExcel(
  monthKey: string,
  summaryRows: MonthlyAttendanceSummaryRow[],
  detailRows: AttendanceDetailExportRow[],
): void {
  const wb = XLSX.utils.book_new();

  const summarySheetRows = summaryRows.map((s) =>
    sanitizeRowCells({
      'الاسم': s.userName,
      'الصفة': s.roleLabel,
      'رقم المركبة / اللوحة': s.vehiclePlate || '—',
      'أيام الحضور بالشهر': s.daysWorked,
      'عدد مرات الحضور': s.checkIns,
      'عدد مرات الانصراف': s.checkOuts,
      'آخر حركة مسجلة': s.lastPunchAt ? formatTimeArabic(s.lastPunchAt) : '—',
      'آخر موقع GPS': s.lastLocationUrl || '—',
    }),
  );
  const wsSummary = XLSX.utils.json_to_sheet(
    summarySheetRows.length > 0 ? summarySheetRows : [{ 'ملاحظة': 'لا توجد سجلات حضور لهذا الشهر' }],
  );
  setSheetCols(wsSummary, [22, 16, 16, 16, 16, 16, 22, 34]);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'الملخص الشهري');

  const detailSheetRows = detailRows.map((d) =>
    sanitizeRowCells({
      'الاسم': d.userName,
      'الصفة': d.roleLabel,
      'نوع الحركة': d.actionLabel,
      'التاريخ والوقت الدقيق': d.formattedTime,
      'رقم اللوحة': d.vehiclePlate || '—',
      'رابط الموقع GPS': d.locationUrl || '—',
      'ملاحظات': d.notes || '—',
    }),
  );
  const wsDetails = XLSX.utils.json_to_sheet(
    detailSheetRows.length > 0 ? detailSheetRows : [{ 'ملاحظة': 'لا توجد حركات مسجلة' }],
  );
  setSheetCols(wsDetails, [22, 14, 14, 24, 16, 36, 24]);
  XLSX.utils.book_append_sheet(wb, wsDetails, 'السجل التفصيلي');

  XLSX.writeFile(wb, `fastpickup-attendance-${monthKey}.xlsx`);
}
