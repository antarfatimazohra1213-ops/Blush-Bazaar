---
name: Celestia wallet rules
description: User-approved wallet funding, proof storage, and payment safety decisions.
---

Wallet funds are DZD store credit, not a payment gateway or crypto wallet. BaridiMob, CCP, and Binance transfers are manual; screenshots never credit balances without administrator review. Wallet-funded orders are debited only after the administrator confirms the order reference and final amount.

**Why:** The user selected admin confirmation before wallet deductions and explicitly prohibited automatic cryptocurrency transfers or custody.

**How to apply:** Keep balances and immutable transaction entries server-managed, never allow negative balances, and require admin review before top-up credits, refunds, or order-payment debits.

The user approved storing small payment-proof images privately in PostgreSQL after App Storage provisioning was unavailable. Keep uploads limited to safe raster formats and small sizes, expose them only to the submitting customer and verified store administrator, and avoid introducing a separate file-storage provider without asking.

**Why:** The user chose PostgreSQL as the fallback and prefers the existing database for wallet data.

**How to apply:** Do not put proof images in public uploads or local disk. Keep all real-money methods disabled until public receiving instructions are configured and the administrator explicitly confirms local/provider requirements.
