import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { GAMES } from "../src/data/catalog";
import { I18nProvider } from "../src/lib/i18n";
import type { ResolvedLine } from "../src/lib/cart";
import Checkout from "../src/pages/checkout";

const { mockUseCart } = vi.hoisted(() => ({ mockUseCart: vi.fn() }));

vi.mock("@/lib/cart", () => ({ useCart: mockUseCart }));

function lineFor(slug: string): ResolvedLine {
  const game = GAMES.find((candidate) => candidate.slug === slug);
  if (!game) throw new Error(`Missing test game ${slug}`);
  const pkg = game.packages[0];
  return {
    key: `${game.slug}::${pkg.id}`,
    game,
    pkg,
    qty: 1,
    unit: null,
    lineTotal: null,
  };
}

function setCart(slug: string) {
  const line = lineFor(slug);
  mockUseCart.mockReturnValue({
    lines: [line],
    count: 1,
    knownSubtotal: 0,
    unpricedCount: 1,
    total: null,
  });
  return line;
}

function renderCheckout() {
  return render(
    <I18nProvider>
      <Checkout />
    </I18nProvider>,
  );
}

function enterContactDetails() {
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Test Customer" } });
  fireEvent.change(screen.getByTestId("input-phone"), { target: { value: "0551234567" } });
}

function submitCheckout() {
  fireEvent.click(screen.getByTestId("button-send-whatsapp"));
}

describe("checkout WhatsApp guard", () => {
  beforeEach(() => {
    setCart("genshin-impact");
    vi.spyOn(window, "open").mockImplementation(() => null);
  });

  afterEach(() => cleanup());

  it("does not open WhatsApp when a player ID is missing", () => {
    renderCheckout();
    enterContactDetails();
    submitCheckout();

    expect(window.open).not.toHaveBeenCalled();
    expect(screen.getByTestId("status-form-errors")).toBeTruthy();
  });

  it("does not open WhatsApp when a player ID is malformed", () => {
    renderCheckout();
    enterContactDetails();
    fireEvent.change(screen.getByLabelText("UID"), { target: { value: "uid-123" } });
    fireEvent.change(screen.getByLabelText("Server"), { target: { value: "Europe" } });
    submitCheckout();

    expect(window.open).not.toHaveBeenCalled();
    expect(screen.getByTestId("status-form-errors")).toBeTruthy();
  });

  it("does not open WhatsApp when a required server is missing", () => {
    renderCheckout();
    enterContactDetails();
    fireEvent.change(screen.getByLabelText("UID"), { target: { value: "712345678" } });
    submitCheckout();

    expect(window.open).not.toHaveBeenCalled();
    expect(screen.getByTestId("status-form-errors")).toBeTruthy();
  });

  it("does not open WhatsApp for a server value outside the available choices", () => {
    renderCheckout();
    enterContactDetails();
    fireEvent.change(screen.getByLabelText("UID"), { target: { value: "712345678" } });
    fireEvent.change(screen.getByLabelText("Server"), { target: { value: "Atlantis" } });
    submitCheckout();

    expect(window.open).not.toHaveBeenCalled();
    expect(screen.getByTestId("status-form-errors")).toBeTruthy();
  });

  it("does not open WhatsApp for malformed text server values", () => {
    setCart("love-and-deepspace");
    renderCheckout();
    enterContactDetails();
    fireEvent.change(screen.getByLabelText("Player/User ID"), { target: { value: "123456" } });
    fireEvent.change(screen.getByLabelText("Region / server"), { target: { value: "Asia!" } });
    submitCheckout();

    expect(window.open).not.toHaveBeenCalled();
    expect(screen.getByTestId("status-form-errors")).toBeTruthy();
  });

  it("applies the new game's ID rule after the cart changes games", () => {
    const { rerender } = renderCheckout();
    enterContactDetails();
    fireEvent.change(screen.getByLabelText("UID"), { target: { value: "player_name" } });
    fireEvent.change(screen.getByLabelText("Server"), { target: { value: "Europe" } });
    submitCheckout();
    expect(window.open).not.toHaveBeenCalled();

    setCart("roblox");
    rerender(
      <I18nProvider>
        <Checkout />
      </I18nProvider>,
    );
    fireEvent.change(screen.getByLabelText("Roblox username"), { target: { value: "player_name" } });
    submitCheckout();
    expect(window.open).toHaveBeenCalledTimes(1);

    setCart("genshin-impact");
    rerender(
      <I18nProvider>
        <Checkout />
      </I18nProvider>,
    );
    fireEvent.change(screen.getByLabelText("UID"), { target: { value: "player_name" } });
    fireEvent.change(screen.getByLabelText("Server"), { target: { value: "Europe" } });
    submitCheckout();

    expect(window.open).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("status-form-errors")).toBeTruthy();
  });

  it("opens WhatsApp after all required IDs and servers pass validation", () => {
    renderCheckout();
    enterContactDetails();
    fireEvent.change(screen.getByLabelText("UID"), { target: { value: "712345678" } });
    fireEvent.change(screen.getByLabelText("Server"), { target: { value: "Europe" } });
    submitCheckout();

    expect(window.open).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("status-whatsapp")).toBeTruthy();
  });
});
