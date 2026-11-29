import { Plus } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export function FaqList({ limit }: { limit?: number }) {
  const { t } = useI18n();
  const items = limit ? t.faq.items.slice(0, limit) : t.faq.items;
  return (
    <div className="space-y-3">
      {items.map((f, i) => (
        <details key={i} className="soft-card group rounded-[1.4rem] px-5 py-1 open:pb-4" data-testid={`faq-${i}`}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3.5 font-bold text-[hsl(var(--wine))] [&::-webkit-details-marker]:hidden">
            {f.q}
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-secondary transition group-open:rotate-45"><Plus className="h-4 w-4" /></span>
          </summary>
          <p className="text-sm leading-relaxed text-muted-foreground">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
