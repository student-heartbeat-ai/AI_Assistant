import Link from "next/link";

const FOOTER_LINKS = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
  { label: "Login", href: "/login" },
];

export default function Footer() {
  return (
    <footer className="border-t border-moss-line px-6 py-8 sm:px-10">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 sm:flex-row sm:justify-between">
        <span className="font-serif text-base font-semibold text-forest-deep">
          Clarion Voice
        </span>
        <div className="flex gap-7">
          {FOOTER_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-[13px] font-medium uppercase tracking-wider text-ink-soft hover:text-forest"
            >
              {link.label}
            </Link>
          ))}
        </div>
        <span className="text-[13px] text-moss">&copy; 2026</span>
      </div>
    </footer>
  );
}
