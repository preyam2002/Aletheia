import type { Metadata } from 'next';
import { Providers } from '@/lib/providers';
import { LayoutWrapper } from '@/components/LayoutWrapper';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import './globals.css';

export const metadata: Metadata = {
  title: 'Aletheia - Prediction Market for Truth',
  description: 'Decentralized prediction market for truth verification on Sui',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className="dark">
      <body className="antialiased scanline min-h-screen bg-black text-cyan-400">
        {/* Grid Background */}
        <div className="grid-bg fixed inset-0 opacity-30 pointer-events-none" />

        <ErrorBoundary>
          <Providers>
            <LayoutWrapper>{children}</LayoutWrapper>
          </Providers>
        </ErrorBoundary>
      </body>
    </html>
  );
}
