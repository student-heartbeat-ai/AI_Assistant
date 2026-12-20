// Static, per-module display content (icon, stats, sub-links) for the
// dashboard module cards. Deliberately NOT backed by real data yet - see
// web/WEB_APP_PLAN.md and this feature's own scope decision: the module
// visibility/assignment system (which modules a tenant can see) is real
// and database-driven; what's INSIDE each card is a placeholder until the
// Accounting / Tenant Management / Intent Analysis features themselves are
// actually built.

import type { ReactNode } from "react";

export interface ModuleContent {
  icon: ReactNode;
  iconBg: string;
  stats: { value: string; label: string }[];
  links: { label: string; kind: "arrow" | "plus" }[];
  ctaLabel: string;
}

const ACCOUNTING_ICON = (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <rect x="4" y="2" width="12" height="16" rx="1.5" stroke="var(--color-forest-deep)" strokeWidth="1.5" />
    <path d="M7 6h6M7 9h6M7 12h4" stroke="var(--color-forest-deep)" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const TENANT_ICON = (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M4 18V5l6-3 6 3v13" stroke="var(--color-clay-deep)" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M8 18v-4h4v4M8 9h.01M12 9h.01M8 6h.01M12 6h.01" stroke="var(--color-clay-deep)" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const INTENT_ICON = (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <rect x="2" y="7" width="3" height="6" rx="1" fill="var(--color-moss)" />
    <rect x="7" y="4" width="3" height="12" rx="1" fill="var(--color-moss)" />
    <rect x="12" y="8" width="3" height="8" rx="1" fill="var(--color-moss)" />
    <rect x="17" y="6" width="1.5" height="10" rx="0.75" fill="var(--color-moss)" />
  </svg>
);

const CONFIG_ICON = (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <circle cx="10" cy="10" r="2.5" stroke="var(--color-clay-deep)" strokeWidth="1.5" />
    <path
      d="M10 3v2M10 15v2M3 10h2M15 10h2M5.2 5.2l1.4 1.4M13.4 13.4l1.4 1.4M5.2 14.8l1.4-1.4M13.4 6.6l1.4-1.4"
      stroke="var(--color-clay-deep)"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

const USAGE_COST_ICON = (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <circle cx="10" cy="10" r="7.5" stroke="var(--color-forest-deep)" strokeWidth="1.5" />
    <path
      d="M10 5.5v9M12.5 7.5c0-1.1-1.1-2-2.5-2s-2.5.9-2.5 2 1.1 1.5 2.5 1.8c1.4.3 2.5.8 2.5 2s-1.1 2-2.5 2-2.5-.9-2.5-2"
      stroke="var(--color-forest-deep)"
      strokeWidth="1.3"
      strokeLinecap="round"
    />
  </svg>
);

const DOCUMENTS_ICON = (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path
      d="M2 6.5A1.5 1.5 0 0 1 3.5 5H8l1.5 1.5H16.5A1.5 1.5 0 0 1 18 8v6a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 2 14V6.5Z"
      stroke="var(--color-moss)"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);

const RESOURCES_ICON = (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <rect x="3" y="4" width="14" height="4.5" rx="1" stroke="var(--color-clay-deep)" strokeWidth="1.5" />
    <rect x="3" y="11" width="14" height="4.5" rx="1" stroke="var(--color-clay-deep)" strokeWidth="1.5" />
    <circle cx="6" cy="6.25" r="0.9" fill="var(--color-clay-deep)" />
    <circle cx="6" cy="13.25" r="0.9" fill="var(--color-clay-deep)" />
  </svg>
);

export const MODULE_CONTENT: Record<string, ModuleContent> = {
  accounting: {
    icon: ACCOUNTING_ICON,
    iconBg: "#E8ECE3",
    stats: [
      { value: "39", label: "Accounts" },
      { value: "1", label: "Posted entries" },
      { value: "0", label: "Drafts to review" },
    ],
    links: [
      { label: "Chart of Accounts", kind: "arrow" },
      { label: "Journal Entries", kind: "arrow" },
      { label: "Trial Balance", kind: "arrow" },
    ],
    ctaLabel: "Open Accounting",
  },
  tenant_management: {
    icon: TENANT_ICON,
    iconBg: "#F5E9D9",
    stats: [
      { value: "2", label: "Tenants" },
      { value: "2", label: "Active" },
      { value: "USD", label: "Default currency" },
    ],
    links: [
      { label: "All Tenants", kind: "arrow" },
      { label: "Create Tenant", kind: "plus" },
      { label: "Users & Roles", kind: "arrow" },
    ],
    ctaLabel: "Open Tenant Management",
  },
  intent_analysis: {
    icon: INTENT_ICON,
    iconBg: "#E4EAE1",
    stats: [
      { value: "13", label: "Intents logged" },
      { value: "1", label: "Categories used" },
      { value: "80%", label: "Avg. confidence" },
    ],
    links: [
      { label: "Recent Intents", kind: "arrow" },
      { label: "By Category", kind: "arrow" },
      { label: "Needs Review", kind: "arrow" },
    ],
    ctaLabel: "Open Intent Analysis",
  },
  configuration_management: {
    icon: CONFIG_ICON,
    iconBg: "#F5E9D9",
    stats: [
      { value: "2", label: "API keys" },
      { value: "Deepgram", label: "Transcription" },
      { value: "Anthropic", label: "Classification" },
    ],
    links: [
      { label: "Deepgram API key", kind: "arrow" },
      { label: "Anthropic API key", kind: "arrow" },
    ],
    ctaLabel: "Open Configuration",
  },
  usage_cost: {
    icon: USAGE_COST_ICON,
    iconBg: "#E8ECE3",
    stats: [
      { value: "$0.0000", label: "Total spend" },
      { value: "0", label: "API calls" },
      { value: "0", label: "Reasons tracked" },
    ],
    links: [
      { label: "Audio Transcription", kind: "arrow" },
      { label: "Intent Analysis", kind: "arrow" },
    ],
    ctaLabel: "Open Usage & Cost",
  },
  documents: {
    icon: DOCUMENTS_ICON,
    iconBg: "#E4EAE1",
    stats: [
      { value: "Google Drive", label: "Connected via" },
      { value: "—", label: "Base folder" },
      { value: "Phase 1", label: "Browse & upload" },
    ],
    links: [
      { label: "Browse files", kind: "arrow" },
      { label: "Connect Drive", kind: "plus" },
    ],
    ctaLabel: "Open Documents",
  },
  important_resources: {
    icon: RESOURCES_ICON,
    iconBg: "#F5E9D9",
    stats: [
      { value: "0", label: "Resources tracked" },
      { value: "9", label: "Categories available" },
      { value: "Encrypted", label: "Tokens & secrets" },
    ],
    links: [
      { label: "Add a resource", kind: "plus" },
      { label: "Browse all", kind: "arrow" },
    ],
    ctaLabel: "Open Important Resources",
  },
};
