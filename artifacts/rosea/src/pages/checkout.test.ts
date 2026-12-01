import assert from "node:assert/strict";
import test from "node:test";
import { GAMES } from "@/data/catalog";
import { ar, en } from "@/lib/dict";
import { amountLabel, normalizeDzPhone } from "@/lib/format";
import { isPlayerIdValid } from "@/lib/player-id-validation";
import { buildCustomerOrderInput } from "@/lib/order-request";
import type { Lang } from "@/lib/i18n";
import { persistCartLines, removeCartLines, type CartLine, type ResolvedLine } from "@/lib/cart";
import {
  buildMessage,
  checkoutCartSignature,
  copyCheckoutMessage,
  createTemporaryOrderReference,
  createCheckoutCopyFeedback,
  createCheckoutEditHandler,
  invalidateCheckoutForCartChange,
  prepareCheckout,
  validateReceiptFile,
} from "./checkout";

const game = GAMES.find((candidate) => candidate.slug === "genshin-impact");
assert.ok(game, "Genshin Impact must exist in the catalog");
const pkg = game.packages[0];
assert.ok(pkg, "Genshin Impact must have a package");

const lines: ResolvedLine[] = [{
  key: `${game.slug}::${pkg.id}`,
  game,
  pkg,
  qty: 1,
  unit: null,
  lineTotal: null,
}];
const account = { name: "Moonlight", phone: "0551 23 45 67", email: "", note: "", paymentTime: "12:34" };
const totals = { known: 0, unpriced: 1, total: null };
const checkoutAcct = (id = "712345678") => ({
  [lines[0]!.key]: { id, server: "Europe", platform: "" },
});

const digitCases = [
  { name: "Arabic-Indic", input: "٧١٢٣٤٥٦٧٨" },
  { name: "Eastern Arabic-Indic", input: "۷۱۲۳۴۵۶۷۸" },
];

test("order success removes submitted packages while preserving unsubmitted cart lines", () => {
  const cart: CartLine[] = [
    { game: "genshin-impact", pkg: "blessing", qty: 2 },
    { game: "zenless-zone-zero", pkg: "monochrome", qty: 1 },
    { game: "pubg-mobile", pkg: "uc-small", qty: 3 },
  ];
  const remaining = removeCartLines(cart, ["genshin-impact::blessing", "pubg-mobile::uc-small"]);
  assert.deepEqual(remaining, [{ game: "zenless-zone-zero", pkg: "monochrome", qty: 1 }]);
  assert.deepEqual(cart, [
    { game: "genshin-impact", pkg: "blessing", qty: 2 },
    { game: "zenless-zone-zero", pkg: "monochrome", qty: 1 },
    { game: "pubg-mobile", pkg: "uc-small", qty: 3 },
  ], "cart state before the order remains unchanged");
  let stored = "";
  persistCartLines(remaining, { setItem: (_key, value) => { stored = value; } });
  assert.deepEqual(JSON.parse(stored), remaining, "the reduced cart is persisted for refresh");
});

for (const { name, input } of digitCases) {
  test(`checkout order message normalizes ${name} player IDs`, () => {
    assert.equal(isPlayerIdValid(game.slug, input), true);

    const message = buildMessage(
      lines,
      account,
      { [lines[0]!.key]: { id: input, server: "Europe", platform: "" } },
      totals,
      en,
      "en" satisfies Lang,
    );

    assert.match(message, /1\. Genshin Impact/);
    assert.match(message, /UID: 712345678/);
    assert.match(message, /Server: Europe/);
    assert.doesNotMatch(message, /[٠-٩۰-۹]/);
  });
}

const phoneDigitCases = [
  { name: "Arabic-Indic", input: "٠٥٥١٢٣٤٥٦٧" },
  { name: "Eastern Arabic-Indic", input: "۰۵۵۱۲۳۴۵۶۷" },
];
const languageCases = [
  { name: "English", lang: "en" as const, dictionary: en },
  { name: "Arabic", lang: "ar" as const, dictionary: ar },
];

for (const { name, input } of phoneDigitCases) {
  for (const { name: language, lang, dictionary } of languageCases) {
    test(`checkout accepts ${name} phone numbers in ${language} and prepares an ASCII phone number`, () => {
      assert.equal(normalizeDzPhone(input), "0551234567");

      const result = prepareCheckout(
        { ...account, phone: input },
        lines,
        checkoutAcct(),
        totals,
        dictionary,
        lang,
        "baridimob",
      );

      assert.deepEqual(result.errors, {});
      assert.ok(result.message?.includes(`${dictionary.checkout.msg.phone}: 0551234567`));
      assert.ok(result.message?.includes(`${dictionary.checkout.msg.channel}: ${dictionary.checkout.msg.websiteChannel}`));
      assert.doesNotMatch(result.message ?? "", /[٠-٩۰-۹]/);
    });
  }
}

const secretCases = [
  { field: "id", input: "password: hunter2", language: "en", dictionary: en },
  { field: "id", input: "OTP: 123456", language: "en", dictionary: en },
  { field: "id", input: "كلمة المرور: secret", language: "ar", dictionary: ar },
  { field: "id", input: "رمز التحقق: 123456", language: "ar", dictionary: ar },
  { field: "note", input: "passcode: 1234", language: "en", dictionary: en },
  { field: "note", input: "token: abc123", language: "en", dictionary: en },
  { field: "note", input: "mot de passe: secret", language: "en", dictionary: en },
  { field: "note", input: "رمز التحقق: 123456", language: "ar", dictionary: ar },
] as const;

for (const { field, input, language, dictionary } of secretCases) {
  test(`checkout blocks secret-like ${field} text (${language}: ${input.split(":")[0]}) before order submission`, () => {
    const fields = {
      ...account,
      ...(field === "note" ? { note: input } : {}),
    };
    const result = prepareCheckout(
      fields,
      lines,
      checkoutAcct(field === "id" ? input : undefined),
      totals,
      dictionary,
      language satisfies Lang,
      "binance",
    );

    assert.ok(result.errors[field === "id" ? "id-0" : "note"]);
    assert.equal(result.message, undefined);
  });
}

test("website-only order message includes the selected payment method and payment time", () => {
  const result = prepareCheckout(
    account,
    lines,
    checkoutAcct(),
    totals,
    en,
    "en",
    "ccp",
  );

  assert.deepEqual(result.errors, {});
  assert.ok(result.message);
  assert.match(result.message!, /Payment Method: CCP/);
  assert.match(result.message!, /Payment time: 12:34/);
  assert.match(result.message!, /Submission channel: Celestia website/);
});

test("phone number is optional, but invalid entered phone numbers are rejected", () => {
  const noPhone = prepareCheckout(
    { ...account, phone: "" },
    lines,
    checkoutAcct(),
    totals,
    en,
    "en",
    "baridimob",
  );
  assert.deepEqual(noPhone.errors, {});
  assert.doesNotMatch(noPhone.message ?? "", /Phone:/);
  assert.match(noPhone.message ?? "", /Name: Moonlight/);

  const invalidPhone = prepareCheckout(
    { ...account, phone: "123" },
    lines,
    checkoutAcct(),
    totals,
    en,
    "en",
    "baridimob",
  );
  assert.equal(invalidPhone.errors.phone, en.checkout.errPhone);
});

test("order message includes the Order ID, complete line pricing, status, and customer details", () => {
  const message = buildMessage(
    lines,
    account,
    checkoutAcct(),
    totals,
    en,
    "en",
    "CEL-0123456789ABCDEF1234",
    "binance",
  );

  assert.match(message, /^Hello Celestia, I would like to request this top-up order:\n\nOrder ID: CEL-0123456789ABCDEF1234/m);
  assert.match(message, /1\. Genshin Impact —/);
  assert.match(message, /Quantity: 1 \| Unit price: Price on request \| Line total: Price on request/);
  assert.match(message, /UID: 712345678/);
  assert.match(message, /Server: Europe/);
  assert.match(message, /Payment Method: Binance/);
  assert.match(message, /Payment time: 12:34/);
  assert.match(message, /Total: To be confirmed/);
  assert.match(message, /Status: Pending — awaiting confirmation\./);
  assert.match(message, /Customer Information:\nName: Moonlight\nPhone: 0551234567/);
  assert.doesNotMatch(message, /trackingToken|X-Order-Access-Token/);
});

test("Arabic order message localizes the order ID, game, status, and entered account name", () => {
  const message = buildMessage(
    lines,
    { ...account, name: "قمر" },
    checkoutAcct(),
    totals,
    ar,
    "ar",
    "CEL-0123456789ABCDEF1234",
    "ccp",
  );

  assert.match(message, /رقم الطلب: CEL-0123456789ABCDEF1234/);
  assert.ok(message.includes(`${game.nameAr ?? game.name} —`));
  assert.match(message, /UID: 712345678/);
  assert.match(message, /طريقة الدفع: CCP/);
  assert.match(message, /وقت الدفع: 12:34/);
  assert.match(message, /قناة الإرسال: موقع سيليستيا/);
  assert.match(message, /حالة الطلب: بانتظار التأكيد\./);
  assert.match(message, /بيانات العميل:\nالاسم: قمر\nرقم الهاتف: 0551234567/);
  assert.match(message, /المجموع: سيُؤكَّد لاحقًا/);
});

test("copy action preserves the entire payment-aware message in English and Arabic", async () => {
  for (const { lang, dictionary, method } of [
    { lang: "en" as const, dictionary: en, method: "baridimob" as const },
    { lang: "ar" as const, dictionary: ar, method: "binance" as const },
  ]) {
    const message = buildMessage(
      lines,
      account,
      checkoutAcct(),
      totals,
      dictionary,
      lang,
      "CEL-0123456789ABCDEF1234",
      method,
    );
    let clipboard = "";
    const result = await copyCheckoutMessage(message, async (value) => { clipboard = value; });

    assert.equal(result, "ok");
    assert.equal(clipboard, message);
    assert.ok(clipboard.includes(dictionary.checkout.paymentOptions[method]));
    assert.ok(clipboard.includes(`${dictionary.checkout.msg.paymentTime}: 12:34`));
    assert.equal(
      dictionary.checkout.copySuccess,
      lang === "ar" ? "تم نسخ رسالة الطلب بنجاح!" : "Order message copied successfully!",
    );
  }
});

test("game Player ID and required server stay required when phone is empty", () => {
  const result = prepareCheckout(
    { name: "Moonlight", phone: "", note: "", paymentTime: "12:34" },
    lines,
    {},
    totals,
    en,
    "en",
    "baridimob",
  );
  assert.ok(result.errors["id-0"]);
  assert.ok(result.errors["server-0"]);
});

test("payment method is required before an order can be prepared", () => {
  const missing = prepareCheckout(account, lines, checkoutAcct(), totals, en, "en");
  assert.equal(missing.errors.paymentMethod, en.checkout.errPaymentMethod);
  assert.equal(missing.message, undefined);
  for (const method of ["baridimob", "ccp", "binance"] as const) {
    const selected = prepareCheckout(account, lines, checkoutAcct(), totals, en, "en", method);
    assert.deepEqual(selected.errors, {});
    assert.ok(selected.message?.includes(`Payment Method: ${en.checkout.paymentOptions[method]}`));
  }
});

test("order API payload saves the entered account name and permits an empty phone", () => {
  const payload = buildCustomerOrderInput(
    { name: "  Moonlight  ", phone: "", email: "buyer@example.com", note: "", paymentTime: "12:34" },
    lines,
    checkoutAcct(),
    totals,
    "en",
    "binance",
  );
  assert.equal(payload.customerName, "Moonlight");
  assert.equal(payload.customerPhone, "");
  assert.equal(payload.customerEmail, "buyer@example.com");
  assert.equal(payload.customerLanguage, "en");
  assert.equal(payload.paymentMethod, "binance");
  assert.equal(payload.paymentTime, "12:34");
  assert.equal(payload.items[0]?.playerId, "712345678");
  assert.equal(payload.items[0]?.server, "Europe");
  assert.equal(payload.items[0]?.gameName, game.name);
  assert.equal(payload.items[0]?.gameNameAr, game.nameAr ?? game.name);
  assert.equal(payload.items[0]?.itemLabelAr, amountLabel(game, pkg, "ar"));
  const withoutEmail = buildCustomerOrderInput(
    { name: "Moonlight", phone: "", email: "", note: "", paymentTime: "12:34" },
    lines,
    checkoutAcct(),
    totals,
    "en",
    "binance",
  );
  assert.equal(withoutEmail.customerEmail, undefined, "email remains optional in the order API payload");
  assert.equal(withoutEmail.customerLanguage, "en");
  const arabicPayload = buildCustomerOrderInput(
    { name: "Moonlight", phone: "", email: "", note: "", paymentTime: "12:34" },
    lines,
    checkoutAcct(),
    totals,
    "ar",
    "binance",
  );
  assert.equal(arabicPayload.customerLanguage, "ar");
});

test("email is optional, validated when provided, and included in the order message", () => {
  const omitted = prepareCheckout(
    { ...account, email: "" },
    lines,
    checkoutAcct(),
    totals,
    en,
    "en",
    "binance",
  );
  assert.deepEqual(omitted.errors, {}, "customers can submit without entering an email address");

  const invalid = prepareCheckout(
    { ...account, email: "not-an-email" },
    lines,
    checkoutAcct(),
    totals,
    en,
    "en",
    "binance",
  );
  assert.equal(invalid.errors.email, en.checkout.errEmail);

  const valid = prepareCheckout(
    { ...account, email: "buyer@example.com" },
    lines,
    checkoutAcct(),
    totals,
    en,
    "en",
    "binance",
  );
  assert.equal(valid.errors.email, undefined);
  assert.match(valid.message ?? "", /Email: buyer@example\.com/);
});

test("payment time is required and validated in local 24-hour format", () => {
  const missing = prepareCheckout({ ...account, paymentTime: "" }, lines, checkoutAcct(), totals, en, "en", "ccp");
  assert.equal(missing.errors.paymentTime, en.checkout.errPaymentTime);
  const malformed = prepareCheckout({ ...account, paymentTime: "25:61" }, lines, checkoutAcct(), totals, en, "en", "ccp");
  assert.equal(malformed.errors.paymentTime, en.checkout.errPaymentTime);
  const valid = prepareCheckout(account, lines, checkoutAcct(), totals, en, "en", "ccp");
  assert.equal(valid.errors.paymentTime, undefined);
});

test("the in-game account name is required and included in the order message", () => {
  const missing = prepareCheckout(
    { ...account, name: "  " },
    lines,
    checkoutAcct(),
    totals,
    en,
    "en",
    "ccp",
  );
  assert.equal(missing.errors.name, en.checkout.errName);
  assert.equal(missing.message, undefined);

  const secret = prepareCheckout(
    { ...account, name: "password: hunter2" },
    lines,
    checkoutAcct(),
    totals,
    en,
    "en",
    "ccp",
  );
  assert.equal(secret.errors.name, en.checkout.errNameSecret);

  const valid = prepareCheckout(
    { ...account, name: "  Moonlight  " },
    lines,
    checkoutAcct(),
    totals,
    en,
    "en",
    "ccp",
  );
  assert.equal(valid.errors.name, undefined);
  assert.match(valid.message ?? "", /Name: Moonlight/);
});

test("temporary references and receipt validation work before order submission", () => {
  assert.equal(createTemporaryOrderReference(() => 0), "DRAFT-00000000");
  assert.equal(validateReceiptFile({ name: "receipt.pdf", type: "application/pdf", size: 200 }), null);
  assert.equal(validateReceiptFile({ name: "receipt.jpg", type: "image/jpeg", size: 200 }), null);
  assert.equal(validateReceiptFile({ name: "receipt.exe", type: "application/pdf", size: 200 }), "unsupported");
  assert.equal(validateReceiptFile({ name: "receipt.png", type: "image/png", size: 10 * 1024 * 1024 + 1 }), "too_large");
});

test("copy failure shows recovery feedback and retry copies the current order", async () => {
  const copied: string[] = [];
  let copyState: "idle" | "ok" | "err" = "idle";
  let currentMessage = buildMessage(lines, account, checkoutAcct(), totals, en, "en");

  copyState = await copyCheckoutMessage(currentMessage, async () => {
    throw new Error("Clipboard unavailable");
  });

  assert.equal(copyState, "err");
  assert.equal(copyState === "err" ? en.checkout.copyFail : "", en.checkout.copyFail);

  currentMessage = buildMessage(
    lines,
    { ...account, note: "Please confirm this request" },
    checkoutAcct(),
    totals,
    en,
    "en",
  );
  copyState = await copyCheckoutMessage(currentMessage, async (value) => {
    copied.push(value);
  });

  assert.equal(copyState, "ok");
  assert.equal(copyState === "err" ? en.checkout.copyFail : "", "");
  assert.deepEqual(copied, [currentMessage]);
  assert.match(copied[0]!, /Notes: Please confirm this request/);
});

test("a slower earlier copy result cannot replace feedback from the latest attempt", async () => {
  const feedback: Array<"idle" | "ok" | "err"> = [];
  const scheduledResets: Array<() => void> = [];
  const controller = createCheckoutCopyFeedback(
    (result) => feedback.push(result),
    (callback) => { scheduledResets.push(callback); },
  );
  const pendingWrites: Array<{ resolve: () => void; reject: () => void }> = [];
  const writeText = () => new Promise<void>((resolve, reject) => {
    pendingWrites.push({ resolve, reject });
  });

  const earlierAttempt = controller.copy("earlier order", writeText);
  const laterAttempt = controller.copy("latest order", writeText);
  pendingWrites[1]!.reject();
  assert.equal(await laterAttempt, "err");
  pendingWrites[0]!.resolve();
  assert.equal(await earlierAttempt, "ok");

  assert.deepEqual(feedback, ["err"]);
  assert.deepEqual(scheduledResets, []);
});

test("an earlier success timer cannot clear feedback from a newer copy attempt", async () => {
  const feedback: Array<"idle" | "ok" | "err"> = [];
  let currentCopy: "idle" | "ok" | "err" = "idle";
  const scheduledResets: Array<() => void> = [];
  const controller = createCheckoutCopyFeedback(
    (result) => {
      feedback.push(result);
      currentCopy = result;
    },
    (callback) => { scheduledResets.push(callback); },
  );
  const pendingWrites: Array<{ resolve: () => void; reject: () => void }> = [];
  const writeText = () => new Promise<void>((resolve, reject) => {
    pendingWrites.push({ resolve, reject });
  });

  const earlierAttempt = controller.copy("earlier order", writeText);
  pendingWrites[0]!.resolve();
  assert.equal(await earlierAttempt, "ok");
  const laterAttempt = controller.copy("latest order", writeText);
  pendingWrites[1]!.reject();
  assert.equal(await laterAttempt, "err");

  scheduledResets[0]!();
  assert.deepEqual(feedback, ["ok", "err"]);
  assert.equal(currentCopy, "err");
  assert.equal(currentCopy === "err" ? en.checkout.copyFail : "", en.checkout.copyFail);
});

test("editing customer details clears the prepared request and rebuilds it with current values", () => {
  let fields = { ...account };
  let preparedMessage: string | null = buildMessage(lines, fields, checkoutAcct(), totals, en, "en");
  let copyState: "idle" | "ok" = "ok";
  const invalidate = () => { preparedMessage = null; copyState = "idle"; };
  const edits: Array<{ field: keyof typeof fields; value: string; expected: string }> = [
    { field: "name", value: "Lunar", expected: "Name: Lunar" },
    { field: "phone", value: "0551 23 45 68", expected: "Phone: 0551234568" },
    { field: "note", value: "Please confirm the updated request", expected: "Notes: Please confirm the updated request" },
  ];

  for (const { field, value, expected } of edits) {
    const staleMessage = preparedMessage;
    const edit = createCheckoutEditHandler(
      (updated: string) => { fields = { ...fields, [field]: updated }; },
      invalidate,
    );
    edit(value);

    assert.ok(staleMessage, `${field} edit starts with a prepared request`);
    assert.equal(preparedMessage, null, `${field} edit clears the prepared request`);
    assert.equal(copyState, "idle", `${field} edit resets copy feedback`);

    preparedMessage = buildMessage(lines, fields, checkoutAcct(), totals, en, "en");
    assert.ok(preparedMessage.includes(expected), `${field} edit appears in the next request`);
  }
});

test("editing game-account details clears the prepared request and rebuilds it with current values", () => {
  const platformGame = GAMES.find((candidate) => candidate.slug === "marvel-rivals");
  assert.ok(platformGame, "Marvel Rivals must exist in the catalog");
  const platformPackage = platformGame.packages[0];
  assert.ok(platformPackage, "Marvel Rivals must have a package");
  const accountLines: ResolvedLine[] = [{
    key: `${platformGame.slug}::${platformPackage.id}`,
    game: platformGame,
    pkg: platformPackage,
    qty: 1,
    unit: null,
    lineTotal: null,
  }];
  let acct = { [accountLines[0]!.key]: { id: "123456789", server: "11001", platform: "Steam" } };
  const customer = { ...account };
  const accountTotals = { known: 0, unpriced: 1, total: null };
  let preparedMessage: string | null = buildMessage(accountLines, customer, acct, accountTotals, en, "en");
  let copyState: "idle" | "ok" = "ok";
  const invalidate = () => { preparedMessage = null; copyState = "idle"; };
  const edits: Array<{ field: "id" | "server" | "platform"; value: string; expected: string }> = [
    { field: "id", value: "987654321", expected: "UID: 987654321" },
    { field: "server", value: "11001", expected: "Server: 11001" },
    { field: "platform", value: "PlayStation", expected: "Platform: PlayStation" },
  ];

  for (const { field, value, expected } of edits) {
    const staleMessage = preparedMessage;
    const edit = createCheckoutEditHandler(
      (updated: string) => {
        acct = { ...acct, [accountLines[0]!.key]: { ...acct[accountLines[0]!.key]!, [field]: updated } };
      },
      invalidate,
    );
    edit(value);

    assert.ok(staleMessage, `${field} edit starts with a prepared request`);
    assert.equal(preparedMessage, null, `${field} edit clears the prepared request`);
    assert.equal(copyState, "idle", `${field} edit resets copy feedback`);

    preparedMessage = buildMessage(accountLines, customer, acct, accountTotals, en, "en");
    assert.ok(preparedMessage.includes(expected), `${field} edit appears in the next request`);
  }
});

test("changing quantity clears stale checkout feedback and prepares the latest totals", () => {
  const pricedLine: ResolvedLine = {
    ...lines[0]!,
    qty: 1,
    unit: 250,
    lineTotal: 250,
  };
  const updatedLine = { ...pricedLine, qty: 3, lineTotal: 750 };
  const oldSignature = checkoutCartSignature([pricedLine], "en");
  const updatedSignature = checkoutCartSignature([updatedLine], "en");
  let preparedMessage: string | null = buildMessage(
    [pricedLine],
    account,
    checkoutAcct(),
    { known: 250, unpriced: 0, total: 250 },
    en,
    "en",
  );
  let copyState: "idle" | "ok" = "ok";

  const changed = invalidateCheckoutForCartChange(oldSignature, updatedSignature, () => {
    preparedMessage = null;
    copyState = "idle";
  });

  assert.equal(changed, true);
  assert.equal(preparedMessage, null);
  assert.equal(copyState, "idle");

  preparedMessage = buildMessage(
    [updatedLine],
    account,
    checkoutAcct(),
    { known: 750, unpriced: 0, total: 750 },
    en,
    "en",
  );
  assert.match(preparedMessage, /Genesis Crystals/);
  assert.match(preparedMessage, /Quantity: 3/);
  assert.match(preparedMessage, /Line total: 750 DZD/);
  assert.match(preparedMessage, /Total: 750 DZD/);
});

test("changing checkout language clears the prepared request and prepares it in the new language", () => {
  let currentLang: Lang = "en";
  let currentDictionary = en;
  let preparedMessage: string | null = prepareCheckout(
    account,
    lines,
    checkoutAcct(),
    totals,
    currentDictionary,
    currentLang,
    "binance",
  ).message ?? null;
  let copyState: "idle" | "ok" | "err" = "ok";
  const oldSignature = checkoutCartSignature(lines, currentLang);
  assert.ok(preparedMessage?.includes(en.checkout.msg.hello));

  currentLang = "ar";
  currentDictionary = ar;
  const nextSignature = checkoutCartSignature(lines, currentLang);
  assert.notEqual(oldSignature, nextSignature);
  assert.equal(invalidateCheckoutForCartChange(oldSignature, nextSignature, () => {
    preparedMessage = null;
    copyState = "idle";
  }), true);
  assert.equal(preparedMessage, null);
  assert.equal(copyState, "idle");

  const result = prepareCheckout(
    account,
    lines,
    checkoutAcct(),
    totals,
    currentDictionary,
    currentLang,
    "binance",
  );
  preparedMessage = result.message ?? null;

  assert.deepEqual(result.errors, {});
  assert.ok(preparedMessage?.includes(ar.checkout.msg.hello));
  assert.ok(preparedMessage?.includes(ar.checkout.msg.customerInfo));
  assert.doesNotMatch(preparedMessage ?? "", /Hello Celestia/);
  assert.ok(preparedMessage?.includes(`${ar.checkout.msg.channel}: ${ar.checkout.msg.websiteChannel}`));
});

test("changing package clears stale checkout feedback and prepares the selected package", () => {
  const nextPackage = game.packages[1];
  assert.ok(nextPackage, "Genshin Impact must have a second package");
  const nextLine: ResolvedLine = {
    key: `${game.slug}::${nextPackage.id}`,
    game,
    pkg: nextPackage,
    qty: 2,
    unit: 400,
    lineTotal: 800,
  };
  const previousLine: ResolvedLine = {
    ...lines[0]!,
    unit: 250,
    lineTotal: 250,
  };
  const oldSignature = checkoutCartSignature([previousLine], "en");
  const nextSignature = checkoutCartSignature([nextLine], "en");
  let preparedMessage: string | null = buildMessage(
    [previousLine],
    account,
    { [previousLine.key]: { id: "712345678", server: "Europe", platform: "" } },
    { known: 250, unpriced: 0, total: 250 },
    en,
    "en",
  );
  let copyState: "idle" | "err" = "err";

  assert.notEqual(oldSignature, nextSignature);
  assert.equal(invalidateCheckoutForCartChange(oldSignature, nextSignature, () => {
    preparedMessage = null;
    copyState = "idle";
  }), true);
  assert.equal(preparedMessage, null);
  assert.equal(copyState, "idle");

  preparedMessage = buildMessage(
    [nextLine],
    account,
    { [nextLine.key]: { id: "712345678", server: "Europe", platform: "" } },
    { known: 800, unpriced: 0, total: 800 },
    en,
    "en",
  );
  assert.match(preparedMessage, /Genesis Crystals/);
  assert.match(preparedMessage, /1\. Genshin Impact — 330 Genesis Crystals/);
  assert.match(preparedMessage, /Quantity: 2/);
  assert.match(preparedMessage, /Line total: 800 DZD/);
  assert.match(preparedMessage, /Total: 800 DZD/);
});

test("removing a cart line clears stale checkout feedback and prepares only the remaining lines", () => {
  const secondPackage = game.packages[1];
  assert.ok(secondPackage, "Genshin Impact must have a second package");
  const removedLine: ResolvedLine = {
    ...lines[0]!,
    unit: 250,
    lineTotal: 250,
  };
  const remainingLine: ResolvedLine = {
    key: `${game.slug}::${secondPackage.id}`,
    game,
    pkg: secondPackage,
    qty: 2,
    unit: 400,
    lineTotal: 800,
  };
  const oldLines = [removedLine, remainingLine];
  const nextLines = [remainingLine];
  const oldTotals = { known: 1050, unpriced: 0, total: 1050 };
  const nextTotals = { known: 800, unpriced: 0, total: 800 };
  const accountDetails = {
    [removedLine.key]: { id: "712345678", server: "Europe", platform: "" },
    [remainingLine.key]: { id: "712345678", server: "Europe", platform: "" },
  };
  const oldSignature = checkoutCartSignature(oldLines, "en");
  const nextSignature = checkoutCartSignature(nextLines, "en");
  let preparedMessage: string | null = buildMessage(oldLines, account, accountDetails, oldTotals, en, "en");
  let copyState: "idle" | "ok" | "err" = "ok";

  assert.notEqual(oldSignature, nextSignature);
  assert.equal(invalidateCheckoutForCartChange(oldSignature, nextSignature, () => {
    preparedMessage = null;
    copyState = "idle";
  }), true);
  assert.equal(preparedMessage, null);
  assert.equal(copyState, "idle");

  preparedMessage = buildMessage(nextLines, account, accountDetails, nextTotals, en, "en");
  assert.match(preparedMessage, /1\. Genshin Impact — 330 Genesis Crystals/);
  assert.match(preparedMessage, /Quantity: 2/);
  assert.match(preparedMessage, /Line total: 800 DZD/);
  assert.match(preparedMessage, /Total: 800 DZD/);
  assert.doesNotMatch(preparedMessage, /60 Genesis Crystals/);
  assert.doesNotMatch(preparedMessage, /Line total: 250 DZD/);
});
