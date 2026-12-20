import Image from "next/image";
import { restaurant } from "@/lib/restaurant";

// The centred frame on the brand colour, used by the sign-in and account pages.
export default function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-brand px-4 py-10">
      <div className="flex items-center gap-3 text-white">
        <Image src={restaurant.logo} alt="" width={56} height={56} priority className="size-14 rounded-full" />
        <div className="leading-tight">
          <p className="text-xl font-bold">{restaurant.name}</p>
          <p className="text-xl font-bold text-accent">{restaurant.product}</p>
          <p className="mt-0.5 text-xs text-white/70">{restaurant.tagline}</p>
        </div>
      </div>
      <div className="w-full max-w-md space-y-4">{children}</div>
    </main>
  );
}
