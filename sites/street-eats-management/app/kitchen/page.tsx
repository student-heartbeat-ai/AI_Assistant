import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/lib/auth/actions";
import { requireKitchenUser } from "@/lib/auth/guard";
import { usesBackOffice } from "@/lib/auth/roles";
import { branchAccess } from "@/lib/branches/store";
import { COMPLETED_MINUTES } from "@/lib/orders/rules";
import { orderStore } from "@/lib/orders/store";
import { restaurant } from "@/lib/restaurant";
import KitchenBoard from "../components/KitchenBoard";
import VoiceMic from "../components/VoiceMic";

export const metadata: Metadata = { title: "Street Eats Management · Kitchen" };

type Search = Promise<Record<string, string | string[] | undefined>>;

async function Kitchen({ searchParams }: { searchParams: Search }) {
  const user = await requireKitchenUser();
  const asked = await searchParams;
  const { open, ids } = await branchAccess(user.branch);
  const branch = open.find((b) => b.id === asked.branch) ?? open.find((b) => ids.includes(b.id));
  const board = branch ? await orderStore().board([branch.id], { kitchen: true, minutes: COMPLETED_MINUTES }) : null;
  const staff = usesBackOffice(user.role);

  return (
    <div className="flex h-dvh flex-col bg-page">
      <header className="flex flex-wrap items-center gap-3 bg-brand px-4 py-2 text-white">
        <Image src={restaurant.logo} alt="" width={40} height={40} className="size-10 rounded-full" />
        <div className="leading-tight">
          <h1 className="text-xl font-extrabold">Kitchen</h1>
          <p className="text-sm text-white/80">{restaurant.name}{branch ? ` • ${branch.name}` : ""}</p>
        </div>
        {open.length > 1 && (
          <nav aria-label="Branch" className="flex flex-wrap gap-2">
            {open
              .filter((b) => ids.includes(b.id))
              .map((b) => (
                <Link key={b.id} href={`/kitchen?branch=${encodeURIComponent(b.id)}`} aria-current={b.id === branch?.id ? "page" : undefined} className={`rounded-full border px-4 py-1 text-sm font-bold ${b.id === branch?.id ? "border-accent bg-accent text-black" : "border-white/40"}`}>
                  {b.name}
                </Link>
              ))}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-4 text-sm">
          {staff && (
            <Link href="/" className="font-bold underline underline-offset-2">
              Back to the app
            </Link>
          )}
          <form action={signOut}>
            <button type="submit" className="cursor-pointer rounded-lg border border-white/50 px-4 py-2 font-bold">
              Sign out
            </button>
          </form>
        </div>
      </header>
      {branch && board ? (
        <KitchenBoard key={branch.id} initial={board} branch={branch.id} />
      ) : (
        <p className="p-10 text-center text-lg">There is no open branch for this account. Ask the Owner.</p>
      )}
      {/* Not shown to Kitchen users. */}
      {staff && <VoiceMic role={user.role} />}
    </div>
  );
}

export default function KitchenPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<p className="p-10 text-center">Loading…</p>}>
      <Kitchen searchParams={searchParams} />
    </Suspense>
  );
}
