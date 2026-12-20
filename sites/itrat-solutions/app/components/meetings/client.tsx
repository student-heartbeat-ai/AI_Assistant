"use client";

// Small pieces that need the visitor's own browser: their time zone, the site's
// address, the clipboard, and handing over to the meeting screen.

import { useEffect, useState, useSyncExternalStore } from "react";
import type { JoinTicket } from "@/lib/meetings/zoom-join";

const noChange = () => () => {};
/** False while the server renders the page and on the first pass in the browser. */
export const useInBrowser = () => useSyncExternalStore(noChange, () => true, () => false);

export function LocalTime({ iso, locale }: { iso: string; locale: string }) {
  const local = useInBrowser();
  return (
    <time dateTime={iso}>
      <bdi>
        {new Intl.DateTimeFormat(locale, {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: local ? undefined : "UTC",
        }).format(new Date(iso))}{" "}
        ({local ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC"})
      </bdi>
    </time>
  );
}

export function CopyButton({ text, label, copied }: { text: () => string; label: string; copied: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="cursor-pointer rounded-full border-2 border-royal px-4 py-1.5 text-sm font-bold text-royal hover:bg-rose"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text());
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          window.prompt(label, text());
        }
      }}
    >
      {done ? copied : label}
    </button>
  );
}

export type RoomLabels = { loading: string; failed: string; back: string };

/** Moves to the meeting screen once the server has handed over a ticket. */
export function useRoom(ticket: JoinTicket | undefined, returnPath: string, labels: RoomLabels) {
  useEffect(() => {
    if (!ticket) return;
    const { lang, dir } = document.documentElement;
    sessionStorage.setItem("meeting", JSON.stringify({ ticket, returnPath, labels, lang, dir }));
    // A full page load: the meeting screen is not part of the Next.js app.
    window.location.assign(new URL("/zoom/room.html", window.location.origin));
  }, [ticket, returnPath, labels]);
}
