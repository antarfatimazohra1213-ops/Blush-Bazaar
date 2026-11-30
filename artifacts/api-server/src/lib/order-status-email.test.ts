import assert from "node:assert/strict";
import test from "node:test";
import {
  buildOrderStatusEmail,
  isOrderEmailDeliveryEnabled,
  type OrderEmailEvent,
} from "./order-status-email";

const order = {
  id: "22222222-2222-4222-8222-222222222222",
  reference: "CEL-1234567890ABCDEF1234",
  customerName: "Moonlight",
  customerEmail: "customer@example.com",
  customerLanguage: "en",
  items: [{
    gameSlug: "genshin-impact",
    gameName: "Genshin Impact",
    gameNameAr: "جينشن إمباكت",
    itemLabel: "Blessing",
    itemLabelAr: "بركة القمر",
    quantity: 2,
    playerId: "712345678",
    server: "Europe",
    platform: null,
    unitDzd: 1000,
    lineTotalDzd: 2000,
  }],
  requestedTotalDzd: 2000,
  paymentMethod: "binance",
  updatedAt: new Date("2026-11-30T12:00:00.000Z"),
};

const events: OrderEmailEvent[] = ["accepted", "completed"];
for (const event of events) {
  test(`${event} email includes all order details in English`, () => {
    const email = buildOrderStatusEmail(order, event, "orders@example.com");
    assert.equal(email.to, "customer@example.com");
    for (const value of [
      "Moonlight",
      "CEL-1234567890ABCDEF1234",
      "Genshin Impact",
      "Blessing",
      "712345678",
      "Europe",
      "Binance",
      "2,000 DZD",
      event === "accepted" ? "Accepted" : "Completed",
    ]) {
      assert.ok(email.text.includes(value), `plain-text email includes ${value}`);
      assert.ok(email.html.includes(value), `HTML email includes ${value}`);
    }
    assert.match(email.html, /#642d43/);
  });

  test(`${event} email uses Arabic language, content, and RTL layout when selected`, () => {
    const email = buildOrderStatusEmail({ ...order, customerLanguage: "ar" }, event, "orders@example.com");
    assert.match(email.html, /lang="ar" dir="rtl"/);
    assert.ok(email.text.includes("جينشن إمباكت"));
    assert.ok(email.text.includes("بركة القمر"));
    assert.ok(email.text.includes("712345678"));
    assert.ok(email.text.includes(event === "accepted" ? "مقبول" : "مكتمل"));
    assert.ok(email.html.includes("مرحبًا Moonlight"));
  });
}

test("order-controlled content is escaped in the HTML email", () => {
  const email = buildOrderStatusEmail({
    ...order,
    customerName: "<img src=x>",
    items: [{ ...order.items[0]!, gameName: "<script>alert(1)</script>" }],
  }, "completed", "orders@example.com");
  assert.ok(email.html.includes("&lt;script&gt;"));
  assert.ok(!email.html.includes("<script>"));
});

test("email delivery stays disabled without explicit enablement and a valid sender", () => {
  const beforeEnabled = process.env.RESEND_EMAIL_NOTIFICATIONS_ENABLED;
  const beforeFrom = process.env.RESEND_FROM_EMAIL;
  try {
    delete process.env.RESEND_EMAIL_NOTIFICATIONS_ENABLED;
    delete process.env.RESEND_FROM_EMAIL;
    assert.equal(isOrderEmailDeliveryEnabled(), false);
    process.env.RESEND_EMAIL_NOTIFICATIONS_ENABLED = "true";
    assert.equal(isOrderEmailDeliveryEnabled(), false);
    process.env.RESEND_FROM_EMAIL = "orders@example.com";
    assert.equal(isOrderEmailDeliveryEnabled(), true);
  } finally {
    if (beforeEnabled === undefined) delete process.env.RESEND_EMAIL_NOTIFICATIONS_ENABLED;
    else process.env.RESEND_EMAIL_NOTIFICATIONS_ENABLED = beforeEnabled;
    if (beforeFrom === undefined) delete process.env.RESEND_FROM_EMAIL;
    else process.env.RESEND_FROM_EMAIL = beforeFrom;
  }
});
