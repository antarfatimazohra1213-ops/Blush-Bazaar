---
name: Node runtime for code generation
description: Node version compatibility for the workspace's OpenAPI client and Zod generation.
---

Run OpenAPI code generation with Node 24. The Zod generator uses `Map.groupBy`, which is unavailable in the workspace's earlier Node 20 runtime.

**Why:** code generation failed under Node 20 even though the workspace instructions specified Node 24; switching the environment to Node 24 allowed the client and schema generation to complete.

**How to apply:** before running the API codegen script, confirm the shell's `node --version` is 24.
