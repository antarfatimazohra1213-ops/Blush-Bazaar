import { Link } from "wouter";
import { MessageCircle } from "lucide-react";
import { PageHead } from "@/components/shop/page-head";
import { STORE, img, waLink } from "@/config";
import { usePageMeta } from "@/lib/format";

export default function Contact() {
  usePageMeta("Contact", "Message Roséa on WhatsApp for questions about products and orders.");
  return (
    <>
      <PageHead eyebrow="Contact" title={<>Say <em className="text-primary">hello</em></>}>We answer every question personally on WhatsApp.</PageHead>
      <section className="mx-auto grid max-w-5xl items-center gap-10 px-5 pt-4 md:grid-cols-2">
        <div className="rise rounded-[2.5rem] bg-primary p-8 text-primary-foreground md:p-12">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] opacity-70">WhatsApp</p>
          <p className="mt-3 font-serif text-4xl md:text-5xl" data-testid="text-whatsapp-number">{STORE.whatsappDisplay}</p>
          <p className="mt-4 text-primary-foreground/80">Questions about a piece, your order or the delivery fee for your wilaya? Write to us anytime.</p>
          <a href={waLink("Hello Roséa, I have a question.")} target="_blank" rel="noopener noreferrer" data-testid="link-contact-whatsapp"
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-[hsl(345_80%_92%)] px-7 py-4 font-semibold text-foreground transition hover:-translate-y-0.5">
            <MessageCircle className="h-5 w-5" /> Open WhatsApp chat
          </a>
          <p className="mt-6 text-sm text-primary-foreground/70">Ready to order? <Link href="/cart" className="underline underline-offset-4">Go to your cart</Link></p>
        </div>
        <div className="rise overflow-hidden rounded-t-[999px] rounded-b-[2.5rem]" style={{ animationDelay: "120ms" }}>
          <img src={img("hero.jpg")} alt="Roséa accessories on rose satin" loading="lazy" className="aspect-[4/5] w-full object-cover" />
        </div>
      </section>
    </>
  );
}
