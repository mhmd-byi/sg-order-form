import type { Metadata, Viewport } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import { Providers } from "./providers";
import { OfflineBanner } from "./_components/offline-banner";

export const metadata: Metadata = {
  title: "SG — Order Tracking",
  description: "Staff order tracking system",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <OfflineBanner />
        <Providers>{children}</Providers>
        <SpeedInsights />
      </body>
    </html>
  );
}
