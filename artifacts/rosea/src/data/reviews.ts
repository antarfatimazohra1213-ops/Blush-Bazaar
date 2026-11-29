/**
 * SAMPLE REVIEWS — placeholders only. Every card is labelled "not a real customer review".
 * Replace with genuine, permission-granted reviews when available (see CATALOG.md).
 */
export type SampleReview = { id: string; text: string; lang: "en" | "ar" | "fr"; hearts: number };

export const SAMPLE_REVIEWS: SampleReview[] = [
  { id: "s1", lang: "en", hearts: 5, text: "Example text: a short note about a smooth top-up could appear here." },
  { id: "s2", lang: "ar", hearts: 5, text: "نص تجريبي: هنا قد تظهر كلمة قصيرة عن تجربة شحن سهلة." },
  { id: "s3", lang: "en", hearts: 5, text: "Example text: a few words about friendly WhatsApp replies." },
  { id: "s4", lang: "ar", hearts: 5, text: "نص تجريبي: مكان لرأي لطيف عن سرعة الرد." },
  { id: "s5", lang: "en", hearts: 4, text: "Example text: real reviews will replace these cards." },
  { id: "s6", lang: "ar", hearts: 5, text: "نص تجريبي: ستُستبدل هذه البطاقات بآراء حقيقية لاحقًا." },
  { id: "s7", lang: "fr", hearts: 5, text: "Exemple : un court avis sur une recharge simple pourrait apparaître ici." },
  { id: "s8", lang: "fr", hearts: 5, text: "Exemple : quelques mots sur la rapidité des réponses WhatsApp." },
  { id: "s9", lang: "fr", hearts: 4, text: "Exemple : ces cartes seront remplacées par de vrais avis." },
];
