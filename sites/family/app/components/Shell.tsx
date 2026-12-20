// The centred frame used by the sign-in, password and family pages.
export function Logo() {
  return (
    <div className="flex items-center justify-center gap-3">
      <span className="grid size-12 place-items-center rounded-2xl border-2 border-ink bg-coral">
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5" />
        </svg>
      </span>
      <span className="font-display text-2xl font-semibold">Umais&apos;s Family</span>
    </div>
  );
}

export default function Shell({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <main className={`mx-auto w-full space-y-6 px-4 py-10 ${wide ? "max-w-2xl" : "max-w-md"}`}>
      <Logo />
      {children}
    </main>
  );
}
