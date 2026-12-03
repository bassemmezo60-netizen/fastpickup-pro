import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { formatCurrencyEGP, formatTimeArabic } from './api.ts';
import type { DeliveryShipment, Mission, SystemSettings } from '../types.ts';

/**
 * PDF Export Utility for FastPickup
 */
export function exportMissionsToPdf(
  missions: Mission[],
  settings: SystemSettings,
  statusLabels: Record<string, string>,
  title = 'تقرير السحب والمرتجعات الشامل',
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  
  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(settings.companyName || 'FastPickup Logistics', 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(title, 14, 22);
  doc.text(`تاريخ التقرير: ${new Date().toLocaleDateString('ar-EG')}`, 230, 22);

  const tableData = missions.map((m, idx) => [
    idx + 1,
    m.missionCode,
    m.missionType === 'return' ? 'مرتجع' : m.missionType === 'pull' ? 'سحب شحنة' : 'بيك أب',
    m.merchantName,
    m.address,
    m.courierName || 'غير مسند',
    m.driverName ? `${m.driverName} (${m.vehiclePlate || '—'})` : '—',
    m.shipments.length,
    formatCurrencyEGP(m.totalCod, settings.currencyLabel),
    statusLabels[m.status] || m.status,
    m.warehouseRack || '—',
  ]);

  autoTable(doc, {
    startY: 28,
    head: [[
      '#',
      'كود المهمة',
      'النوع',
      'التاجر',
      'العنوان',
      'المندوب',
      'السائق المرافق',
      'الطرود',
      'إجمالي التحصيل',
      'الحالة',
      'رف المخزن',
    ]],
    body: tableData,
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 3, halign: 'right' },
    headStyles: { fillColor: [217, 119, 6], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [245, 245, 244] },
  });

  doc.save(`fastpickup-missions-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportDeliveriesToPdf(
  deliveries: DeliveryShipment[],
  settings: SystemSettings,
  title = 'تقرير شحنات التسليم للعملاء',
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(settings.companyName || 'FastPickup Logistics', 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(title, 14, 22);
  doc.text(`تاريخ التقرير: ${new Date().toLocaleDateString('ar-EG')}`, 230, 22);

  const tableData = deliveries.map((d, idx) => [
    idx + 1,
    d.trackingNumber,
    d.customerName,
    d.customerPhone || '—',
    d.address,
    formatCurrencyEGP(d.codAmount, settings.currencyLabel),
    d.courierName || 'غير مسند',
    d.status,
  ]);

  autoTable(doc, {
    startY: 28,
    head: [['#', 'رقم البوليصة', 'اسم العميل', 'الهاتف', 'العنوان', 'المبلغ COD', 'المندوب', 'الحالة']],
    body: tableData,
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 3, halign: 'right' },
    headStyles: { fillColor: [217, 119, 6], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [245, 245, 244] },
  });

  doc.save(`fastpickup-deliveries-${new Date().toISOString().slice(0, 10)}.pdf`);
}
