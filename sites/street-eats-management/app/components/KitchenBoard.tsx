"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { moveOrder } from "@/lib/orders/actions";
import { canMove, COMPLETED_MINUTES, KITCHEN_STATUSES, moveProblem, STATUS_NAMES, timerLabel, type KitchenStatus, type Status } from "@/lib/orders/rules";
import { at, Choices, timeOf, typeName, whereTo, type Wire } from "./order-parts";

type Board = { now: number; orders: Wire[] };

const POLL_MS = 3000;
const DRAG_MOUSE_PX = 6;
const DRAG_TOUCH_PX = 10;

/** The card being dragged: where the pointer is, where the card was, and the column under the pointer. */
type Drag = { id: string; x: number; y: number; left: number; top: number; width: number; height: number; grabX: number; grabY: number; over: KitchenStatus | null };

const columnStyle: Record<KitchenStatus, string> = {
  new: "border-sky-300 bg-sky-50",
  in_progress: "border-amber-300 bg-amber-50",
  completed: "border-green-300 bg-green-50",
};

const timerStyle = (label: string) => (label === "Late" ? "bg-danger text-white" : label === "Getting late" ? "bg-amber-400 text-black" : "bg-good-soft text-good");

export default function KitchenBoard({ initial, branch }: { initial: Board; branch: string }) {
  const [orders, setOrders] = useState<Wire[]>(initial.orders);
  const [now, setNow] = useState(initial.now);
  const [message, setMessage] = useState("");
  const [drag, setDrag] = useState<Drag | null>(null);
  const offset = useRef(0);
  // Moves saving right now, by order, so a fetch does not undo them.
  const pending = useRef(new Map<string, KitchenStatus>());
  const dragging = useRef(false);
  const known = useRef(new Set(initial.orders.map((o) => o.id)));

  const timer = useRef<number | undefined>(undefined);
  const say = useCallback((text: string) => {
    setMessage(text);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(""), 4500);
  }, []);

  const apply = useCallback((board: Board) => {
    offset.current = board.now - Date.now();
    // Audio hook (not built yet): an order has arrived on this display. Play a sound for any id not in `known` here.
    for (const o of board.orders) known.current.add(o.id);
    setOrders(board.orders.map((o) => (pending.current.has(o.id) ? { ...o, status: pending.current.get(o.id)! } : o)));
  }, []);

  useEffect(() => {
    offset.current = initial.now - Date.now();
    const tick = window.setInterval(() => setNow(Date.now() + offset.current), 1000);
    return () => window.clearInterval(tick);
  }, [initial.now]);

  useEffect(() => {
    let stopped = false;
    const poll = async () => {
      if (dragging.current) return;
      try {
        const r = await fetch(`/kitchen/feed?branch=${encodeURIComponent(branch)}`, { cache: "no-store" });
        if (r.status === 401) return say("You were signed out. Reload the page and sign in.");
        if (r.ok && !stopped && !dragging.current) apply(await r.json());
      } catch {
        // Offline for a moment: the next try will catch up.
      }
    };
    const timer = window.setInterval(poll, POLL_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [branch, apply, say]);

  async function attempt(order: Wire, to: KitchenStatus) {
    if (order.status === to) return;
    const problem = moveProblem(order.status, to);
    if (problem) return say(`Order #${order.ticket}: ${problem}`);
    const from = order.status;
    const revert = () => setOrders((all) => all.map((o) => (o.id === order.id ? { ...o, status: from, completedAt: order.completedAt } : o)));
    pending.current.set(order.id, to);
    setOrders((all) => all.map((o) => (o.id === order.id ? { ...o, status: to, completedAt: to === "completed" ? new Date() : null } : o)));
    try {
      const result = await moveOrder({ id: order.id, from, to });
      if (result.status === "stale") say(`Order #${order.ticket} was already moved to ${STATUS_NAMES[result.current]} on another screen.`);
      else if (result.status === "error") {
        revert();
        say(`Order #${order.ticket}: ${result.message}`);
      }
    } catch {
      revert();
      say(`Order #${order.ticket} was not saved. Check the connection and try again.`);
    } finally {
      pending.current.delete(order.id);
    }
    // Whatever happened, the server's answer is the truth.
    try {
      const r = await fetch(`/kitchen/feed?branch=${encodeURIComponent(branch)}`, { cache: "no-store" });
      if (r.ok) apply(await r.json());
    } catch {}
  }

  const columnAt = (x: number, y: number): KitchenStatus | null => {
    for (const el of document.elementsFromPoint(x, y)) {
      const column = (el as HTMLElement).dataset?.column;
      if (column) return column as KitchenStatus;
    }
    return null;
  };

  function begin(event: React.PointerEvent<HTMLElement>, order: Wire) {
    if ((event.target as HTMLElement).closest("button")) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const card = event.currentTarget;
    const start = { x: event.clientX, y: event.clientY };
    const touch = event.pointerType !== "mouse";
    const id = event.pointerId;
    let active = false;
    let box = { left: 0, top: 0, width: 0, height: 0 };

    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!active) {
        const far = Math.hypot(dx, dy) > (touch ? DRAG_TOUCH_PX : DRAG_MOUSE_PX);
        // A finger moving mostly up or down is scrolling the board, not dragging a card.
        if (!far || (touch && Math.abs(dy) > Math.abs(dx))) return;
        active = true;
        dragging.current = true;
        const r = card.getBoundingClientRect();
        box = { left: r.left, top: r.top, width: r.width, height: r.height };
        card.setPointerCapture?.(id);
      }
      e.preventDefault();
      setDrag({ id: order.id, x: e.clientX, y: e.clientY, ...box, grabX: start.x - box.left, grabY: start.y - box.top, over: columnAt(e.clientX, e.clientY) });
    };
    const finish = (e: PointerEvent, cancelled: boolean) => {
      if (e.pointerId !== id) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      if (!active) return;
      dragging.current = false;
      const target = cancelled ? null : columnAt(e.clientX, e.clientY);
      setDrag(null);
      if (target) void attempt(order, target);
      // Dropped outside every column: the card simply snaps back.
    };
    const up = (e: PointerEvent) => finish(e, false);
    const cancel = (e: PointerEvent) => finish(e, true);
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  }

  const by = (status: KitchenStatus) =>
    orders
      .filter((o) => o.status === status && (status !== "completed" || !o.completedAt || now - at(o.completedAt) < COMPLETED_MINUTES * 60_000))
      .sort((a, b) => at(a.createdAt) - at(b.createdAt) || Number(a.id) - Number(b.id));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p role="status" aria-live="polite" className={`mx-4 mt-2 rounded-lg bg-red-100 px-4 py-2 text-lg font-bold text-red-900 empty:hidden`}>
        {message}
      </p>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-3 md:grid-cols-3">
        {KITCHEN_STATUSES.map((status) => {
          const list = by(status);
          const hover = drag?.over === status;
          const dragged = drag ? orders.find((o) => o.id === drag.id) : undefined;
          const allowed = !dragged || dragged.status === status || canMove(dragged.status, status);
          return (
            <section
              key={status}
              data-column={status}
              aria-label={`${STATUS_NAMES[status]}, ${list.length} ${list.length === 1 ? "order" : "orders"}`}
              className={`flex min-h-48 flex-col rounded-xl border-2 p-2 transition-colors ${columnStyle[status]} ${hover ? (allowed ? "ring-4 ring-brand" : "ring-4 ring-danger") : ""}`}
            >
              <h2 className="flex items-baseline justify-between px-2 pb-2 text-xl font-extrabold">
                <span>{STATUS_NAMES[status]}</span>
                <span className="rounded-full bg-white px-3 py-0.5 text-lg" aria-label={`${list.length} orders`}>
                  {list.length}
                </span>
              </h2>
              {hover && dragged && !allowed && <p className="px-2 pb-1 text-sm font-bold text-danger">Not allowed: move one step at a time.</p>}
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
                {list.length === 0 && <p className="px-2 py-6 text-center text-muted">{status === "completed" ? `Nothing finished in the last ${COMPLETED_MINUTES} minutes.` : "No orders."}</p>}
                {list.map((o) => {
                  const end = status === "completed" && o.completedAt ? at(o.completedAt) : now;
                  const minutes = Math.max(0, Math.floor((end - at(o.createdAt)) / 60_000));
                  const seconds = Math.max(0, Math.floor((end - at(o.createdAt)) / 1000) % 60);
                  const label = timerLabel(minutes);
                  const lifted = drag?.id === o.id;
                  return (
                    <Fragment key={o.id}>
                    {/* The lifted card follows the pointer over everything; its place stays open so the column does not jump. */}
                    {lifted && <div aria-hidden style={{ height: drag.height }} className="rounded-xl border-2 border-dashed border-brand/40" />}
                    <article
                      onPointerDown={(e) => begin(e, o)}
                      style={
                        lifted
                          ? { position: "fixed", left: drag.x - drag.grabX, top: drag.y - drag.grabY, width: drag.width, zIndex: 50, pointerEvents: "none", touchAction: "none", transform: "rotate(1.5deg) scale(1.03)" }
                          : { touchAction: "pan-y" }
                      }
                      className={`relative cursor-grab select-none rounded-xl border-2 bg-white p-4 shadow-sm ${lifted ? "cursor-grabbing border-brand opacity-95 shadow-2xl" : "border-line"}`}
                    >
                      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="text-3xl font-extrabold">#{o.ticket}</span>
                        <span className="rounded-md bg-brand px-2.5 py-1 text-base font-bold text-white">{typeName(o)}</span>
                        <span className="text-xl font-bold">{whereTo(o)}</span>
                        <span className={`ml-auto rounded-md px-2.5 py-1 text-base font-bold ${timerStyle(label)}`}>
                          {status === "completed" ? "Took " : ""}
                          {minutes}:{String(seconds).padStart(2, "0")} • {label}
                        </span>
                      </header>
                      <p className="text-sm text-muted">Received {timeOf(o.createdAt)}</p>
                      <ul className="mt-2 space-y-2">
                        {o.items.map((i) => (
                          <li key={i.id} className="border-t border-line pt-2">
                            <p className="text-2xl font-extrabold leading-tight">
                              {i.quantity} × {i.name}
                            </p>
                            <Choices item={i} big />
                          </li>
                        ))}
                      </ul>
                      {o.note && (
                        <p className="mt-2 rounded-md border-2 border-accent bg-yellow-50 px-3 py-2 text-lg font-bold">
                          <span className="font-extrabold">Order note:</span> {o.note}
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {status === "new" && <Step order={o} to="in_progress" text="Start" go={attempt} main />}
                        {status === "in_progress" && (
                          <>
                            <Step order={o} to="completed" text="Done" go={attempt} main />
                            <Step order={o} to="new" text="Undo" go={attempt} />
                          </>
                        )}
                        {status === "completed" && <Step order={o} to="in_progress" text="Undo" go={attempt} />}
                      </div>
                    </article>
                    </Fragment>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Step({ order, to, text, go, main }: { order: Wire; to: KitchenStatus; text: string; go: (order: Wire, to: KitchenStatus) => void; main?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => go(order, to)}
      aria-label={`${text} order ${order.ticket}`}
      className={`min-h-14 min-w-28 cursor-pointer rounded-xl px-6 text-xl font-extrabold ${main ? "bg-accent text-black shadow-xs" : "border-2 border-line bg-white"}`}
    >
      {text}
    </button>
  );
}

export type { Status };
