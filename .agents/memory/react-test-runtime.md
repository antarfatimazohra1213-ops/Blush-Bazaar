---
name: React test runtime compatibility
description: Runtime compatibility when updating the Celestia React test runner and DOM simulator.
---

Check the workspace's active Node version before upgrading Vitest or jsdom. Newer releases can pull runtime dependencies that require Node APIs unavailable in the current runtime; keep the test runner and DOM simulator compatible as a pair.

**Why:** The newest runner and DOM simulator combination failed before test discovery because its undici dependency expected Node 22's Zstandard decompression stream support, while this workspace runs Node 20.

**How to apply:** When test workers fail during startup after a dependency upgrade, verify Node engine requirements and runtime APIs first. The working pair here is Vitest 4.1 and jsdom 26; revisit it when the workspace Node runtime changes.
