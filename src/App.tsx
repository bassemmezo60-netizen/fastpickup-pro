import React from 'react';
import { PickupProvider, usePickup } from './context/PickupContext';
import { Navbar } from './components/Navbar';
import { InstallTopBanner } from './components/InstallTopBanner';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { CourierApp } from './components/courier/CourierApp';
import { LoginModal } from './components/auth/LoginModal';
import { CompanyPortal } from './components/company/CompanyPortal';

const MainLayout: React.FC = () => {
  const { activeRole, currentSession } = usePickup();

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-cyan-500 selection:text-white">
      <Navbar />
      <InstallTopBanner />

      <main className="flex-1 pb-10">
        {!currentSession.isLoggedIn ? (
          <div className="min-h-[70vh] flex items-center justify-center p-4">
            <LoginModal isOpen={true} canClose={false} />
          </div>
        ) : currentSession.role === 'company' ? (
          <CompanyPortal />
        ) : activeRole === 'admin' ? (
          <AdminDashboard />
        ) : (
          <CourierApp />
        )}
      </main>

      <footer className="border-t border-slate-800/80 bg-slate-950 py-4 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>© 2026 فاست بيك أب (FastPickup Express) - نظام إدارة وسحب الشحنات ومتابعة المناديب والتجار</p>
          <div className="flex items-center gap-4 text-[11px] text-slate-400">
            <span>🟢 النظام متصل ومحدث لحظياً</span>
            <span>•</span>
            <span>القاهرة الكبرى وجميع المحافظات</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default function App() {
  return (
    <PickupProvider>
      <MainLayout />
    </PickupProvider>
  );
}
