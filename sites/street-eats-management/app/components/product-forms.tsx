"use client";

import { cancelSale, copyProduct, setProductActive } from "@/lib/sales/actions";
import { Message, secondary, useForm } from "./forms";

export function ProductActiveForm({ id, name, active }: { id: string; name: string; active: boolean }) {
  const { state, pending, props } = useForm(setProductActive, false);
  return (
    <form
      {...props}
      onSubmit={(e) => {
        if (active && !window.confirm(`Take ${name} off the menu? Past sales are kept and it can be restored.`)) return e.preventDefault();
        props.onSubmit(e);
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!active)} />
      <button type="submit" disabled={pending} className={secondary}>
        {active ? "Remove from menu" : "Restore"}
      </button>
      <Message state={state} />
    </form>
  );
}

export function CopyProductForm({ id, to, toName }: { id: string; to: string; toName: string }) {
  const { state, pending, props } = useForm(copyProduct, false);
  return (
    <form {...props}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="to" value={to} />
      <button type="submit" disabled={pending} className={secondary}>
        Copy to {toName}
      </button>
      <Message state={state} />
    </form>
  );
}

export function CancelSaleForm({ id }: { id: string }) {
  const { state, pending, props } = useForm(cancelSale, false);
  return (
    <form
      {...props}
      onSubmit={(e) => {
        if (!window.confirm(`Cancel sale #${id}? Its ingredients go back into stock.`)) return e.preventDefault();
        props.onSubmit(e);
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className="cursor-pointer text-sm font-bold underline underline-offset-2 disabled:opacity-60">
        Cancel sale
      </button>
      <Message state={state} />
    </form>
  );
}
