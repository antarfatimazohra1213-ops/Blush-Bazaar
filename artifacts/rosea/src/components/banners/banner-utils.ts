import type { Lang } from "@/lib/i18n";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

/** Prefix app-relative /images or /api URLs with the deployment base path. */
export function bannerAssetUrl(url: string): string {
  if (url.startsWith("/") && !url.startsWith("//")) return `${BASE}${url}`;
  return url;
}

export type BannerTarget = { kind: "internal"; href: string } | { kind: "external"; href: string } | null;

export function bannerTarget(destination: string | null | undefined): BannerTarget {
  const d = destination?.trim();
  if (!d) return null;
  if (/[\u0000-\u0020\u007f\\]/.test(d)) return null;
  if (d.startsWith("/") && !d.startsWith("//")) return { kind: "internal", href: d };
  try {
    const u = new URL(d);
    if (u.protocol === "https:" && !u.username && !u.password) return { kind: "external", href: u.toString() };
  } catch { /* invalid */ }
  return null;
}

export const BANNER_TEXT = {
  en: {
    region: "Promotions",
    eyebrow: "Featured at Celestia",
    builtinBody: "Top up safely with your player ID, then follow your order from request to delivery.",
    cta: "Top up now",
    open: "Open",
    slide: (i: number, n: number) => `Slide ${i} of ${n}`,
    goTo: (i: number) => `Show slide ${i}`,
    pause: "Pause slideshow",
    play: "Play slideshow",
    prev: "Previous slide",
    next: "Next slide",
  },
  ar: {
    region: "العروض",
    eyebrow: "مميز في سيليستيا",
    builtinBody: "اشحن بأمان باستخدام معرّف اللاعب، وتابع طلبك من الإرسال حتى التسليم.",
    cta: "اشحن الآن",
    open: "فتح",
    slide: (i: number, n: number) => `الشريحة ${i} من ${n}`,
    goTo: (i: number) => `عرض الشريحة ${i}`,
    pause: "إيقاف العرض مؤقتًا",
    play: "تشغيل العرض",
    prev: "الشريحة السابقة",
    next: "الشريحة التالية",
  },
} satisfies Record<Lang, unknown>;

export const ADMIN_BANNER_TEXT = {
  en: {
    title: "Promotional banners",
    sub: "These rotate on the homepage right after the hero, in the order below.",
    add: "Add banner",
    loading: "Loading banners…",
    loadError: "Banners could not be loaded.",
    retry: "Retry",
    empty: "No banners yet. The homepage carousel stays hidden until one is active.",
    active: "Active",
    inactive: "Hidden",
    builtin: "Built-in artwork",
    up: "Move up",
    down: "Move down",
    edit: "Edit",
    del: "Delete",
    confirmDel: "Delete this banner?",
    confirmYes: "Yes, delete",
    cancel: "Cancel",
    activate: "Show on homepage",
    deactivate: "Hide from homepage",
    newTitle: "New banner",
    editTitle: "Edit banner",
    titleEn: "Title (English)",
    titleAr: "Title (Arabic)",
    destination: "Link (optional)",
    destinationHint: "A page on this site such as /game/genshin-impact, or a full https:// address. Leave empty for no link.",
    destinationBad: "Use a path starting with / or an https:// address.",
    activeLabel: "Show on homepage after saving",
    image: "Banner image",
    imageHint: "JPEG, PNG or WebP, up to 8 MB. A wide image works best (about 2400 × 900 px, roughly 8:3). The full image is always shown without cropping, so keep text and faces anywhere you like.",
    choose: "Choose image",
    replace: "Replace image",
    remove: "Remove new image",
    current: "Current image is kept unless you choose a new one.",
    badType: "Please choose a JPEG, PNG or WebP image.",
    tooBig: "This image is larger than 8 MB.",
    needImage: "An image is required for a new banner.",
    needTitles: "Both titles are required.",
    save: "Save banner",
    saving: "Saving…",
    uploading: "Uploading image…",
    saved: "Banner saved.",
    deleted: "Banner deleted.",
    reordered: "Order saved.",
    updated: "Visibility updated.",
    failed: "Something went wrong. Please try again.",
    noLink: "No link",
    position: (n: number) => `#${n}`,
  },
  ar: {
    title: "لافتات ترويجية",
    sub: "تتناوب هذه اللافتات في الصفحة الرئيسية بعد القسم الأول مباشرة، بالترتيب أدناه.",
    add: "إضافة لافتة",
    loading: "جارٍ تحميل اللافتات…",
    loadError: "تعذّر تحميل اللافتات.",
    retry: "إعادة المحاولة",
    empty: "لا توجد لافتات بعد. يبقى العرض مخفيًا حتى تُفعَّل لافتة واحدة.",
    active: "ظاهرة",
    inactive: "مخفية",
    builtin: "صورة مدمجة",
    up: "تحريك للأعلى",
    down: "تحريك للأسفل",
    edit: "تعديل",
    del: "حذف",
    confirmDel: "حذف هذه اللافتة؟",
    confirmYes: "نعم، احذف",
    cancel: "إلغاء",
    activate: "إظهار في الرئيسية",
    deactivate: "إخفاء من الرئيسية",
    newTitle: "لافتة جديدة",
    editTitle: "تعديل اللافتة",
    titleEn: "العنوان (بالإنجليزية)",
    titleAr: "العنوان (بالعربية)",
    destination: "الرابط (اختياري)",
    destinationHint: "صفحة في هذا الموقع مثل ‎/game/genshin-impact‎ أو عنوان كامل يبدأ بـ https://. اتركه فارغًا بدون رابط.",
    destinationBad: "استخدم مسارًا يبدأ بـ / أو عنوانًا يبدأ بـ https://.",
    activeLabel: "إظهارها في الرئيسية بعد الحفظ",
    image: "صورة اللافتة",
    imageHint: "JPEG أو PNG أو WebP، حتى 8 ميغابايت. الأفضل صورة عريضة (حوالي 2400 × 900 بكسل، بنسبة 8:3 تقريبًا). تُعرض الصورة كاملة دون قص.",
    choose: "اختيار صورة",
    replace: "استبدال الصورة",
    remove: "إزالة الصورة الجديدة",
    current: "تُحفظ الصورة الحالية ما لم تختر صورة جديدة.",
    badType: "يرجى اختيار صورة JPEG أو PNG أو WebP.",
    tooBig: "حجم الصورة أكبر من 8 ميغابايت.",
    needImage: "الصورة مطلوبة للافتة الجديدة.",
    needTitles: "العنوانان مطلوبان.",
    save: "حفظ اللافتة",
    saving: "جارٍ الحفظ…",
    uploading: "جارٍ رفع الصورة…",
    saved: "تم حفظ اللافتة.",
    deleted: "تم حذف اللافتة.",
    reordered: "تم حفظ الترتيب.",
    updated: "تم تحديث الظهور.",
    failed: "حدث خطأ. يرجى المحاولة مرة أخرى.",
    noLink: "بدون رابط",
    position: (n: number) => `#${n}`,
  },
} satisfies Record<Lang, unknown>;
