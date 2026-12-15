import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = {
  title: "TruckingOS · Transportation Brain | Simulated prototype",
  icons: { icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 34 34'%3E%3Cpath fill='%23215bea' d='M1 7a3 3 0 0 1 3-3h27l-4 7H9L5 18H1zM10.7 13.5h15L21.9 20h-7.4l-5.6 10H1.3zM16.5 22.5h4L16.2 30h-4z'/%3E%3C/svg%3E" },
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
