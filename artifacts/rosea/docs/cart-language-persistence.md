# Cart persistence across languages

Use this check after changing the language switch, cart provider, or storefront shell:

1. Open `/game/mobile-legends` in a fresh browser profile.
2. Add the `86` Diamonds package using the package's **Add to cart** button.
3. Open the mobile menu and switch to Arabic using its language button.
4. Open the cart. Confirm the page is Arabic and right-to-left, and the Mobile Legends package is still listed with quantity `1`.
5. Refresh the page. Confirm the document remains Arabic and right-to-left, and the same package and quantity are still present.
6. Switch back to English, refresh once more, and confirm the package and quantity remain unchanged.

For an explicit browser-state check, run this in the developer console after each refresh:

```js
({
  language: document.documentElement.lang,
  direction: document.documentElement.dir,
  cart: JSON.parse(localStorage.getItem("celestia-cart-v1") || "[]"),
})
```

The Arabic step should report `language: "ar"` and `direction: "rtl"`. The cart should contain the `mobile-legends` / `mlbb-86` line with quantity `1` through both language changes and reloads.
