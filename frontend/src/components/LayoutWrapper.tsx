'use client';

import { Sidebar } from '@/components/Sidebar';
import { Header } from '@/components/Header';
import { BottomNav } from '@/components/BottomNav';
import { MainContent } from '@/components/MainContent';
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
      <MainContent>{children}</MainContent>
      {showSidebar && <BottomNav />}
      {showSidebar && <ConnectionStatus />}
      {showSidebar && <AdminModeToggle />}
    </>
  );
}



