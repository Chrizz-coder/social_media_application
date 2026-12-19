import { Sidebar, SidebarCompact } from "@/components/layout/Sidebar";
import { MobileNav } from "@/components/layout/MobileNav";
import { RightSidebar } from "@/components/layout/RightSidebar";
import { ApiStatusBanner } from "@/components/common/ApiStatusBanner";
import { PageTransition } from "@/components/ui/PageTransition";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop sidebar (≥1024px) */}
      <div className="hidden lg:block shrink-0">
        <Sidebar />
      </div>

      {/* Tablet icon-only sidebar (768–1023px) */}
      <div className="hidden md:block lg:hidden shrink-0">
        <SidebarCompact />
      </div>

      {/* Center feed column */}
      <main className="flex-1 min-w-0 lg:border-r border-border">
        {/* Mobile top header spacer */}
        <div className="h-14 md:hidden" />

        <div className="mx-auto w-full px-0 sm:px-4 md:px-6 py-0 sm:py-3" style={{ maxWidth: 660 }}>
          <ApiStatusBanner />
          <PageTransition>
            {children}
          </PageTransition>
        </div>

        {/* Mobile bottom nav spacer */}
        <div className="h-16 pb-safe md:hidden" />
      </main>

      {/* Right discovery rail (≥1280px) */}
      <div className="hidden xl:block shrink-0">
        <RightSidebar />
      </div>

      {/* Mobile navigation chrome */}
      <MobileNav />
    </div>
  );
}
