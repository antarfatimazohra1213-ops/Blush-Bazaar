import { Link } from "wouter";
import { useI18n } from "@/lib/i18n";
import { usePageMeta } from "@/lib/format";
import { Sparkle } from "@/components/shop/logo";

export default function NotFound() {
  const { t } = useI18n();
  usePageMeta(t.meta.notFoundTitle, t.notFound.body, t.meta.suffix);
  return (
    <div className="mx-auto max-w-md px-5 py-24 text-center" data-testid="status-not-found">
      <Sparkle className="twinkle mx-auto h-10 w-10 text-[hsl(var(--primary))]" />
      <p className="mt-4 font-serif text-7xl text-[hsl(var(--wine))]" dir="ltr">404</p>
      <h1 className="mt-3 text-3xl">{t.notFound.title}</h1>
      <p className="mt-2 text-muted-foreground">{t.notFound.body}</p>
      <Link href="/" className="btn-rose mt-8 inline-block rounded-full px-6 py-3 font-bold" data-testid="link-404-home">{t.notFound.home}</Link>
    </div>
  );
}
