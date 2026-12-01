import { getAuth } from "@clerk/express";
import { createClerkClient } from "@clerk/backend";
import { and, eq } from "drizzle-orm";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { db } from "@workspace/db";
import { storeAdminBindings } from "@workspace/db/schema";

export const STORE_ADMIN_EMAILS = [
  "antar.fatima.zohra1213@gmail.com",
  "celestia.crystals00@gmail.com",
] as const;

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

type StoreAdminUser = {
  primaryEmailAddressId: string | null;
  emailAddresses: Array<{
    id: string;
    emailAddress: string;
    verification?: { status: string | null } | null;
  }>;
};

type StoreAdminClient = {
  users: {
    getUser(userId: string): Promise<StoreAdminUser>;
  };
};

type StoreAdminDependencies = {
  getUserId?: (req: Request) => string | null | undefined;
  getAdminEmails?: () => readonly string[];
  getClient?: () => StoreAdminClient | null;
  getBoundAdminUserId?: () => Promise<string | null>;
  claimFirstAdminUserId?: (userId: string) => Promise<string | null>;
  replaceBoundAdminUserId?: (previousUserId: string, nextUserId: string) => Promise<string | null>;
};

async function getBoundAdminUserId(): Promise<string | null> {
  const [binding] = await db
    .select({ clerkUserId: storeAdminBindings.clerkUserId })
    .from(storeAdminBindings)
    .where(eq(storeAdminBindings.singletonId, 1))
    .limit(1);
  return binding?.clerkUserId ?? null;
}

async function claimFirstAdminUserId(userId: string): Promise<string | null> {
  await db.insert(storeAdminBindings)
    .values({ clerkUserId: userId })
    .onConflictDoNothing();
  return getBoundAdminUserId();
}

async function replaceBoundAdminUserId(previousUserId: string, nextUserId: string): Promise<string | null> {
  const [replacement] = await db.update(storeAdminBindings)
    .set({ clerkUserId: nextUserId })
    .where(and(
      eq(storeAdminBindings.singletonId, 1),
      eq(storeAdminBindings.clerkUserId, previousUserId),
    ))
    .returning({ clerkUserId: storeAdminBindings.clerkUserId });
  return replacement?.clerkUserId ?? getBoundAdminUserId();
}

function getVerifiedPrimaryEmail(user: StoreAdminUser): string | null {
  const primaryEmail = user.emailAddresses.find(
    (address) => address.id === user.primaryEmailAddressId,
  );
  if (!primaryEmail || primaryEmail.verification?.status !== "verified") return null;
  return primaryEmail.emailAddress.trim().toLowerCase();
}

function hasVerifiedPrimaryEmail(user: StoreAdminUser, expectedEmail: string): boolean {
  return getVerifiedPrimaryEmail(user) === expectedEmail;
}

export function createRequireStoreAdmin(dependencies: StoreAdminDependencies = {}): RequestHandler {
  const getUserId = dependencies.getUserId ?? ((req: Request) => getAuth(req).userId);
  const getAdminEmails = dependencies.getAdminEmails ?? (() => STORE_ADMIN_EMAILS);
  const getClient = dependencies.getClient ?? (() => getStoreClerkClient() as StoreAdminClient | null);
  const getBoundAdmin = dependencies.getBoundAdminUserId ?? getBoundAdminUserId;
  const claimFirstAdmin = dependencies.claimFirstAdminUserId ?? claimFirstAdminUserId;
  const replaceBoundAdmin = dependencies.replaceBoundAdminUserId ?? replaceBoundAdminUserId;

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (res.locals.storeAdminUserId) {
      next();
      return;
    }

    if (!sameOrigin(req)) {
      res.status(403).json({ error: "forbidden" });
      return;
    }

    const userId = getUserId(req);
    if (!userId) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }

    const adminEmails = [...new Set(getAdminEmails().map((email) => email.trim().toLowerCase()).filter(Boolean))];
    const primaryAdminEmail = adminEmails[0];
    const client = getClient();
    if (!primaryAdminEmail || !client) {
      res.status(503).json({ error: "admin_not_configured" });
      return;
    }

    try {
      const user = await client.users.getUser(userId);
      const userEmail = getVerifiedPrimaryEmail(user);
      if (!userEmail || !adminEmails.includes(userEmail)) {
        res.status(403).json({ error: "forbidden" });
        return;
      }

      if (userEmail === primaryAdminEmail) {
        let boundAdminUserId = await getBoundAdmin();
        if (!boundAdminUserId) {
          boundAdminUserId = await claimFirstAdmin(userId);
        } else if (boundAdminUserId !== userId) {
          const previouslyBoundUser = await client.users.getUser(boundAdminUserId);
          if (!hasVerifiedPrimaryEmail(previouslyBoundUser, primaryAdminEmail)) {
            boundAdminUserId = await replaceBoundAdmin(boundAdminUserId, userId);
          }
        }
        if (boundAdminUserId !== userId) {
          res.status(403).json({ error: "forbidden" });
          return;
        }
      }

      res.locals.storeAdminUserId = userId;
      next();
    } catch {
      res.status(503).json({ error: "admin_identity_unavailable" });
    }
  };
}

export const requireStoreAdmin = createRequireStoreAdmin();
