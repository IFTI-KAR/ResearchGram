import type { ReactNode } from 'react';
import { BottomTabs, OfflineBanner, Sidebar, TopBar } from './Layout';

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[80] focus:rounded focus:bg-bg focus:px-3 focus:py-2 focus:shadow"
      >
        Skip to content
      </a>
      <OfflineBanner />
      <Sidebar />
      <TopBar />
      <main
        id="main"
        className="pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:ml-[72px] md:pb-10 xl:ml-[244px]"
      >
        {children}
      </main>
      <BottomTabs />
    </div>
  );
}
