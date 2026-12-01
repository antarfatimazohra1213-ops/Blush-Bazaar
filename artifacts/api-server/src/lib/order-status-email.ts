import { ReplitConnectors } from "@replit/connectors-sdk";
import type { CustomerOrderLine } from "@workspace/db/schema";

export type OrderEmailEvent = "accepted" | "completed";

export type OrderStatusEmailData = {
  id: string;
  reference: string;
  customerName: string;
  customerEmail: string;
  customerLanguage: string;
  items: CustomerOrderLine[];
  requestedTotalDzd: number | null;
  paymentMethod: string | null;
  updatedAt: Date;
};

type EmailPayload = {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
};

type EmailCopy = {
  subject: string;
  greeting: (name: string) => string;
  intro: string;
  orderId: string;
  game: string;
  package: string;
  quantity: string;
  unitPrice: string;
  lineTotal: string;
  uid: string;
  server: string;
  paymentMethod: string;
  total: string;
  status: string;
  accepted: string;
  completed: string;
  updatedAt: string;
  closing: string;
  signature: string;
  dir: "ltr" | "rtl";
  lang: "en" | "ar";
};

const COPY: Record<"en" | "ar", Record<OrderEmailEvent, EmailCopy>> = {
  en: {
    accepted: {
      subject: "Celestia — Your Top-Up Order Has Been Accepted",
      greeting: (name) => `Hello ${name},`,
      intro: "Your top-up order has been accepted and is ready for fulfillment.",
      orderId: "Order ID",
      game: "Game",
      package: "Package",
      quantity: "Quantity",
      unitPrice: "Unit price",
      lineTotal: "Line total",
      uid: "UID",
      server: "Server",
      paymentMethod: "Payment method",
      total: "Total",
      status: "Status",
      accepted: "Accepted",
      completed: "Completed",
      updatedAt: "Updated",
      closing: "Thank you for choosing Celestia. We’ll keep you informed as your order progresses.",
      signature: "Best regards, Celestia Store",
      dir: "ltr",
      lang: "en",
    },
    completed: {
      subject: "Celestia — Your Top-Up Order Has Been Completed!",
      greeting: (name) => `Hello ${name},`,
      intro: "Your top-up order has been successfully completed!",
      orderId: "Order ID",
      game: "Game",
      package: "Package",
      quantity: "Quantity",
      unitPrice: "Unit price",
      lineTotal: "Line total",
      uid: "UID",
      server: "Server",
      paymentMethod: "Payment method",
      total: "Total",
      status: "Status",
      accepted: "Accepted",
      completed: "Completed",
      updatedAt: "Completion date",
      closing: "Thank you for choosing Celestia! We appreciate your trust and hope to see you again.",
      signature: "Best regards, Celestia Store",
      dir: "ltr",
      lang: "en",
    },
  },
  ar: {
    accepted: {
      subject: "Celestia — تمت الموافقة على طلب الشحن",
      greeting: (name) => `مرحبًا ${name}،`,
      intro: "تمت الموافقة على طلب الشحن وأصبح جاهزًا للتنفيذ.",
      orderId: "رقم الطلب",
      game: "اللعبة",
      package: "الباقة",
      quantity: "الكمية",
      unitPrice: "سعر الوحدة",
      lineTotal: "مجموع السطر",
      uid: "UID",
      server: "السيرفر",
      paymentMethod: "طريقة الدفع",
      total: "المجموع",
      status: "الحالة",
      accepted: "مقبول",
      completed: "مكتمل",
      updatedAt: "آخر تحديث",
      closing: "شكرًا لاختيارك Celestia. سنبقيك على اطلاع عند تقدم طلبك.",
      signature: "مع أطيب التحيات، متجر Celestia",
      dir: "rtl",
      lang: "ar",
    },
    completed: {
      subject: "Celestia — اكتمل طلب الشحن!",
      greeting: (name) => `مرحبًا ${name}،`,
      intro: "اكتمل طلب الشحن بنجاح!",
      orderId: "رقم الطلب",
      game: "اللعبة",
      package: "الباقة",
      quantity: "الكمية",
      unitPrice: "سعر الوحدة",
      lineTotal: "مجموع السطر",
      uid: "UID",
      server: "السيرفر",
      paymentMethod: "طريقة الدفع",
      total: "المجموع",
      status: "الحالة",
      accepted: "مقبول",
      completed: "مكتمل",
      updatedAt: "تاريخ الإكمال",
      closing: "شكرًا لاختيارك Celestia! نقدر ثقتك ونتطلع إلى خدمتك مجددًا.",
      signature: "مع أطيب التحيات، متجر Celestia",
      dir: "rtl",
      lang: "ar",
    },
  },
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  baridimob: "BaridiMob",
  ccp: "CCP",
  binance: "Binance",
};

const escapeHtml = (value: string): string => value
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#39;");

function safeSenderAddress(): string | null {
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  return from && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(from) ? from : null;
}

export function isOrderEmailDeliveryEnabled(): boolean {
  return process.env.RESEND_EMAIL_NOTIFICATIONS_ENABLED === "true" && safeSenderAddress() !== null;
}

function formatDzd(value: number | null, lang: "en" | "ar"): string {
  if (value === null) return lang === "ar" ? "سيُؤكَّد لاحقًا" : "To be confirmed";
  const amount = new Intl.NumberFormat(lang === "ar" ? "ar-DZ" : "en-DZ").format(value);
  return lang === "ar" ? `${amount} د.ج` : `${amount} DZD`;
}

export function buildOrderStatusEmail(
  order: OrderStatusEmailData,
  event: OrderEmailEvent,
  from: string,
): EmailPayload {
  const language = order.customerLanguage === "ar" ? "ar" : "en";
  const copy = COPY[language][event];
  const statusLabel = event === "accepted" ? copy.accepted : copy.completed;
  const paymentMethod = order.paymentMethod
    ? PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod
    : language === "ar" ? "غير مسجلة" : "Not recorded";
  const date = new Intl.DateTimeFormat(language === "ar" ? "ar-DZ" : "en-DZ", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Africa/Algiers",
  }).format(order.updatedAt);
  const items = order.items.map((item) => ({
    game: language === "ar" ? item.gameNameAr ?? item.gameName : item.gameName,
    package: language === "ar" ? item.itemLabelAr ?? item.itemLabel : item.itemLabel,
    uid: item.playerId,
    server: item.server || "—",
    quantity: String(item.quantity),
    unitPrice: item.unitDzd === null
      ? (language === "ar" ? "السعر عند الطلب" : "Price on request")
      : formatDzd(item.unitDzd, language),
    lineTotal: item.lineTotalDzd === null
      ? (language === "ar" ? "السعر عند الطلب" : "Price on request")
      : formatDzd(item.lineTotalDzd, language),
  }));
  const total = formatDzd(order.requestedTotalDzd, language);
  const text = [
    copy.greeting(order.customerName),
    "",
    copy.intro,
    "",
    `${copy.orderId}: ${order.reference}`,
    ...items.flatMap((item) => [
      `${copy.game}: ${item.game}`,
      `${copy.package}: ${item.package} × ${item.quantity}`,
      `${copy.unitPrice}: ${item.unitPrice} | ${copy.lineTotal}: ${item.lineTotal}`,
      `${copy.uid}: ${item.uid}`,
      `${copy.server}: ${item.server}`,
      "",
    ]),
    `${copy.paymentMethod}: ${paymentMethod}`,
    `${copy.total}: ${total}`,
    `${copy.status}: ${statusLabel}`,
    `${copy.updatedAt}: ${date}`,
    "",
    copy.closing,
    "",
    copy.signature,
  ].join("\n");
  const itemMarkup = items.map((item) => `
    <tr><td style="padding:14px 16px;border-bottom:1px solid #f4e4e8">
      <strong style="color:#4e2836">${escapeHtml(item.game)} — ${escapeHtml(item.package)} × ${escapeHtml(item.quantity)}</strong>
      <div style="padding-top:7px;color:#806875;font-size:13px">
        ${escapeHtml(copy.uid)}: ${escapeHtml(item.uid)} · ${escapeHtml(copy.server)}: ${escapeHtml(item.server)}
      </div>
      <div style="padding-top:5px;color:#806875;font-size:13px">
        ${escapeHtml(copy.unitPrice)}: ${escapeHtml(item.unitPrice)} · ${escapeHtml(copy.lineTotal)}: ${escapeHtml(item.lineTotal)}
      </div>
    </td></tr>`).join("");
  const detailRows: Array<[string, string]> = [
    [copy.orderId, order.reference],
    [copy.paymentMethod, paymentMethod],
    [copy.total, total],
    [copy.status, statusLabel],
    [copy.updatedAt, date],
  ];
  const detailMarkup = detailRows.map(([label, value]) => `
    <tr><td style="padding:8px 0;color:#806875;font-size:13px">${escapeHtml(label)}</td>
    <td style="padding:8px 0;color:#4e2836;font-size:14px;font-weight:600;text-align:end">${escapeHtml(value)}</td></tr>`).join("");
  const html = `<!doctype html>
<html lang="${copy.lang}" dir="${copy.dir}">
  <body style="margin:0;background:#fbf6f4;padding:28px 12px;font-family:Arial,Helvetica,sans-serif;color:#4e2836">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:620px;margin:0 auto;background:#fffdfc;border:1px solid #f0dce2;border-radius:20px;overflow:hidden">
      <tr><td style="padding:28px 30px;background:#fbeaf0;border-bottom:1px solid #f0dce2">
        <div style="font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#a74467;font-weight:700">Celestia Store</div>
        <h1 style="margin:12px 0 0;font-size:25px;line-height:1.4;color:#642d43">${escapeHtml(copy.subject.replace(/^Celestia\s*[—-]\s*/i, ""))}</h1>
      </td></tr>
      <tr><td style="padding:28px 30px">
        <p style="margin:0 0 10px;font-size:16px">${escapeHtml(copy.greeting(order.customerName))}</p>
        <p style="margin:0 0 22px;color:#806875;line-height:1.7">${escapeHtml(copy.intro)}</p>
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border:1px solid #f4e4e8;border-radius:14px;overflow:hidden">${itemMarkup}</table>
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin-top:18px">${detailMarkup}</table>
        <p style="margin:24px 0 0;color:#806875;line-height:1.7">${escapeHtml(copy.closing)}</p>
        <p style="margin:20px 0 0;font-weight:700;color:#642d43">${escapeHtml(copy.signature)}</p>
      </td></tr>
    </table>
  </body>
</html>`;

  return { from, to: order.customerEmail, subject: copy.subject, html, text };
}

export async function sendOrderStatusEmail(
  order: OrderStatusEmailData,
  event: OrderEmailEvent,
): Promise<void> {
  const from = safeSenderAddress();
  if (!isOrderEmailDeliveryEnabled() || !from) throw new Error("email_notifications_not_configured");
  const connectors = new ReplitConnectors();
  const response = await connectors.proxy("resend", "/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": `celestia-order-${event}-${order.id}`,
    },
    body: JSON.stringify(buildOrderStatusEmail(order, event, from)),
  });
  if (!response.ok) throw new Error(`resend_http_${response.status}`);
}
