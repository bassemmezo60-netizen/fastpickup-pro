import React, { useState } from 'react';
import { usePickup } from '../../context/PickupContext';
import { Company } from '../../types';
import { Building2, Plus, KeyRound, Phone, Edit3, Trash2, CheckCircle2, XCircle, X, Tag } from 'lucide-react';

export const CompaniesTab: React.FC = () => {
  const { companies, shipments, addCompany, updateCompany, deleteCompany } = usePickup();

  const [showModal, setShowModal] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [trackingPrefix, setTrackingPrefix] = useState('SHP-');
  const [nextSequence, setNextSequence] = useState('10001');
  const [isActive, setIsActive] = useState(true);

  const openCreate = () => {
    setEditingCompany(null);
    setName('');
    setUsername('');
    setPassword('123');
    setPhone('');
    setTrackingPrefix('SHP-');
    setNextSequence('10001');
    setIsActive(true);
    setShowModal(true);
  };

  const openEdit = (company: Company) => {
    setEditingCompany(company);
    setName(company.name);
    setUsername(company.username);
    setPassword(company.password);
    setPhone(company.phone);
    setTrackingPrefix(company.trackingPrefix);
    setNextSequence(String(company.nextSequence));
    setIsActive(company.isActive);
    setShowModal(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingCompany) {
      updateCompany(editingCompany.id, {
        name,
        username,
        password,
        phone,
        trackingPrefix,
        nextSequence: Number(nextSequence) || editingCompany.nextSequence,
        isActive
      });
    } else {
      addCompany({
        name,
        username,
        password,
        phone,
        trackingPrefix,
        nextSequence: Number(nextSequence) || 10001,
        isActive
      });
    }
    setShowModal(false);
    setEditingCompany(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm text-white flex items-center gap-2">
            <Building2 className="w-4 h-4 text-amber-400" />
            <span>إدارة الشركات وحسابات الدخول وبادئة التراك ({companies.length})</span>
          </h3>
          <p className="text-[11px] text-slate-400">
            كل شركة ترى شحناتها فقط عند تسجيل الدخول، ويبدأ كود التراك تلقائياً بالبادئة المخصصة لها (مثل SHP- أو AMZ-)
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white text-xs font-bold shadow-lg shadow-amber-700/30 transition"
        >
          <Plus className="w-4 h-4" />
          <span>+ إضافة شركة وبادئة تراك</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {companies.map((comp) => {
          const compShipmentsCount = shipments.filter((s) => s.companyId === comp.id).length;
          return (
            <div
              key={comp.id}
              className="bg-slate-900 rounded-2xl p-4 border border-slate-800 hover:border-amber-500/40 transition space-y-3 shadow-md flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-black text-amber-300 bg-amber-950/60 px-2.5 py-0.5 rounded-lg border border-amber-700/50">
                        {comp.trackingPrefix}
                      </span>
                      {comp.isActive ? (
                        <span className="text-[10px] text-emerald-400 flex items-center gap-0.5 font-bold">
                          <CheckCircle2 className="w-3 h-3" />
                          مفعل
                        </span>
                      ) : (
                        <span className="text-[10px] text-rose-400 flex items-center gap-0.5 font-bold">
                          <XCircle className="w-3 h-3" />
                          متوقف
                        </span>
                      )}
                    </div>
                    <h4 className="font-bold text-sm text-white mt-2">{comp.name}</h4>
                  </div>

                  <span className="text-[11px] font-mono bg-slate-950 text-cyan-300 px-2.5 py-1 rounded-xl border border-slate-800">
                    {compShipmentsCount} شحنة
                  </span>
                </div>

                {/* Credentials & Next Code */}
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-1.5 text-[11px] font-mono">
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="flex items-center gap-1 text-cyan-400">
                      <KeyRound className="w-3 h-3" />
                      <span>يوزر: {comp.username}</span>
                    </span>
                    <span className="text-amber-400">باسورد: {comp.password}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-400 pt-1 border-t border-slate-900">
                    <span className="flex items-center gap-1">
                      <Tag className="w-3 h-3 text-emerald-400" />
                      <span>التراك القادم:</span>
                    </span>
                    <span className="text-emerald-400 font-bold">
                      {comp.trackingPrefix}
                      {comp.nextSequence}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
                <a
                  href={`tel:${comp.phone}`}
                  className="flex items-center gap-1 text-slate-300 hover:text-white font-mono"
                >
                  <Phone className="w-3 h-3 text-emerald-400" />
                  <span>{comp.phone || 'غير مسجل'}</span>
                </a>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(comp)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 transition"
                    title="تعديل بيانات الشركة"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(`هل أنت متأكد من حذف شركة "${comp.name}"؟`)) {
                        deleteCompany(comp.id);
                      }
                    }}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-400 hover:text-rose-400 border border-slate-700 transition"
                    title="حذف الشركة"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Company Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden text-slate-100">
            <div className="px-5 py-4 border-b border-slate-800 bg-slate-950 flex items-center justify-between">
              <h3 className="font-bold text-sm text-white">
                {editingCompany ? 'تعديل حساب الشركة' : 'إنشاء حساب شركة جديدة'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 mb-1">اسم الشركة *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: شركة أمازون إكسبرس"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">اسم المستخدم للدخول *</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="amazon"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">كلمة المرور *</label>
                  <input
                    type="text"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="123"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">بادئة كود التراك *</label>
                  <input
                    type="text"
                    required
                    value={trackingPrefix}
                    onChange={(e) => setTrackingPrefix(e.target.value.toUpperCase())}
                    placeholder="AMZ- أو SHP-"
                    className="w-full bg-slate-950 border border-amber-500/60 rounded-xl px-3 py-2 text-amber-300 font-mono font-bold outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">بداية التسلسل الرقمي</label>
                  <input
                    type="number"
                    required
                    value={nextSequence}
                    onChange={(e) => setNextSequence(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">رقم الهاتف *</label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01xxxxxxxxx"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono outline-none focus:border-amber-500"
                />
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 text-emerald-500"
                />
                <span className="text-slate-300 font-medium">تفعيل حساب الشركة والسماح بالدخول</span>
              </label>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold shadow-lg"
                >
                  {editingCompany ? 'حفظ التعديلات' : 'إنشاء الشركة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
