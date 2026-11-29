import { Link } from "wouter";
import { usePageMeta } from "@/lib/format";

export default function NotFound() {
  usePageMeta("Page not found", "This page does not exist at Roséa.");
  return (
    <div className="mx-auto max-w-md px-5 py-24 text-center">
      <p className="font-serif text-8xl italic text-primary">404</p>
      <p className="mt-3 text-muted-foreground">This page slipped out of the gift box.</p>
      <Link href="/" className="mt-8 inline-block rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground">Back home</Link>
    </div>
  );
}
