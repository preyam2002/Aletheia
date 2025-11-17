'use client';

import { Sidebar } from '@/components/Sidebar';
import { BottomNav } from '@/components/BottomNav';
import { Header } from '@/components/Header';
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
    </>
  );
}



