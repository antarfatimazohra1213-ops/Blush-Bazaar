import type { CustomerOrderInput } from "@workspace/api-client-react";
import type { OrderPaymentMethodValue } from "@workspace/api-client-react";
import type { ResolvedLine } from "@/lib/cart";
import type { Lang } from "@/lib/i18n";
import { amountLabel, normalizeDzPhone } from "@/lib/format";
import { normalizePlayerId, normalizeServerValue } from "@/lib/player-id-validation";

type CheckoutFields = { name: string; phone: string; email: string; note: string; paymentTime: string };
type AccountFields = { id: string; server: string; platform: string };
type AccountMap = Record<string, AccountFields>;
export type OrderPaymentMethod = OrderPaymentMethodValue;
export const ORDER_PAYMENT_METHODS: OrderPaymentMethod[] = ["baridimob", "ccp", "binance"];

export function buildCustomerOrderInput(
  fields: CheckoutFields,
  lines: ResolvedLine[],
  accounts: AccountMap,
  totals: { known: number; unpriced: number; total: number | null },
  lang: Lang,
  paymentMethod: OrderPaymentMethod,
): CustomerOrderInput {
  const customerPhone = normalizeDzPhone(fields.phone) ?? "";

  return {
    customerName: fields.name.trim(),
    customerPhone,
    customerEmail: fields.email.trim() || undefined,
    customerLanguage: lang,
    items: lines.map((line) => {
      const account = accounts[line.key] ?? { id: "", server: "", platform: "" };
      const server = line.game.server
        ? line.game.server.kind === "select"
          ? account.server
          : normalizeServerValue(line.game.slug, line.game.server, account.server)
        : null;
      const platform = line.game.platform ? account.platform : null;

      return {
        gameSlug: line.game.slug,
        gameName: line.game.name,
        gameNameAr: line.game.nameAr ?? line.game.name,
        itemLabel: amountLabel(line.game, line.pkg, "en"),
        itemLabelAr: amountLabel(line.game, line.pkg, "ar"),
        quantity: line.qty,
        playerId: normalizePlayerId(line.game.slug, account.id),
        server: server || null,
        platform: platform || null,
        unitDzd: line.unit,
        lineTotalDzd: line.lineTotal,
      };
    }),
    knownSubtotalDzd: totals.known,
    requestedTotalDzd: totals.total,
    unpricedCount: totals.unpriced,
    paymentMethod,
    paymentTime: fields.paymentTime,
    note: fields.note.trim(),
    website: "",
  };
}

export function buildOrderTrackingPath(reference: string, token: string): string {
  return `/order-status/${encodeURIComponent(reference)}#${encodeURIComponent(token)}`;
}

export function buildFacebookMessengerUrl(
  message: string,
  messengerLink: string | null,
): string | null {
  if (!messengerLink) return null;
  const url = new URL(messengerLink);
  if (url.protocol !== "https:" || url.hostname !== "m.me") return null;
  url.searchParams.set("text", message);
  return url.toString();
}
