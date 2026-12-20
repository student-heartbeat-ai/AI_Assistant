import Link from "next/link";
import type { ModuleContent } from "./module-content";
import type { Module } from "@/lib/db";

// intent_analysis, configuration_management, usage_cost, documents, and
// important_resources are the real, built pages so far (see each
// feature's build) - every other module's CTA/links stay disabled
// placeholders until that module actually has something behind it.
// Role-gating for configuration_management, usage_cost, and
// important_resources happens on each page (redirects a non-admin back to
// /dashboard); documents is NOT page-gated (any tenant user can browse
// once connected - see documents/page.tsx's header comment) - this card
// itself is shown to anyone whose tenant has the module assigned, same as
// every other card.
const MODULE_HREF: Record<string, string> = {
  intent_analysis: "/dashboard/intent-analysis",
  configuration_management: "/dashboard/configuration-management",
  usage_cost: "/dashboard/usage-cost",
  documents: "/dashboard/documents",
  important_resources: "/dashboard/important-resources",
};

export default function ModuleCard({ module, content }: { module: Module; content: ModuleContent }) {
  const isActive = module.status === "active";
  const href = MODULE_HREF[module.moduleKey];

  return (
    <div className="flex flex-col rounded-2xl border border-moss-line bg-white p-5 sm:p-7">
      <div className="flex items-start justify-between">
        <span
          className="flex h-11 w-11 items-center justify-center rounded-xl"
          style={{ backgroundColor: content.iconBg }}
        >
          {content.icon}
        </span>
        <span
          className={
            isActive
              ? "rounded-full bg-[#E4EAE1] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-forest-deep"
              : "rounded-full bg-[#F0EDE3] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-ink-soft"
          }
        >
          {isActive ? "Active" : "Coming soon"}
        </span>
      </div>

      <h3 className="mt-5 font-serif text-2xl font-medium text-forest-deep">
        {module.displayName}
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">{module.description}</p>

      <div className="mt-5 flex items-center gap-3 border-t border-moss-line pt-4 sm:gap-6">
        {content.stats.map((stat) => (
          <div key={stat.label} className="flex min-w-0 flex-col">
            <span className="truncate font-serif text-xl text-forest-deep sm:text-2xl">{stat.value}</span>
            <span className="truncate text-xs text-ink-soft">{stat.label}</span>
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-col gap-2">
        {content.links.map((link) => (
          <button
            key={link.label}
            type="button"
            disabled
            className="flex items-center justify-between rounded-lg bg-[#F5F3EC] px-4 py-2.5 text-left text-sm font-medium text-ink cursor-default"
          >
            {link.label}
            <span aria-hidden="true" className="text-ink-soft">
              {link.kind === "plus" ? "+" : "→"}
            </span>
          </button>
        ))}
      </div>

      {href ? (
        <Link
          href={href}
          className="mt-6 flex items-center justify-center gap-2 rounded-lg bg-forest-deep py-2.5 text-sm font-semibold text-[#FBF8F0] transition-colors hover:bg-forest"
        >
          {content.ctaLabel} <span aria-hidden="true">&rarr;</span>
        </Link>
      ) : (
        <button
          type="button"
          disabled
          className="mt-6 flex items-center justify-center gap-2 rounded-lg bg-forest-deep py-2.5 text-sm font-semibold text-[#FBF8F0] cursor-default opacity-90"
        >
          {content.ctaLabel} <span aria-hidden="true">&rarr;</span>
        </button>
      )}
    </div>
  );
}
