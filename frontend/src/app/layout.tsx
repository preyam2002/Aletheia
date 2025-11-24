import type { Metadata } from "next";
import { Providers } from "@/lib/providers";
import { LayoutWrapper } from "@/components/LayoutWrapper";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Aletheia - Prediction Market for Truth",
  description: "Decentralized prediction market for truth verification on Sui",
  icons: {
    icon: [
      { url: "/favicon-v2.png", sizes: "512x512", type: "image/png" },
      { url: "/favicon-v2.png", sizes: "384x384", type: "image/png" },
      { url: "/favicon-v2.png", sizes: "256x256", type: "image/png" },
      { url: "/favicon-v2.png", sizes: "192x192", type: "image/png" },
      { url: "/favicon-v2.png", sizes: "128x128", type: "image/png" },
      { url: "/favicon-v2.png", sizes: "96x96", type: "image/png" },
      { url: "/favicon-v2.png", sizes: "64x64", type: "image/png" },
    ],
    apple: [
      { url: "/favicon-v2.png", sizes: "512x512", type: "image/png" },
      { url: "/favicon-v2.png", sizes: "384x384", type: "image/png" },
      { url: "/favicon-v2.png", sizes: "256x256", type: "image/png" },
      { url: "/favicon-v2.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="icon"
          type="image/png"
          sizes="512x512"
          href="/favicon-v2.png"
        />
        <link
          rel="icon"
          type="image/png"
          sizes="384x384"
          href="/favicon-v2.png"
        />
        <link
          rel="icon"
          type="image/png"
          sizes="256x256"
          href="/favicon-v2.png"
        />
        <link
          rel="icon"
          type="image/png"
          sizes="192x192"
          href="/favicon-v2.png"
        />
        <link
          rel="icon"
          type="image/png"
          sizes="128x128"
          href="/favicon-v2.png"
        />
      </head>
      <body className="antialiased">
        <ErrorBoundary>
          <Providers>
            <LayoutWrapper>{children}</LayoutWrapper>
          </Providers>
        </ErrorBoundary>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
