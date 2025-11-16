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
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased">
        <ErrorBoundary>
          <Providers>
            <LayoutWrapper>{children}</LayoutWrapper>
          </Providers>
        </ErrorBoundary>
      </body>
    </html>
  );
}
