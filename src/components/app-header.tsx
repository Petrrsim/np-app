"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartSpline, History, ScanSearch, Settings, Trophy, UsersRound, type LucideIcon } from "lucide-react";
import { AnniversaryAlerts } from "@/components/anniversary-alerts";
import { NpLogo } from "@/components/np-logo";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

// Compact phone navigation uses icons; full labels appear on desktop.
const links: { href: string; label: string; short?: string; Icon?: LucideIcon }[] = [
  { href: "/", label: "New Entry", short: "New" },
  { href: "/history", label: "History", Icon: History },
  { href: "/dashboard", label: "Dashboard", Icon: ChartSpline },
  { href: "/people", label: "People", Icon: UsersRound },
  { href: "/challenges", label: "Challenges", Icon: Trophy },
  { href: "/detective", label: "Detective", Icon: ScanSearch },
];

export function AppHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-card/75 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-1 px-2 sm:gap-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
          <NpLogo size={28} className="shrink-0" />
          <nav className="flex min-w-0 items-center gap-0.5 rounded-xl bg-muted p-1">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-label={l.label}
                aria-current={pathname === l.href ? "page" : undefined}
                className={cn(
                  "flex min-h-8 shrink-0 items-center justify-center rounded-lg px-2 py-1 text-xs font-medium transition-all max-[359px]:px-1.5 sm:px-3 md:text-sm",
                  pathname === l.href
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {l.Icon ? (
                  <>
                    <l.Icon className="size-4 md:hidden" aria-hidden />
                    <span className="hidden md:inline">{l.label}</span>
                  </>
                ) : l.short ? (
                  <>
                    <span className="md:hidden">{l.short}</span>
                    <span className="hidden md:inline">{l.label}</span>
                  </>
                ) : (
                  l.label
                )}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <AnniversaryAlerts />
          {/* Sign out lives on the Settings page (Account). */}
          <Button
            asChild
            variant="ghost"
            size="icon"
            className={cn("size-8 shrink-0 sm:size-10", pathname === "/settings" && "bg-muted text-foreground")}
          >
            <Link href="/settings" aria-label="Settings" aria-current={pathname === "/settings" ? "page" : undefined}>
              <Settings className="size-4" />
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
