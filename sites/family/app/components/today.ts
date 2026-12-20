"use client";

import { useSyncExternalStore } from "react";

// The date and hour on the viewer's own device. The server cannot know them.
const pad = (n: number) => String(n).padStart(2, "0");
const snapshot = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}`;
};
const subscribe = (changed: () => void) => {
  const timer = setInterval(changed, 60_000);
  return () => clearInterval(timer);
};

/** null while the page is first drawn on the server. */
export function useNow() {
  const value = useSyncExternalStore(subscribe, snapshot, () => null);
  return value ? { today: value.slice(0, 10), hour: Number(value.slice(11)) } : null;
}

// Plain dates are read as UTC and shown as UTC, so they never shift by a day.
export const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
/** The Monday of that date's week. */
export const weekStart = (date: string) => addDays(date, -((new Date(date).getUTCDay() + 6) % 7));
export const formatDate = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(new Date(date));
export const formatTime = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "AM" : "PM"}`;
};
