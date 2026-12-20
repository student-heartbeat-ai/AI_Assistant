import Image from "next/image";
import Link from "next/link";
import { signOut } from "@/lib/auth/actions";
import { canCloseDay, canEditMenu, canEditProducts, canManageBranches, canManagePeople, canSeeDashboard, canSeeKitchen, canSeeReports, canSell, canTakeOrders, canWorkStock, ROLE_NAMES } from "@/lib/auth/roles";
import type { User } from "@/lib/auth/store";
import { initials } from "@/lib/format";
import { restaurant } from "@/lib/restaurant";
import { Icon, Soon, type IconName } from "./ui";
import VoiceMic from "./VoiceMic";

const pages: { name: string; icon: IconName }[] = [
  { name: "Dashboard", icon: "home" },
  { name: "Sales", icon: "sales" },
  { name: "Orders", icon: "orders" },
  { name: "Kitchen", icon: "kitchen" },
  { name: "Products", icon: "products" },
  { name: "Menu", icon: "menu" },
  { name: "Inventory", icon: "inventory" },
  { name: "Purchasing", icon: "purchasing" },
  { name: "Accounting", icon: "accounting" },
  { name: "Reports", icon: "reports" },
  { name: "Branches", icon: "branch" },
  { name: "Users", icon: "users" },
  { name: "Settings", icon: "settings" },
];

export default function Sidebar({ user, current }: { user: User; current: "Dashboard" | "Sales" | "Orders" | "Kitchen" | "Products" | "Menu" | "Inventory" | "Purchasing" | "Accounting" | "Reports" | "Branches" | "Users" }) {
  // The pages that exist, for the people allowed to open them.
  const links: Record<string, string | undefined> = {
    Dashboard: canSeeDashboard(user.role) ? "/" : undefined,
    Sales: canSell(user.role) ? "/sales" : undefined,
    Orders: canTakeOrders(user.role) ? "/orders" : undefined,
    Kitchen: canSeeKitchen(user.role) ? "/kitchen" : undefined,
    Products: canEditProducts(user.role) ? "/products" : undefined,
    Menu: canEditMenu(user.role) ? "/menu" : undefined,
    Inventory: canWorkStock(user.role) ? "/inventory" : undefined,
    Purchasing: canWorkStock(user.role) ? "/purchasing" : undefined,
    Accounting: canCloseDay(user.role) ? "/accounting" : undefined,
    Reports: canSeeReports(user.role) ? "/reports" : undefined,
    Branches: canManageBranches(user.role) ? "/branches" : undefined,
    Users: canManagePeople(user.role) ? "/people" : undefined,
  };
  // Only the pages a role may open are listed. The unfinished Settings page is shown to those who see the dashboard.
  const shown = pages.filter((page) => links[page.name] || (page.name === "Settings" && canSeeDashboard(user.role)));
  const item = "flex shrink-0 items-center gap-3 rounded-lg px-4 py-2.5 text-[15px] font-medium";
  return (
    <aside className="bg-brand text-white lg:w-64 lg:shrink-0">
      {/* The colour runs the full page; the menu stays in view while scrolling. */}
      <div className="lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:overflow-y-auto">
      <div className="flex items-center gap-3 border-white/10 px-5 py-4 lg:border-b lg:py-6">
        <Image src={restaurant.logo} alt="" width={52} height={52} priority className="size-13 rounded-full" />
        <div className="leading-tight">
          <p className="text-lg font-bold">{restaurant.name}</p>
          <p className="text-lg font-bold text-accent">{restaurant.product}</p>
          <p className="mt-0.5 text-xs text-white/70">{restaurant.tagline}</p>
        </div>
        <div className="ml-auto flex flex-col items-end gap-1 text-sm font-bold lg:hidden">
          {canManagePeople(user.role) && (
            <Link href="/people" className="underline underline-offset-2">
              Users
            </Link>
          )}
          <Link href="/account" className="underline underline-offset-2">
            Account
          </Link>
          <form action={signOut}>
            <button type="submit" className="cursor-pointer underline underline-offset-2">
              Sign out
            </button>
          </form>
        </div>
      </div>

      <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible lg:py-5">
        {shown.map((page) => {
          const href = links[page.name];
          return href ? (
            <Link
              key={page.name}
              href={href}
              aria-current={page.name === current ? "page" : undefined}
              className={`${item} ${page.name === current ? "bg-brand-active" : "text-white/85 hover:bg-white/5"}`}
            >
              <Icon name={page.icon} />
              {page.name}
            </Link>
          ) : (
            <Soon key={page.name} className={`${item} text-white/85 hover:bg-white/5`}>
              <Icon name={page.icon} />
              {page.name}
            </Soon>
          );
        })}
      </nav>

      <div className="mt-auto hidden items-center gap-2.5 border-t border-white/10 px-4 py-4 lg:flex">
        <Link href="/account" title="Your account" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15 text-sm font-bold" aria-hidden="true">
            {initials(user.name)}
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-bold">{user.name}</span>
            <span className="block truncate text-xs text-white/70">
              {ROLE_NAMES[user.role]} • {user.branchName}
            </span>
          </span>
        </Link>
        <form action={signOut}>
          <button type="submit" aria-label="Sign out" title="Sign out" className="cursor-pointer rounded-md p-1 text-white/80">
            <Icon name="logout" />
          </button>
        </form>
      </div>
      </div>
      <VoiceMic role={user.role} />
    </aside>
  );
}
