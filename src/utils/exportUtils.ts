import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { Shipment, PickupTask, AttendanceRecord, ShipmentStatus } from '../types';

export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  pending_pickup: 'بانتظار البيك أب',
  picked_up: 'تم السحب من التاجر',
  in_warehouse: 'في المخزن (الهاب)',
  out_for_delivery: 'خرج للتسليم',
  delivered: 'تم التسليم بنجاح',
  returned: 'مرتجع'
};

export function exportShipmentsToExcel(shipments: Shipment[], filenamePrefix = 'shipments-report') {
  const rows = shipments.map((s, idx) => ({
    '#': idx + 1,
    'رقم التراك': s.trackingNumber,
    'الشركة': s.companyName || 'عام',
    'المرسل': s.senderName,
    'هاتف المرسل': s.senderPhone,
    'اسم المستلم': s.recipientName,
    'هاتف المستلم': s.recipientPhone,
    'العنوان': s.recipientAddress,
    'المنطقة': s.zone,
    'المدينة': s.city,
    'المبلغ المطلوب (COD)': s.codAmount,
    'رسوم الشحن': s.shippingFee,
    'الوزن (كجم)': s.weightKg,
    'عدد القطع': s.piecesCount,
    'وصف المحتوى': s.productDescription,
    'الحالة': SHIPMENT_STATUS_LABELS[s.status] || s.status,
    'المندوب': s.courierName || 'غير مسند',
    'رف المخزن': s.warehouseBin || '-',
    'ملاحظات': s.notes || '',
    'تاريخ الإنشاء': s.createdAt
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'الشحنات');
  XLSX.writeFile(workbook, `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportPickupsToExcel(pickups: PickupTask[], filenamePrefix = 'pickups-report') {
  const rows = pickups.map((p, idx) => ({
    '#': idx + 1,
    'كود البيك أب': p.code,
    'اسم المتجر': p.merchant.storeName,
    'المسؤول': p.merchant.name,
    'الهاتف': p.merchant.phone,
    'المنطقة': p.merchant.zone,
    'العنوان': p.merchant.address,
    'المندوب': p.courier?.name || 'غير مسند',
    'الحالة': p.status,
    'الطرود المتوقعة': p.expectedParcelsCount,
    'الطرود الفعلية': p.actualParcelsCount,
    'رقم الإيصال': p.receiptNumber || '-',
    'وقت الإنشاء': p.createdAt
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'البيك أب');
  XLSX.writeFile(workbook, `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportAttendanceToExcel(records: AttendanceRecord[], filenamePrefix = 'attendance-report') {
  const statusMap: Record<string, string> = {
    present: 'حاضر',
    late: 'متأخر',
    absent: 'غائب',
    leave: 'إجازة'
  };

  const rows = records.map((r, idx) => ({
    '#': idx + 1,
    'الاسم': r.personName,
    'الدور': r.personRole === 'courier' ? 'مندوب' : r.personRole === 'warehouse' ? 'مخزن' : 'إدارة/تشغيل',
    'التاريخ': r.date,
    'وقت الحضور': r.checkInTime || '-',
    'وقت الانصراف': r.checkOutTime || '-',
    'الحالة': statusMap[r.status] || r.status,
    'المنطقة': r.zone || '-',
    'ملاحظات': r.notes || ''
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'الحضور والانصراف');
  XLSX.writeFile(workbook, `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export interface ImportedShipmentRow {
  trackingNumber?: string;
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
  notes?: string;
}

export async function parseShipmentsSpreadsheet(file: File): Promise<ImportedShipmentRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];

  const worksheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: '' });

  return rawRows
    .map((row) => {
      const getVal = (keys: string[]): string => {
        for (const k of Object.keys(row)) {
          const cleanKey = k.trim().toLowerCase();
          if (keys.some((target) => cleanKey.includes(target.toLowerCase()))) {
            return String(row[k] ?? '').trim();
          }
        }
        return '';
      };

      const trackingNumber = getVal(['تراك', 'tracking', 'awb', 'بوليصة', 'كود']);
      const recipientName = getVal(['المستلم', 'العميل', 'recipient', 'customer', 'name']) || 'عميل مستلم';
      const recipientPhone = getVal(['هاتف', 'تليفون', 'موبايل', 'phone', 'mobile']) || '01000000000';
      const recipientAddress = getVal(['عنوان', 'address']);
      const zone = getVal(['منطقة', 'zone', 'area']) || 'مدينة نصر ومصر الجديدة';
      const city = getVal(['مدينة', 'محافظة', 'city']) || 'القاهرة';
      const codAmount = parseFloat(getVal(['مبلغ', 'تحصيل', 'cod', 'amount', 'price']) || '0') || 0;
      const shippingFee = parseFloat(getVal(['رسوم', 'شحن', 'fee', 'shipping']) || '60') || 60;
      const weightKg = parseFloat(getVal(['وزن', 'weight']) || '1') || 1;
      const piecesCount = parseInt(getVal(['قطع', 'عدد', 'pieces', 'qty']) || '1', 10) || 1;
      const productDescription = getVal(['وصف', 'محتوى', 'منتج', 'description', 'product']) || 'شحنة تجارية';
      const notes = getVal(['ملاحظات', 'notes']);

      return {
        trackingNumber: trackingNumber || undefined,
        recipientName,
        recipientPhone,
        recipientAddress,
        zone,
        city,
        codAmount,
        shippingFee,
        weightKg,
        piecesCount,
        productDescription,
        notes
      };
    })
    .filter((r) => Boolean(r.recipientAddress || r.recipientName !== 'عميل مستلم'));
}

export async function exportElementToPDF(
  element: HTMLElement,
  filename: string,
  orientation: 'portrait' | 'landscape' = 'portrait',
  format: 'a4' | [number, number] = 'a4'
) {
  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff'
  });

  const imgData = canvas.toDataURL('image/png');
  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const imgWidth = pageWidth;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;

  let heightLeft = imgHeight;
  let position = 0;

  pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
  heightLeft -= pageHeight;

  while (heightLeft > 0) {
    position = heightLeft - imgHeight;
    pdf.addPage();
    pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;
  }

  pdf.save(`${filename}.pdf`);
}

export async function exportTableToPDF(
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][],
  filename: string
) {
  const container = document.createElement('div');
  container.setAttribute('dir', 'rtl');
  container.style.position = 'fixed';
  container.style.left = '-10000px';
  container.style.top = '0';
  container.style.width = '1120px';
  container.style.padding = '28px';
  container.style.background = '#ffffff';
  container.style.color = '#0f172a';
  container.style.fontFamily = "'Cairo', Arial, sans-serif";

  const escapeHtml = (val: string | number) =>
    String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  container.innerHTML = `
    <div style="border-bottom: 3px solid #0f172a; padding-bottom: 14px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: center;">
      <div>
        <h1 style="margin: 0; font-size: 22px; font-weight: 800; color: #0f172a;">${escapeHtml(title)}</h1>
        <p style="margin: 4px 0 0 0; font-size: 13px; color: #475569;">${escapeHtml(subtitle)}</p>
      </div>
      <div style="text-align: left; font-size: 12px; color: #334155;">
        <div><strong>FastPickup Express</strong></div>
        <div>التاريخ: ${escapeHtml(new Date().toLocaleDateString('ar-EG'))}</div>
      </div>
    </div>
    <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
      <thead>
        <tr style="background: #0f172a; color: #ffffff;">
          ${headers.map((h) => `<th style="padding: 9px 8px; text-align: right; border: 1px solid #cbd5e1;">${escapeHtml(h)}</th>`).join('')}
        </tr>
      </thead>
      <tbody>
        ${rows
          .map(
            (r, idx) => `
          <tr style="background: ${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
            ${r.map((cell) => `<td style="padding: 8px; border: 1px solid #cbd5e1; color: #0f172a;">${escapeHtml(cell)}</td>`).join('')}
          </tr>`
          )
          .join('')}
      </tbody>
    </table>
  `;

  document.body.appendChild(container);
  try {
    await exportElementToPDF(container, `${filename}-${new Date().toISOString().slice(0, 10)}`, 'landscape', 'a4');
  } finally {
    document.body.removeChild(container);
  }
}
