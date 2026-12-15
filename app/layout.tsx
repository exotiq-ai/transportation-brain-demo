import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#ffffff",
};

export const metadata: Metadata = {
  title: "TruckingOS · Transportation Brain | Simulated prototype",
  manifest: "/manifest.webmanifest",
  icons: {
    apple: { url: "/icons/180.png", sizes: "180x180", type: "image/png" },
    icon: { url: "/icons/192.png", sizes: "192x192", type: "image/png" },
  },
  description: "Clickable prototype. All data is simulated.",
  appleWebApp: { capable: true, title: "TruckingOS", statusBarStyle: "default" },
  robots: { index: false, follow: false, nocache: true },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
