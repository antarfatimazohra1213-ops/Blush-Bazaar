---
name: Celestia game ID checks
description: Store-specific choices for checkout ID validation and manual fulfillment.
---

For checkout, validate only the identifier type and character rules supported by reliable game or top-up guidance. Do not invent fixed length limits when providers do not publish them. Keep regional, server, and platform variations as manual fulfillment checks unless the current route is verified.

**Why:** Game publishers and top-up providers often specify which UID or server is required without documenting a universal ID length; rigid guessed lengths can reject real accounts.

**How to apply:** Keep frontend checks format-only, explain the exact ID field to copy, and make clear in both languages that no game-server account lookup or verification takes place.
