import type { Metadata } from "next";
import { DM_Sans } from "next/font/google";
import { restaurant } from "@/lib/restaurant";
import "./globals.css";

const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: `${restaurant.name} ${restaurant.product} · Dashboard`,
  description: `Sales, inventory and accounts for ${restaurant.name}.`,
  // A back office: keep it out of search engines.
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const { brand, brandActive, accent } = restaurant.theme;
  return (
    <html
      lang="en"
      className={`${dmSans.variable} antialiased`}
      style={{ "--brand": brand, "--brand-active": brandActive, "--accent": accent } as React.CSSProperties}
    >
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
