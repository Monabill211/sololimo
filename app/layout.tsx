import type { Metadata, Viewport } from "next";
import { Cairo } from "next/font/google";
import "./globals.css";

const cairo = Cairo({ subsets: ["arabic", "latin"], weight: ["400", "600", "700"] });
export const metadata: Metadata = {
  title: "سولو ليمو | نظام الإدارة",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent" },
  icons: { icon: "/logo.png", apple: "/logo.png" },
};
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#c9a227",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ar" dir="rtl" className={cairo.className}><body>{children}</body></html>;
}
