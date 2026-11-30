---
name: Storefront test execution
description: Environment-specific guidance for running Node-based storefront tests that import aliased source modules.
---

Run storefront Node tests from the storefront artifact directory, not from the workspace root or another package directory. This ensures `tsx` loads the artifact's TypeScript path aliases for imports such as `@/lib/...`.

**Why:** Running the test from another working directory caused Node to treat `@/` as a package name and fail module resolution.

**How to apply:** Change to the artifact directory before running its `.test.ts` files with the workspace's available `tsx` executable.
