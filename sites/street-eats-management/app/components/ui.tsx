const icons = {
  home: "M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5",
  sales: "M3 17l6-6 4 4 8-8M15 7h6v6",
  inventory: "M3 4h18v4H3zM5 8v12h14V8M10 12h4",
  orders: "M9 4h6v3H9zM7 5.500H5V21h14V5.500h-2M9 12h6M9 16h4",
  kitchen: "M7 3v7a2 2 0 0 0 2 2v9M11 3v7M15 3c-2.500 2-2.500 7 0 9v9M19 3v18",
  menu: "M5 4h14v16H5zM9 8h6M9 12h6M9 16h3",
  purchasing: "M3 4h2l2.5 11h11L21 7H6M9 20h.01M17 20h.01",
  accounting: "M6 3h12v18H6zM9 7h6M9 11h.01M12 11h.01M15 11h.01M9 15h.01M12 15h.01M15 15h.01",
  reports: "M4 4v16h16M9 16v-4M13 16V8M17 16v-6",
  products: "M4 10h16a8 8 0 0 1-16 0zM3 21h18M8 3v3M12 3v3M16 3v3",
  users: "M9 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM2 21c0-4 3-6 7-6s7 2 7 6M16 4.5a4 4 0 0 1 0 7M18 15.5c2.5.6 4 2.500 4 5.500",
  settings:
    "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM10.3 3h3.4l.5 2.4 1.6.9 2.3-.8 1.7 3-1.8 1.6v1.8l1.8 1.6-1.7 3-2.3-.8-1.6.9-.5 2.4h-3.4l-.5-2.4-1.6-.9-2.3.8-1.7-3 1.8-1.6v-1.8L4.200 8.500l1.700-3 2.300.800 1.600-.900z",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4 4",
  branch: "M4 21V4h11v17M15 9h5v12M3 21h18M8 8h.01M11 8h.01M8 12h.01M11 12h.01M8 16h.01M11 16h.01",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5",
  chevron: "M6 9l6 6 6-6",
  plus: "M12 5v14M5 12h14",
  bell: "M6 16v-6a6 6 0 0 1 12 0v6l2 2H4zM10 21h4",
  logout: "M9 4H5v16h4M15 8l4 4-4 4M19 12H9",
  mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4M8 21h8",
  stop: "M7 7h10v10H7z",
};

export type IconName = keyof typeof icons;

export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={icons[name]} />
    </svg>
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
