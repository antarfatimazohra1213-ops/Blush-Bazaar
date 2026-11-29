import { Link } from "wouter";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { PageHead } from "@/components/shop/page-head";
import { usePageMeta } from "@/lib/format";

const FAQS = [
  { q: "How do I place an order?", a: "Add pieces to your cart, go to checkout and fill in your name, phone and address. We prepare a WhatsApp message with your full order. Your order is only sent when you press Send in WhatsApp." },
  { q: "Is my order confirmed once WhatsApp opens?", a: "Not yet. Once we receive your message, we reply on WhatsApp to confirm availability, the delivery fee and timing. Your order is confirmed only after that conversation." },
  { q: "How much is delivery?", a: "The delivery fee depends on your wilaya and is agreed with you on WhatsApp before anything is confirmed. Prices on the site show the merchandise subtotal only." },
  { q: "How do I pay?", a: "No payment is taken on this website. We agree on the payment method together on WhatsApp when we confirm your order." },
  { q: "Can I choose a phone model or an initial?", a: "Yes. Add a note at checkout (for example your phone model or the letter you want) and we will confirm it with you on WhatsApp." },
  { q: "Is my cart saved?", a: "Your cart is saved on this device's browser so it is still there after a refresh. Your personal details are not stored on the site." },
  { q: "Can I change or cancel my order?", a: "Just message us on WhatsApp as soon as possible and we will do our best to help before the order is prepared." },
];

export default function Faq() {
  usePageMeta("FAQ", "Answers about ordering from Roséa on WhatsApp, delivery fees, payment and your cart.");
  return (
    <>
      <PageHead eyebrow="FAQ" title={<>Good <em className="text-primary">questions</em></>}>Everything about ordering from our little boutique.</PageHead>
      <section className="mx-auto max-w-3xl px-5 pt-4">
        <Accordion type="single" collapsible className="space-y-3">
          {FAQS.map((f, i) => (
            <AccordionItem key={f.q} value={`q${i}`} className="rise rounded-[1.5rem] border-none bg-card px-6" style={{ animationDelay: `${i * 50}ms` }} data-testid={`faq-item-${i}`}>
              <AccordionTrigger className="py-5 text-left font-serif text-lg hover:no-underline">{f.q}</AccordionTrigger>
              <AccordionContent className="pb-5 text-muted-foreground">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
        <p className="mt-10 text-center text-sm text-muted-foreground">Still wondering? <Link href="/contact" className="font-semibold text-primary underline underline-offset-4">Contact us</Link></p>
      </section>
    </>
  );
}
