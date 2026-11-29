import { Link } from "wouter";
import { usePageMeta } from "@/lib/format";

export default function NotFound() {
  usePageMeta("Page not found", "This page does not exist on Lauren.");
  return (
    <div className="mx-auto max-w-md px-5 py-28 text-center">
      <p className="font-mono text-xs uppercase tracking-[0.4em] text-accent">404</p>
      <h1 className="mt-3 text-6xl italic">Lost in the lobby.</h1>
      <p className="mt-3 text-muted-foreground">This page or game isn't in our catalog.</p>
      <Link href="/games" data-testid="link-404-games" className="mt-8 inline-block rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground">Browse games</Link>
    </div>
  );
}
