"use client";

import dynamic from "next/dynamic";

// Tabs use Radix's useId() which can produce different IDs on server vs
// client when anything (e.g. a browser extension, theme provider, or any
// other tree shift) re-positions the component, causing a hydration
// mismatch on aria-controls/id. Loading the tabbed shell as a client-only
// chunk sidesteps the SSR/CSR id drift entirely.
const AppShell = dynamic(
  () => import("@/components/app-shell").then((m) => m.AppShell),
  { ssr: false }
);

export default function Home() {
  return (
    <main className="min-h-screen">
      <div className="mx-auto max-w-[1600px] px-4 pt-4 pb-12 sm:px-6 lg:px-8">
        <AppShell />
      </div>
    </main>
  );
}
