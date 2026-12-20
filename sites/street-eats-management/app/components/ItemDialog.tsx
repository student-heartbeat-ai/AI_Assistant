"use client";

import { useEffect, useRef, useState } from "react";
import { formatCost } from "@/lib/format";
import { PURPOSE_NAMES } from "@/lib/menu/rules";
import type { MenuItem } from "@/lib/orders/store";
import { input, primary, secondary } from "./forms";

export type Picked = { quantity: number; instructions: string; optionIds: string[] };

/** The options of one item: spice, add-ons, removals, special instructions and how many. */
export default function ItemDialog({ item, start, onSave, onClose }: { item: MenuItem; start?: Picked; onSave: (picked: Picked) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [quantity, setQuantity] = useState(start?.quantity ?? 1);
  const [instructions, setInstructions] = useState(start?.instructions ?? "");
  const [chosen, setChosen] = useState<string[]>(start?.optionIds ?? []);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const toggle = (groupId: string, optionId: string, multiple: boolean) => {
    const group = item.groups.find((g) => g.id === groupId)!;
    const mine = group.choices.map((c) => c.id);
    setChosen((now) => {
      const has = now.includes(optionId);
      if (multiple) return has ? now.filter((id) => id !== optionId) : [...now, optionId];
      // One at a time. Pressing the chosen one again clears it, unless it is required.
      const rest = now.filter((id) => !mine.includes(id));
      return has && !group.required ? rest : [...rest, optionId];
    });
  };

  const extra = item.groups.flatMap((g) => g.choices).filter((c) => chosen.includes(c.id)).reduce((s, c) => s + c.price, 0);
  const missing = item.groups.filter((g) => g.required && !g.choices.some((c) => chosen.includes(c.id)));

  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-[min(34rem,calc(100vw-1.5rem))] rounded-2xl p-0 backdrop:bg-black/50">
      <form
        method="dialog"
        className="flex max-h-[90dvh] flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          if (missing.length) return;
          onSave({ quantity, instructions: instructions.trim(), optionIds: chosen });
        }}
      >
        <div className="flex items-baseline justify-between gap-4 border-b border-line px-5 py-4">
          <h2 className="text-xl font-extrabold">{item.name}</h2>
          <p className="font-bold">{formatCost(item.price)}</p>
        </div>
        <div className="space-y-5 overflow-y-auto px-5 py-4">
          {item.groups.map((g) => (
            <fieldset key={g.id}>
              <legend className="mb-2 font-bold">
                {g.name}{" "}
                <span className="text-sm font-normal text-muted">
                  {PURPOSE_NAMES[g.purpose]} • {g.multiple ? "choose any" : "choose one"} • {g.required ? "required" : "optional"}
                </span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {g.choices.map((c) => {
                  const on = chosen.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={c.short && !on}
                      aria-pressed={on}
                      onClick={() => toggle(g.id, c.id, g.multiple)}
                      className={`min-h-12 cursor-pointer rounded-xl border-2 px-4 py-2 text-left font-bold disabled:cursor-not-allowed disabled:opacity-45 ${on ? "border-brand bg-brand text-white" : "border-line bg-white"}`}
                    >
                      {on ? "✓ " : ""}
                      {g.purpose === "removal" ? `No ${c.name.replace(/^no\s+/i, "")}` : c.name}
                      {c.price > 0 && <span className="ml-1 font-normal">+ {formatCost(c.price)}</span>}
                      {c.short && <span className="block text-xs font-normal">Out of stock</span>}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
          <label className="block">
            <span className="mb-1 block font-bold">Special instructions</span>
            <textarea className={input} rows={2} maxLength={200} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="e.g. Cut in half, allergy to nuts" />
          </label>
          <div className="flex items-center gap-3">
            <span className="font-bold">Quantity</span>
            <button type="button" aria-label="One less" disabled={quantity <= 1} onClick={() => setQuantity(quantity - 1)} className="size-12 cursor-pointer rounded-xl border-2 border-line text-2xl font-bold disabled:opacity-40">
              −
            </button>
            <output className="w-10 text-center text-2xl font-extrabold" aria-live="polite">
              {quantity}
            </output>
            <button type="button" aria-label="One more" disabled={quantity >= 99} onClick={() => setQuantity(quantity + 1)} className="size-12 cursor-pointer rounded-xl border-2 border-line text-2xl font-bold disabled:opacity-40">
              +
            </button>
          </div>
        </div>
        <div className="space-y-2 border-t border-line px-5 py-4">
          {missing.length > 0 && <p className="text-sm font-bold text-danger">Choose {missing.map((g) => g.name).join(", ")} first.</p>}
          <div className="flex gap-3">
            <button type="button" className={secondary} onClick={() => ref.current?.close()}>
              Cancel
            </button>
            <button type="submit" disabled={missing.length > 0} className={`${primary} flex-1`}>
              {start ? "Update" : "Add to order"} • {formatCost((item.price + extra) * quantity)}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
