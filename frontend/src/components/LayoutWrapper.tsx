'use client';

import { Sidebar } from '@/components/Sidebar';
import { BottomNav } from '@/components/BottomNav';
import { Header } from '@/components/Header';
import { ConnectionStatus } from '@/components/ConnectionStatus';
import { AdminModeToggle } from '@/components/AdminModeToggle';
import { usePathname } from 'next/navigation';

export function LayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const showSidebar = pathname !== '/landing';

  return (
    <>
      {showSidebar && <Sidebar />}
      <Header />
      {children}
      {showSidebar && <BottomNav />}
      {showSidebar && <ConnectionStatus />}
      {showSidebar && <AdminModeToggle />}
    </>
  );
}



