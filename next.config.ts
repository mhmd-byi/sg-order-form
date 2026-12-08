import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [new URL("https://*.public.blob.vercel-storage.com/**")],
  },
  experimental: {
    // Keep pages visited in the last 60s on the phone, so going back to one is
    // instant with no network. Actions call router.refresh(), which clears it.
    staleTimes: {
      dynamic: 60,
    },
    // On patchy mobile data, page loads wait and retry when the signal returns
    // instead of failing. Also powers the offline banner (useOffline).
    useOffline: true,
  },
};

export default nextConfig;
