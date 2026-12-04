import React, { useState } from 'react';
import { usePickup } from '../../context/PickupContext';
import { AppUser, AppUserRole } from '../../types';
import { Shield, Plus, KeyRound, Phone, Edit3, Trash2, CheckCircle2, XCircle, X } from 'lucide-react';

const ROLE_LABELS: Record<AppUserRole, string> = {
  admin: 'مدير نظام / مالك',
  dispatcher: 'مسؤول تشغيل وتوزيع',
  warehouse: 'أمين مخزن (هاب)',
  accountant: 'محاسب مالي'
};

export const UsersTab: React.FC = () => {
  const { appUsers, addAppUser, updateAppUser, deleteAppUser } = usePickup();

  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<AppUserRole>('dispatcher');
  const [zone, setZone] = useState('المركز الرئيسي');
  const [isActive, setIsActive] = useState(true);

  const openCreate = () => {
    setEditingUser(null);
    setFullName('');
    setUsername('');
    setPassword('123');
    setPhone('');
    setRole('dispatcher');
    setZone('المركز الرئيسي');
    setIsActive(true);
    setShowModal(true);
  };

  const openEdit = (u: AppUser) => {
    setEditingUser(u);
    setFullName(u.fullName);
    setUsername(u.username);
    setPassword(u.password);
    setPhone(u.phone);
    setRole(u.role);
    setZone(u.zone || '');
    setIsActive(u.isActive);
    setShowModal(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingUser) {
      updateAppUser(editingUser.id, {
        fullName,
        username,
        password,
        phone,
        role,
        zone,
        isActive
      });
    } else {
      addAppUser({
        fullName,
        username,
        password,
        phone,
        role,
        zone,
        isActive
      });
    }
    setShowModal(false);
    setEditingUser(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-cyan-400" />
            <span>إدارة المستخدمين وصلاحيات التشغيل ({appUsers.length})</span>
          </h3>
          <p className="text-[11px] text-slate-400">
            إضافة وتعديل حسابات الإدارة، مسؤولي التشغيل، أمناء المخزن، والمحاسبين مع حفظ الجلسة بشكل دائم
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold shadow-lg shadow-cyan-700/30 transition"
        >
          <Plus className="w-4 h-4" />
          <span>+ إضافة مستخدم</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {appUsers.map((u) => (
          <div
            key={u.id}
            className="bg-slate-900 rounded-2xl p-4 border border-slate-800 hover:border-cyan-500/40 transition space-y-3 shadow-md flex flex-col justify-between"
          >
            <div className="space-y-2.5">
              <div className="flex items-start justify-between">
                <div>
                  <span className="px-2.5 py-0.5 rounded-lg bg-cyan-950/70 text-cyan-300 border border-cyan-800/60 text-[10px] font-bold">
                    {ROLE_LABELS[u.role] || u.role}
                  </span>
                  <h4 className="font-bold text-sm text-white mt-2">{u.fullName}</h4>
                  <p className="text-[11px] text-slate-400">{u.zone || 'المركز الرئيسي'}</p>
                </div>

                {u.isActive ? (
                  <span className="text-[10px] text-emerald-400 flex items-center gap-0.5 font-bold">
                    <CheckCircle2 className="w-3 h-3" />
                    نشط
                  </span>
                ) : (
                  <span className="text-[10px] text-rose-400 flex items-center gap-0.5 font-bold">
                    <XCircle className="w-3 h-3" />
                    معطل
                  </span>
                )}
              </div>

              <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800 text-[11px] font-mono flex items-center justify-between">
                <span className="flex items-center gap-1 text-cyan-400">
                  <KeyRound className="w-3 h-3" />
                  <span>يوزر: {u.username}</span>
                </span>
                <span className="text-amber-400">PIN: {u.password}</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
              <span className="flex items-center gap-1 text-slate-300 font-mono">
                <Phone className="w-3 h-3 text-emerald-400" />
                <span>{u.phone || '-'}</span>
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEdit(u)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 transition"
                  title="تعديل"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`هل أنت متأكد من حذف المستخدم "${u.fullName}"؟`)) {
                      deleteAppUser(u.id);
                    }
                  }}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-400 hover:text-rose-400 border border-slate-700 transition"
                  title="حذف"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden text-slate-100">
            <div className="px-5 py-4 border-b border-slate-800 bg-slate-950 flex items-center justify-between">
              <h3 className="font-bold text-sm text-white">
                {editingUser ? 'تعديل بيانات المستخدم' : 'إضافة مستخدم جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 mb-1">الاسم الكامل *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-cyan-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">اسم المستخدم *</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">كلمة المرور *</label>
                  <input
                    type="text"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">الصلاحية</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as AppUserRole)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-cyan-500"
                  >
                    <option value="admin">مدير نظام / مالك</option>
                    <option value="dispatcher">مسؤول تشغيل وتوزيع</option>
                    <option value="warehouse">أمين مخزن (هاب)</option>
                    <option value="accountant">محاسب مالي</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">الهاتف</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">الفرع / المنطقة</label>
                <input
                  type="text"
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-cyan-500"
                />
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 text-emerald-500"
                />
                <span className="text-slate-300 font-medium">حساب مفعل</span>
              </label>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold"
                >
                  {editingUser ? 'حفظ التعديلات' : 'إضافة المستخدم'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
