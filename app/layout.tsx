import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Transportation Brain (prototype, simulated data)",
  description: "Clickable prototype. All data is simulated.",
  robots: { index: false, follow: false, nocache: true },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
