import { useI18n } from "@/lib/i18n";
import { usePageMeta } from "@/lib/format";
import { PageHead } from "@/components/shop/page-head";
import { SocialCards } from "@/components/shop/social";

export default function Contact() {
  const { t } = useI18n();
  usePageMeta(t.meta.contactTitle, t.meta.contactDesc, t.meta.suffix);
  return (
    <>
      <PageHead eyebrow={t.contact.eyebrow} title={t.contact.title}>{t.contact.sub}</PageHead>
      <div className="mx-auto max-w-4xl px-5 pt-8">
        <SocialCards />
        <p className="mt-6 text-xs text-muted-foreground">{t.footer.disclaimer}</p>
      </div>
    </>
  );
}
