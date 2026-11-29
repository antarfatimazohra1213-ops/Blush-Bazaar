import { getAuth } from "@clerk/express";
import { createClerkClient } from "@clerk/backend";
import type { NextFunction, Request, Response } from "express";

export function sameOrigin(req: Request): boolean {
  const origin = req.get("origin");
  if (!origin) return true;
  const forwarded = req.get("x-forwarded-host")?.split(",")[0]?.trim();
  const requestHost = forwarded || req.get("host");
  try {
    return Boolean(requestHost && new URL(origin).host.toLowerCase() === requestHost.toLowerCase());
  } catch {
    return false;
  }
}

let clerkClient: ReturnType<typeof createClerkClient> | undefined;
export function getStoreClerkClient() {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) return null;
  clerkClient ??= createClerkClient({ secretKey });
  return clerkClient;
}

export async function requireStoreAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!sameOrigin(req)) {
    res.status(403).json({ error: "forbidden" });
    return;
  }

  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }

  const adminEmail = process.env.REVIEW_ADMIN_EMAIL?.trim().toLowerCase();
  const client = getStoreClerkClient();
  if (!adminEmail || !client) {
    res.status(503).json({ error: "admin_not_configured" });
    return;
  }

  try {
    const user = await client.users.getUser(userId);
    const hasVerifiedAdminEmail = user.emailAddresses.some(
      (address) =>
        address.emailAddress.trim().toLowerCase() === adminEmail &&
        address.verification?.status === "verified",
    );
    if (!hasVerifiedAdminEmail) {
      res.status(403).json({ error: "forbidden" });
      return;
    }
    next();
  } catch {
    res.status(503).json({ error: "admin_identity_unavailable" });
  }
}
