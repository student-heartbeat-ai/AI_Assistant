"use client";

// Top nav bar for the logged-in app area, distinct from the marketing
// site's Nav.tsx (Home/About/Contact/Login) - this one reflects a
// logged-in user's context: which tenant they're viewing, and links to the
// app's own sections. Tab links are static/non-functional beyond Dashboard
// for now, matching this feature's "module cards are placeholders" scope.
//
// Mobile: below `sm` the tab row is replaced by a hamburger-triggered
// dropdown (not just hidden) - previously the tabs vanished below `sm`
// with nothing standing in for them, leaving a logged-in user on a phone
// with no way to navigate at all.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useState } from "react";

const TABS = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Accounting", href: "/dashboard" },
  { label: "Tenants", href: "/dashboard" },
  { label: "Settings", href: "/dashboard" },
];

export default function DashboardNav({
  tenantName,
  initials,
}: {
  tenantName: string;
  initials: string;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <header className="border-b border-moss-line bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-10">
        <div className="flex items-center gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-moss-line text-ink sm:hidden"
            aria-label="Toggle menu"
            aria-expanded={mobileNavOpen}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>

          <Link href="/dashboard" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest-deep">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <rect x="2" y="7" width="1.6" height="4" rx="0.8" fill="#B9C8AF" />
                <rect x="5" y="4" width="1.6" height="10" rx="0.8" fill="#FBF8F0" />
                <rect x="8" y="2" width="1.6" height="14" rx="0.8" fill="var(--color-clay)" />
                <rect x="11" y="5" width="1.6" height="8" rx="0.8" fill="#FBF8F0" />
                <rect x="14" y="7" width="1.2" height="4" rx="0.6" fill="#B9C8AF" />
              </svg>
            </span>
            <span className="font-serif text-lg font-semibold text-forest-deep">
              Clarion Voice
            </span>
          </Link>

          <nav className="hidden items-center gap-1 sm:flex">
            {TABS.map((tab) => {
              const isActive = tab.label === "Dashboard" && pathname === "/dashboard";
              return (
                <Link
                  key={tab.label}
                  href={tab.href}
                  className={
                    isActive
                      ? "rounded-lg bg-[#F0EDE3] px-3.5 py-2 text-sm font-semibold text-ink"
                      : "rounded-lg px-3.5 py-2 text-sm font-medium text-ink-soft hover:bg-[#F5F3EC]"
                  }
                >
                  {tab.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden items-center gap-2 rounded-lg border border-moss-line px-3 py-1.5 sm:flex">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">
              Tenant
            </span>
            <span className="text-sm font-semibold text-ink">{tenantName}</span>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="M3 4.5L6 7.5L9 4.5" stroke="var(--color-ink-soft)" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>

          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-clay">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <rect x="5" y="1" width="4" height="8" rx="2" fill="#FFF9F2" />
              <path d="M2.5 6v1a4.5 4.5 0 009 0V6M7 12v1.5" stroke="#FFF9F2" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
          </span>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#DCE3D6] text-xs font-semibold text-forest-deep"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
            >
              {initials}
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-11 z-10 w-44 rounded-lg border border-moss-line bg-white py-1 shadow-lg"
              >
                <div className="border-b border-moss-line px-4 py-2 text-xs text-ink-soft sm:hidden">
                  Tenant: <span className="font-semibold text-ink">{tenantName}</span>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => signOut({ callbackUrl: "/" })}
                  className="block w-full px-4 py-2 text-left text-sm text-ink hover:bg-[#F5F3EC]"
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {mobileNavOpen && (
        <nav className="flex flex-col gap-1 border-t border-moss-line px-4 py-3 sm:hidden">
          {TABS.map((tab) => {
            const isActive = tab.label === "Dashboard" && pathname === "/dashboard";
            return (
              <Link
                key={tab.label}
                href={tab.href}
                onClick={() => setMobileNavOpen(false)}
                className={
                  isActive
                    ? "rounded-lg bg-[#F0EDE3] px-3.5 py-2.5 text-sm font-semibold text-ink"
                    : "rounded-lg px-3.5 py-2.5 text-sm font-medium text-ink-soft hover:bg-[#F5F3EC]"
                }
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
