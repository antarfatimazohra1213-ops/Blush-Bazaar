import { Minus, Plus } from "lucide-react";
import { STORE } from "@/config";
import { clampQty } from "@/lib/cart";

export function QtyStepper({ value, onChange, label, id }: { value: number; onChange: (n: number) => void; label: string; id: string }) {
  return (
    <div className="inline-flex h-11 items-center rounded-full border border-input bg-card" role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(clampQty(value - 1))} disabled={value <= 1} aria-label="Decrease quantity" data-testid={`button-dec-${id}`}
        className="grid h-11 w-11 place-items-center rounded-full transition hover:bg-secondary disabled:opacity-35"><Minus className="h-4 w-4" /></button>
      <input
        type="number" inputMode="numeric" min={1} max={STORE.maxQty} value={value} aria-label={label} data-testid={`input-qty-${id}`}
        onChange={(e) => onChange(clampQty(e.target.value))}
        className="w-10 bg-transparent text-center text-sm font-semibold outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button type="button" onClick={() => onChange(clampQty(value + 1))} disabled={value >= STORE.maxQty} aria-label="Increase quantity" data-testid={`button-inc-${id}`}
        className="grid h-11 w-11 place-items-center rounded-full transition hover:bg-secondary disabled:opacity-35"><Plus className="h-4 w-4" /></button>
    </div>
  );
}
