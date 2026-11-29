# Editing the Lauren catalog

All games, packages and prices live in one file:

**`artifacts/rosea/src/data/catalog.ts`**

- `GAMES` — each game (name, currency, category, image in `public/images/`, account/server fields, packages).
- Each package: `{ id, name, amount, priceDzd }`. The `pk(id, amount, currency, priceDzd)` helper builds one.
- `priceDzd`: set a positive number in DZD (e.g. `pk("pubg-660", 660, "UC", 2450)`) to show a price.
  Leave it `null` to show **Price on request**. Never use `0` for unknown.
- Keep package `id`s stable: saved carts use `game slug + package id`. Removing an id simply drops it from carts.
- `OFFERS`: add real, current offers only. Empty means the Offers page shows "No active offers".

Carts with priced and unpriced items show the known subtotal plus "To be confirmed"; when all items are priced the exact total is shown.

Changes apply to **every visitor only after you republish** the site. There is no admin panel; prices are not editable from the browser.
Package names and amounts are illustrative listings; availability is always confirmed on WhatsApp.
