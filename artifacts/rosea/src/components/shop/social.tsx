import { SiFacebook, SiInstagram, SiWhatsapp } from "react-icons/si";
import { SOCIAL, STORE, waLink } from "@/config";
import { useI18n } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";

type Item = { key: "whatsapp" | "instagram" | "facebook"; Icon: typeof SiWhatsapp; url: string | null; sub?: string };

export function useSocialItems(): Item[] {
  return [
    { key: "whatsapp", Icon: SiWhatsapp, url: waLink(), sub: STORE.whatsappDisplay },
    { key: "instagram", Icon: SiInstagram, url: SOCIAL.instagram },
    { key: "facebook", Icon: SiFacebook, url: SOCIAL.facebook },
  ];
}

/** Round icon buttons; unconfigured links show a localized "coming soon" toast. */
export function SocialIcons({ className = "" }: { className?: string }) {
  const items = useSocialItems();
  const { t } = useI18n();
  const { toast } = useToast();
  const cls = "grid h-11 w-11 place-items-center rounded-full border border-border bg-card text-[hsl(var(--wine))] transition hover:-translate-y-0.5 hover:bg-secondary";
  return (
    <div className={`flex gap-2 ${className}`}>
      {items.map(({ key, Icon, url }) => url ? (
        <a key={key} href={url} target="_blank" rel="noopener noreferrer" aria-label={t.contact[key]} className={cls} data-testid={`link-social-${key}`}><Icon className="h-4 w-4" /></a>
      ) : (
        <button key={key} type="button" aria-label={`${t.contact[key]} — ${t.contact.soon}`} className={`${cls} opacity-70`} data-testid={`button-social-${key}`}
          onClick={() => toast({ title: t.contact.soonToast, description: t.contact.soonToastDesc })}><Icon className="h-4 w-4" /></button>
      ))}
    </div>
  );
}

/** Larger cards used on home + contact. */
export function SocialCards() {
  const items = useSocialItems();
  const { t } = useI18n();
  const { toast } = useToast();
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {items.map(({ key, Icon, url, sub }) => {
        const inner = (
          <>
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-secondary text-[hsl(var(--wine))]"><Icon className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1 text-start">
              <span className="block font-bold text-[hsl(var(--wine))]">{t.contact[key]}</span>
              <span className="block truncate text-xs text-muted-foreground">{url ? (sub ? <bdi dir="ltr">{sub}</bdi> : t.contact.open) : t.contact.soon}</span>
            </span>
          </>
        );
        const cls = "soft-card flex items-center gap-3 rounded-[1.4rem] p-4 transition hover:-translate-y-0.5";
        return url ? (
          <a key={key} href={url} target="_blank" rel="noopener noreferrer" className={cls} data-testid={`link-social-card-${key}`}>{inner}</a>
        ) : (
          <button key={key} type="button" className={`${cls} w-full`} data-testid={`button-social-card-${key}`}
            onClick={() => toast({ title: t.contact.soonToast, description: t.contact.soonToastDesc })}>{inner}</button>
        );
      })}
    </div>
  );
}
