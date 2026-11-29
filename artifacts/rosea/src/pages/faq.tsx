import { Link } from "wouter";
import { PageHead } from "@/components/shop/page-head";
import { usePageMeta } from "@/lib/format";

const QA = [
  ["How does ordering work?", "Choose a game package, add it to your cart, then fill in your name, phone and player ID at checkout. We prepare a WhatsApp message; you press Send and we reply to confirm."],
  ["Why do some packages say Price on request?", "Prices change, so we only show a price once it is set. Otherwise we quote you on WhatsApp before anything is processed. A Price on request item is never free."],
  ["Do you need my password?", "Never. We only need your player ID (or Roblox username) and server or region where it applies. Never share passwords, verification codes or login tokens with anyone."],
  ["Is payment taken on this site?", "No. There is no online payment here. Payment and the final details are agreed with you on WhatsApp."],
  ["Is every package always available?", "Package listings are illustrative and availability can change. For some games, such as Roblox and Love and Deepspace, the method depends on your account and region, so we confirm it with you first."],
  ["Are you an official partner of these games?", "No. Lauren is an independent store and is not affiliated with or endorsed by any game publisher."],
  ["Can I order for several games at once?", "Yes. Each cart line has its own player ID and server field at checkout."],
];

export default function Faq() {
  usePageMeta("FAQ", "Answers about ordering game top-ups with Lauren: pricing, player IDs, availability and WhatsApp confirmation.");
  return (
    <>
      <PageHead eyebrow="FAQ" title={<>Good <em className="text-primary">questions.</em></>} />
      <div className="mx-auto max-w-3xl px-5">
        {QA.map(([q, a], i) => (
          <details key={q} className="group border-b border-border py-5" data-testid={`faq-${i}`}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-serif text-2xl">
              {q}<span className="text-primary transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-3 text-muted-foreground">{a}</p>
          </details>
        ))}
        <p className="mt-10 text-sm text-muted-foreground">Still curious? <Link href="/contact" className="font-semibold text-primary">Contact us</Link>.</p>
      </div>
    </>
  );
}
