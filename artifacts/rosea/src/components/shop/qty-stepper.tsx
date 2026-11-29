import { Minus, Plus } from "lucide-react";
import { STORE } from "@/config";
import { useI18n } from "@/lib/i18n";

export function QtyStepper({ value, onChange, label, id, size = "md" }: { value: number; onChange: (n: number) => void; label: string; id: string; size?: "sm" | "md" }) {
  const { t } = useI18n();
  const b = size === "sm" ? "h-9 w-9" : "h-10 w-10";
  return (
    <div role="group" aria-label={label} className="inline-flex items-center rounded-full border border-border bg-card p-0.5" dir="ltr">
      <button type="button" aria-label={t.game.dec} disabled={value <= 1} onClick={() => onChange(value - 1)} data-testid={`button-dec-${id}`}
        className={`grid ${b} place-items-center rounded-full text-[hsl(var(--wine))] transition hover:bg-secondary disabled:opacity-35`}><Minus className="h-4 w-4" /></button>
      <span className="w-7 text-center text-sm font-bold tabular-nums" aria-live="polite" data-testid={`text-qty-${id}`}>{value}</span>
      <button type="button" aria-label={t.game.inc} disabled={value >= STORE.maxQty} onClick={() => onChange(value + 1)} data-testid={`button-inc-${id}`}
        className={`grid ${b} place-items-center rounded-full text-[hsl(var(--wine))] transition hover:bg-secondary disabled:opacity-35`}><Plus className="h-4 w-4" /></button>
    </div>
  );
}
