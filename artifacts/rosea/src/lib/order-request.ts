import type { CustomerOrderInput } from "@workspace/api-client-react";
import type { ResolvedLine } from "@/lib/cart";
import type { Lang } from "@/lib/i18n";
import { amountLabel, normalizeDzPhone } from "@/lib/format";
import { normalizePlayerId, normalizeServerValue } from "@/lib/player-id-validation";

type CheckoutFields = { name: string; phone: string; note: string };
type AccountFields = { id: string; server: string; platform: string };
type AccountMap = Record<string, AccountFields>;

export function buildCustomerOrderInput(
  fields: CheckoutFields,
  lines: ResolvedLine[],
  accounts: AccountMap,
  totals: { known: number; unpriced: number; total: number | null },
  lang: Lang,
): CustomerOrderInput {
  const customerPhone = normalizeDzPhone(fields.phone);
  if (!customerPhone) throw new Error("invalid_phone");

  return {
    customerName: fields.name.trim(),
    customerPhone,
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
        gameName: lang === "ar" ? line.game.nameAr ?? line.game.name : line.game.name,
        itemLabel: amountLabel(line.game, line.pkg, lang),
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
    note: fields.note.trim(),
    website: "",
  };
}

export function buildOrderTrackingPath(reference: string, token: string): string {
  return `/order-status/${encodeURIComponent(reference)}#${encodeURIComponent(token)}`;
}
