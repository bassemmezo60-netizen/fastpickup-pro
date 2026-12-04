import React, { useMemo, useState } from 'react';
import { usePickup } from '../../context/PickupContext';
import { AttendanceRecord, AttendanceStatus } from '../../types';
import { COVERAGE_ZONES } from '../../data/mockData';
import { exportAttendanceToExcel, exportTableToPDF } from '../../utils/exportUtils';
import {
  UserCheck,
  Clock,
  LogIn,
  LogOut,
  Plus,
  Trash2,
  FileSpreadsheet,
  FileDown,
  X
} from 'lucide-react';

export const AttendanceTab: React.FC = () => {
  const {
    attendanceRecords,
    couriers,
    appUsers,
    checkInPerson,
    checkOutPerson,
    addAttendanceRecord,
    updateAttendanceRecord,
    deleteAttendanceRecord
  } = usePickup();

  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [showAddModal, setShowAddModal] = useState(false);

  // Manual Entry Modal
  const [personName, setPersonName] = useState('');
  const [personRole, setPersonRole] = useState<AttendanceRecord['personRole']>('courier');
  const [status, setStatus] = useState<AttendanceStatus>('present');
  const [checkInTime, setCheckInTime] = useState('09:00 ص');
  const [checkOutTime, setCheckOutTime] = useState('');
  const [zone, setZone] = useState(COVERAGE_ZONES[0]);
  const [notes, setNotes] = useState('');

  const filteredRecords = useMemo(
    () => attendanceRecords.filter((r) => !selectedDate || r.date === selectedDate),
    [attendanceRecords, selectedDate]
  );

  const presentCount = filteredRecords.filter((r) => r.status === 'present').length;
  const lateCount = filteredRecords.filter((r) => r.status === 'late').length;
  const absentOrLeaveCount = filteredRecords.filter((r) => r.status === 'absent' || r.status === 'leave').length;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    addAttendanceRecord({
      personId: 'manual-' + Date.now(),
      personName,
      personRole,
      date: selectedDate || new Date().toISOString().slice(0, 10),
      checkInTime: checkInTime || undefined,
      checkOutTime: checkOutTime || undefined,
      status,
      zone,
      notes
    });
    setPersonName('');
    setNotes('');
    setShowAddModal(false);
  };

  const handleExportPdf = async () => {
    const statusMap: Record<string, string> = {
      present: 'حاضر',
      late: 'متأخر',
      absent: 'غائب',
      leave: 'إجازة'
    };
    await exportTableToPDF(
      'كشف الحضور والانصراف اليومي',
      `التاريخ: ${selectedDate || 'الكل'} | إجمالي السجلات: ${filteredRecords.length}`,
      ['#', 'الاسم', 'الدور', 'التاريخ', 'الحضور', 'الانصراف', 'الحالة', 'المنطقة'],
      filteredRecords.map((r, idx) => [
        idx + 1,
        r.personName,
        r.personRole === 'courier' ? 'مندوب' : r.personRole === 'warehouse' ? 'مخزن' : 'إدارة',
        r.date,
        r.checkInTime || '-',
        r.checkOutTime || '-',
        statusMap[r.status] || r.status,
        r.zone || '-'
      ]),
      'attendance-report'
    );
  };

  return (
    <div className="space-y-4">
      {/* Quick Check-in Bar for Couriers & Staff */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-white flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-400" />
              <span>سجل الحضور والانصراف للمناديب والموظفين</span>
            </h3>
            <p className="text-[11px] text-slate-400">
              تسجيل حضور وانصراف فوري بضغطة واحدة وحفظه مباشرة في قاعدة البيانات
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white font-mono outline-none"
            />

            <button
              type="button"
              onClick={() => exportAttendanceToExcel(filteredRecords)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 text-xs font-bold transition"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Excel</span>
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-rose-300 border border-slate-700 text-xs font-bold transition"
            >
              <FileDown className="w-4 h-4" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow transition"
            >
              <Plus className="w-4 h-4" />
              <span>تسجيل يدوي</span>
            </button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-3 gap-3 text-center text-xs">
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
            <span className="text-slate-400 block">حضور منتظم</span>
            <span className="font-mono font-black text-lg text-emerald-400">{presentCount}</span>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
            <span className="text-slate-400 block">تأخير</span>
            <span className="font-mono font-black text-lg text-amber-400">{lateCount}</span>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
            <span className="text-slate-400 block">غياب / إجازة</span>
            <span className="font-mono font-black text-lg text-rose-400">{absentOrLeaveCount}</span>
          </div>
        </div>

        {/* Quick Team Punch Strip */}
        <div className="pt-2 border-t border-slate-800">
          <div className="text-[11px] text-slate-400 mb-2">تحضير سريع للفريق اليوم:</div>
          <div className="flex flex-wrap gap-2">
            {couriers.map((c) => {
              const todayRec = attendanceRecords.find((r) => r.personId === c.id && r.date === selectedDate);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    todayRec && !todayRec.checkOutTime
                      ? checkOutPerson(todayRec.id)
                      : checkInPerson(c.id, c.name, 'courier', c.zone)
                  }
                  className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition ${
                    todayRec?.checkOutTime
                      ? 'bg-slate-950 border-slate-800 text-slate-400'
                      : todayRec?.checkInTime
                      ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-white'
                  }`}
                >
                  {todayRec?.checkInTime && !todayRec.checkOutTime ? (
                    <LogOut className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <LogIn className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  <span>{c.name}</span>
                  {todayRec?.checkInTime && !todayRec.checkOutTime && (
                    <span className="text-[10px] text-amber-300">(انصراف)</span>
                  )}
                </button>
              );
            })}
            {appUsers.map((u) => {
              const todayRec = attendanceRecords.find((r) => r.personId === u.id && r.date === selectedDate);
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() =>
                    todayRec && !todayRec.checkOutTime
                      ? checkOutPerson(todayRec.id)
                      : checkInPerson(
                          u.id,
                          u.fullName,
                          u.role === 'warehouse' ? 'warehouse' : u.role === 'admin' ? 'admin' : 'dispatcher',
                          u.zone
                        )
                  }
                  className="px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-800 text-[11px] font-bold text-cyan-300 flex items-center gap-1.5 transition"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{u.fullName}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Attendance Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-950 text-slate-400 font-bold border-b border-slate-800">
              <tr>
                <th className="p-3">الاسم</th>
                <th className="p-3">الدور</th>
                <th className="p-3">التاريخ</th>
                <th className="p-3">وقت الحضور</th>
                <th className="p-3">وقت الانصراف</th>
                <th className="p-3">الحالة</th>
                <th className="p-3">المنطقة / الملاحظات</th>
                <th className="p-3 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-500">
                    لا توجد سجلات حضور لهذا التاريخ
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-800/40 transition">
                    <td className="p-3 font-bold text-white">{rec.personName}</td>
                    <td className="p-3 text-slate-300">
                      {rec.personRole === 'courier'
                        ? 'مندوب'
                        : rec.personRole === 'warehouse'
                        ? 'أمين مخزن'
                        : rec.personRole === 'admin'
                        ? 'إدارة'
                        : 'تشغيل'}
                    </td>
                    <td className="p-3 font-mono text-slate-400">{rec.date}</td>
                    <td className="p-3 font-mono text-emerald-400 font-bold">{rec.checkInTime || '-'}</td>
                    <td className="p-3 font-mono text-amber-300 font-bold">{rec.checkOutTime || '-'}</td>
                    <td className="p-3">
                      <select
                        value={rec.status}
                        onChange={(e) =>
                          updateAttendanceRecord(rec.id, { status: e.target.value as AttendanceStatus })
                        }
                        className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white outline-none"
                      >
                        <option value="present">حاضر</option>
                        <option value="late">متأخر</option>
                        <option value="absent">غائب</option>
                        <option value="leave">إجازة</option>
                      </select>
                    </td>
                    <td className="p-3 text-[11px] text-slate-400">
                      <span>{rec.zone || '-'}</span>
                      {rec.notes && <span className="block text-slate-500">{rec.notes}</span>}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-1.5">
                        {!rec.checkOutTime && rec.checkInTime && (
                          <button
                            type="button"
                            onClick={() => checkOutPerson(rec.id)}
                            className="px-2 py-1 rounded-lg bg-amber-950/70 hover:bg-amber-900 text-amber-300 border border-amber-700/50 text-[11px] font-bold"
                          >
                            انصراف
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteAttendanceRecord(rec.id)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-400 hover:text-rose-400 border border-slate-700"
                          title="حذف السجل"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Attendance Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden text-slate-100">
            <div className="px-5 py-4 border-b border-slate-800 bg-slate-950 flex items-center justify-between">
              <h3 className="font-bold text-sm text-white">تسجيل حضور / إجازة يدوي</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleManualSubmit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 mb-1">الاسم *</label>
                <input
                  type="text"
                  required
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">الدور</label>
                  <select
                    value={personRole}
                    onChange={(e) => setPersonRole(e.target.value as AttendanceRecord['personRole'])}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none"
                  >
                    <option value="courier">مندوب</option>
                    <option value="warehouse">أمين مخزن</option>
                    <option value="dispatcher">مسؤول تشغيل</option>
                    <option value="admin">إدارة</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">الحالة</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as AttendanceStatus)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none"
                  >
                    <option value="present">حاضر</option>
                    <option value="late">متأخر</option>
                    <option value="absent">غائب</option>
                    <option value="leave">إجازة</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">وقت الحضور</label>
                  <input
                    type="text"
                    value={checkInTime}
                    onChange={(e) => setCheckInTime(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">وقت الانصراف</label>
                  <input
                    type="text"
                    value={checkOutTime}
                    onChange={(e) => setCheckOutTime(e.target.value)}
                    placeholder="05:00 م"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">المنطقة</label>
                <select
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none"
                >
                  {COVERAGE_ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">ملاحظات</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                >
                  حفظ السجل
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
