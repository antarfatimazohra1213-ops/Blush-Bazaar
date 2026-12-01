---
name: Celestia wallet scope
description: Current decision to remove wallet interfaces while preserving stored customer data.
---

Celestia's Wallet feature is removed from the active customer and administrator interfaces. Existing wallet tables and customer records must be preserved unless the user explicitly requests data deletion.

**Why:** The user requested removal of all Wallet interface elements and explicitly said not to unnecessarily delete existing customer data.

**How to apply:** Do not restore Wallet entry points or delete wallet/customer records without a new user request.
