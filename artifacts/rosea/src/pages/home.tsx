import { Link } from "wouter";
import { ArrowRight, MessageCircle, ShieldCheck, ListChecks, Gamepad2 } from "lucide-react";
import { GAMES } from "@/data/catalog";
import { GameCard } from "@/components/shop/game-card";
import { usePageMeta } from "@/lib/format";
import { img, waLink } from "@/config";

const STEPS = [
  { icon: Gamepad2, title: "Choose your game", body: "Pick a package and quantity. Prices are shown when listed, otherwise marked Price on request." },
  { icon: ListChecks, title: "Add your account details", body: "At checkout, add the player ID and server for each item. Never a password." },
  { icon: MessageCircle, title: "Confirm on WhatsApp", body: "Your request opens as a WhatsApp message. You press Send; we confirm availability and price before anything happens." },
];

export default function Home() {
  usePageMeta("Gaming top-ups in Algeria", "Lauren is an independent Algerian store for top-up requests: Diamonds, Genesis Crystals, Oneiric Shards, Lunites, Aurum, UC and Robux. Confirm on WhatsApp.");
  return (
    <>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <img src={img("hero.jpg")} alt="" className="h-full w-full object-cover object-right opacity-70" />
          <div className="absolute inset-0 bg-gradient-to-r from-background via-background/80 to-background/10" />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-transparent" />
        </div>
        <div className="mx-auto max-w-6xl px-5 pb-20 pt-16 md:pb-32 md:pt-28">
          <p className="rise font-mono text-[11px] uppercase tracking-[0.4em] text-accent">Digital top-ups · Algeria</p>
          <h1 className="rise mt-5 max-w-3xl text-[3.4rem] leading-[0.92] sm:text-7xl md:text-[6.5rem]" style={{ animationDelay: "80ms" }}>
            Your next pull,<br /><em className="text-sheen">handled with care.</em>
          </h1>
          <p className="rise mt-6 max-w-md text-base text-muted-foreground md:text-lg" style={{ animationDelay: "160ms" }}>
            Request Diamonds, Crystals, Shards, UC and Robux in a few taps. Lauren confirms every detail with you personally on WhatsApp.
          </p>
          <div className="rise mt-9 flex flex-wrap gap-3" style={{ animationDelay: "240ms" }}>
            <Link href="/games" data-testid="link-hero-games" className="glow group inline-flex h-14 items-center gap-2 rounded-full bg-primary px-7 font-semibold text-primary-foreground transition hover:-translate-y-0.5">
              Browse games <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
            </Link>
            <a href={waLink()} target="_blank" rel="noopener noreferrer" data-testid="link-hero-whatsapp" className="inline-flex h-14 items-center gap-2 rounded-full border border-border bg-card/60 px-7 font-semibold backdrop-blur transition hover:border-primary/50">
              <MessageCircle className="h-4 w-4" /> Ask a question
            </a>
          </div>
        </div>
      </section>

      <div className="overflow-hidden border-y border-border/70 bg-card/40 py-4" aria-hidden="true">
        <div className="marquee flex w-max gap-10 whitespace-nowrap font-serif text-2xl italic text-foreground/60">
          {[...GAMES, ...GAMES].map((g, i) => <span key={i} className="flex items-center gap-10">{g.name}<span className="h-1.5 w-1.5 rotate-45 bg-primary" /></span>)}
        </div>
      </div>

      <section className="mx-auto max-w-6xl px-5 pt-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.35em] text-accent">The library</p>
            <h2 className="mt-2 text-5xl md:text-6xl">Seven worlds, <em className="text-primary">one inbox.</em></h2>
          </div>
          <Link href="/games" data-testid="link-all-games" className="text-sm font-semibold text-primary hover:underline">See all games</Link>
        </div>
        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {GAMES.map((g, i) => (
            <div key={g.slug} className={i === 0 ? "sm:col-span-2 lg:row-span-1" : ""}><GameCard game={g} index={i} /></div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-24">
        <div className="grid gap-10 rounded-[2rem] border border-border bg-card/60 p-8 md:grid-cols-[0.9fr_1.1fr] md:p-12">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.35em] text-accent">How it works</p>
            <h2 className="mt-2 text-5xl leading-none">Three calm steps.</h2>
            <p className="mt-4 max-w-sm text-muted-foreground">No accounts, no online payment on this site. Just a clear request, then a real conversation.</p>
          </div>
          <ol className="space-y-6">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-5">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-primary/30 bg-primary/10 text-primary"><s.icon className="h-5 w-5" /></span>
                <div><p className="font-mono text-[10px] text-muted-foreground">0{i + 1}</p><h3 className="text-2xl">{s.title}</h3><p className="mt-1 text-sm text-muted-foreground">{s.body}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-24">
        <div className="relative overflow-hidden rounded-[2rem] border border-accent/25 bg-gradient-to-br from-[hsl(300_40%_14%)] to-[hsl(262_35%_14%)] p-8 md:p-12">
          <ShieldCheck className="h-8 w-8 text-accent" />
          <h2 className="mt-4 max-w-2xl text-4xl md:text-5xl">We only ever need your player ID.</h2>
          <p className="mt-4 max-w-xl text-muted-foreground">Lauren never asks for passwords, verification codes or login tokens. Prices, availability and the right method for your account are confirmed with you before fulfillment.</p>
          <Link href="/faq" data-testid="link-home-faq" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline">Read the FAQ <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>
    </>
  );
}
