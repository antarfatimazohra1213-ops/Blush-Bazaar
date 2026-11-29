import { MessageCircle } from "lucide-react";
import { PageHead } from "@/components/shop/page-head";
import { usePageMeta } from "@/lib/format";
import { STORE, waLink } from "@/config";

export default function Contact() {
  usePageMeta("Contact", "Reach Lauren on WhatsApp for questions about game top-up requests.");
  return (
    <>
      <PageHead eyebrow="Contact" title={<>Say <em className="text-primary">hello.</em></>}>
        WhatsApp is the fastest way to reach us, for questions before ordering or about a request you've sent.
      </PageHead>
      <div className="mx-auto max-w-6xl px-5">
        <div className="glow max-w-xl rounded-[2rem] border border-border bg-card p-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-accent">WhatsApp</p>
          <p className="mt-2 font-serif text-5xl" data-testid="text-whatsapp-number">{STORE.whatsappDisplay}</p>
          <p className="mt-2 text-sm text-muted-foreground">+213 652 06 99 02 · Algeria</p>
          <a href={waLink("Hello Lauren, I have a question about a top-up.")} target="_blank" rel="noopener noreferrer" data-testid="link-contact-whatsapp"
            className="mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-foreground"><MessageCircle className="h-4 w-4" /> Open WhatsApp</a>
          <p className="mt-6 text-xs text-muted-foreground">We never ask for passwords or login codes. Lauren is an independent store with no publisher affiliation.</p>
        </div>
      </div>
    </>
  );
}
