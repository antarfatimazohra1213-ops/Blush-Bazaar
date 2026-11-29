import { useI18n } from "@/lib/i18n";
import { usePageMeta } from "@/lib/format";
import { PageHead } from "@/components/shop/page-head";
import { FaqList } from "@/components/shop/faq-list";

export default function Faq() {
  const { t } = useI18n();
  usePageMeta(t.meta.faqTitle, t.meta.faqDesc, t.meta.suffix);
  return (
    <>
      <PageHead eyebrow={t.faq.eyebrow} title={t.faq.title} />
      <div className="mx-auto max-w-3xl px-5 pt-8"><FaqList /></div>
    </>
  );
}
