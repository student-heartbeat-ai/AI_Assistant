import type { FamilyPerson } from "../data";

export function Avatar({ who, size = "size-9 text-sm" }: { who: FamilyPerson; size?: string }) {
  return (
    <span title={who.name} className={`grid shrink-0 place-items-center rounded-full border-2 border-ink font-extrabold ${who.color} ${size}`}>
      <span aria-hidden="true">{who.initial}</span>
      <span className="sr-only">{who.name}</span>
    </span>
  );
}

// A control shown in the design whose feature isn't built yet.
export function Soon({ className, children, label }: { className: string; children: React.ReactNode; label?: string }) {
  return (
    <button type="button" aria-disabled="true" aria-label={label} title="Coming soon" className={`cursor-default ${className}`}>
      {children}
    </button>
  );
}

export function CardTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="font-display text-xl font-semibold">{children}</h2>
      {aside}
    </div>
  );
}
