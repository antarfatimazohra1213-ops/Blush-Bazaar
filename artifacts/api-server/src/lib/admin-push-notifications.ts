import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import {
  generateVAPIDKeys,
  sendNotification,
  type PushSubscription,
  type RequestOptions,
  type WebPushError,
} from "web-push";
import { db } from "@workspace/db";
import { adminPushSubscriptions, adminPushVapidSettings } from "@workspace/db/schema";
import { getStoreClerkClient, STORE_ADMIN_EMAILS } from "../middlewares/storeAdmin";

export type StoredPushSubscription = PushSubscription & { userAgent?: string };

export type NewOrderPushData = {
  id: string;
  reference: string;
  customerName: string;
  items: Array<{ gameName: string; itemLabel: string; quantity: number }>;
};

export type PushDeliveryResult = {
  pushServiceAccepted: number;
  removedExpired: number;
  failed: number;
};

export type AdminPushNotificationDependencies = {
  notifyNewOrder: (order: NewOrderPushData) => Promise<unknown>;
  sendTest: (adminUserId: string) => Promise<PushDeliveryResult>;
};

function encryptionKey(secret: string): Buffer {
  return createHmac("sha256", secret).update("celestia-admin-web-push-storage-v1").digest();
}

export function encryptPushData(plaintext: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64url")).join(".");
}

export function decryptPushData(encryptedValue: string, secret: string): string {
  const [ivPart, tagPart, cipherPart] = encryptedValue.split(".");
  if (!ivPart || !tagPart || !cipherPart) throw new Error("invalid_encrypted_push_data");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey(secret),
    Buffer.from(ivPart, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(cipherPart, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

function getEncryptionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("push_secret_unavailable");
  return secret;
}

function endpointHash(endpoint: string): string {
  return createHash("sha256").update(endpoint).digest("hex");
}

async function getVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const secret = getEncryptionSecret();
  const [stored] = await db.select().from(adminPushVapidSettings)
    .where(eq(adminPushVapidSettings.singletonId, 1))
    .limit(1);
  if (stored) {
    return {
      publicKey: stored.publicKey,
      privateKey: decryptPushData(stored.encryptedPrivateKey, secret),
    };
  }

  const keys = generateVAPIDKeys();
  const now = new Date();
  await db.insert(adminPushVapidSettings).values({
    singletonId: 1,
    publicKey: keys.publicKey,
    encryptedPrivateKey: encryptPushData(keys.privateKey, secret),
    createdAt: now,
    updatedAt: now,
  }).onConflictDoNothing();

  const [persisted] = await db.select().from(adminPushVapidSettings)
    .where(eq(adminPushVapidSettings.singletonId, 1))
    .limit(1);
  if (!persisted) throw new Error("push_configuration_unavailable");
  return {
    publicKey: persisted.publicKey,
    privateKey: decryptPushData(persisted.encryptedPrivateKey, secret),
  };
}

function vapidDetails(publicKey: string, privateKey: string): NonNullable<RequestOptions["vapidDetails"]> {
  const adminEmail = process.env.REVIEW_ADMIN_EMAIL?.trim();
  if (!adminEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    throw new Error("admin_contact_not_configured");
  }
  return { subject: `mailto:${adminEmail}`, publicKey, privateKey };
}

export async function getAdminPushSettings(adminUserId: string) {
  const { publicKey } = await getVapidKeys();
  const [aggregate] = await db.select({ count: sql<number>`count(*)::int` })
    .from(adminPushSubscriptions)
    .where(eq(adminPushSubscriptions.adminUserId, adminUserId));
  return { publicKey, subscriptionCount: Number(aggregate?.count ?? 0) };
}

export async function getAdminPushSubscriptionStatus(adminUserId: string, endpoint: string): Promise<boolean> {
  const [match] = await db.select({ id: adminPushSubscriptions.id })
    .from(adminPushSubscriptions)
    .where(and(
      eq(adminPushSubscriptions.adminUserId, adminUserId),
      eq(adminPushSubscriptions.endpointHash, endpointHash(endpoint)),
    ))
    .limit(1);
  return Boolean(match);
}

export async function saveAdminPushSubscription(
  adminUserId: string,
  subscription: PushSubscription,
  userAgent: string | null,
): Promise<void> {
  const secret = getEncryptionSecret();
  const now = new Date();
  await db.insert(adminPushSubscriptions).values({
    adminUserId,
    endpointHash: endpointHash(subscription.endpoint),
    encryptedSubscription: encryptPushData(JSON.stringify(subscription), secret),
    userAgent: userAgent?.slice(0, 512) || null,
    createdAt: now,
    updatedAt: now,
  }).onConflictDoUpdate({
    target: adminPushSubscriptions.endpointHash,
    set: {
      adminUserId,
      encryptedSubscription: encryptPushData(JSON.stringify(subscription), secret),
      userAgent: userAgent?.slice(0, 512) || null,
      updatedAt: now,
    },
  });
}

export async function deleteAdminPushSubscription(adminUserId: string, endpoint: string): Promise<void> {
  await db.delete(adminPushSubscriptions).where(and(
    eq(adminPushSubscriptions.adminUserId, adminUserId),
    eq(adminPushSubscriptions.endpointHash, endpointHash(endpoint)),
  ));
}

function hasExpiredSubscriptionStatus(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "statusCode" in error
    && ((error as WebPushError).statusCode === 404 || (error as WebPushError).statusCode === 410));
}

async function sendToAdminUser(
  adminUserId: string,
  payload: Record<string, unknown>,
  send: typeof sendNotification = sendNotification,
): Promise<PushDeliveryResult> {
  const rows = await db.select().from(adminPushSubscriptions)
    .where(eq(adminPushSubscriptions.adminUserId, adminUserId));
  if (!rows.length) return { pushServiceAccepted: 0, removedExpired: 0, failed: 0 };

  const keys = await getVapidKeys();
  const options: RequestOptions = {
    vapidDetails: vapidDetails(keys.publicKey, keys.privateKey),
    TTL: 60,
    urgency: "high",
    timeout: 5_000,
  };
  const secret = getEncryptionSecret();
  const results = await Promise.all(rows.map(async (row) => {
    try {
      const subscription = JSON.parse(
        decryptPushData(row.encryptedSubscription, secret),
      ) as PushSubscription;
      await send(subscription, JSON.stringify(payload), options);
      await db.update(adminPushSubscriptions).set({ lastSentAt: new Date() })
        .where(eq(adminPushSubscriptions.id, row.id));
      return "accepted" as const;
    } catch (error) {
      if (hasExpiredSubscriptionStatus(error)) {
        await db.delete(adminPushSubscriptions).where(eq(adminPushSubscriptions.id, row.id));
        return "expired" as const;
      }
      return "failed" as const;
    }
  }));
  return {
    pushServiceAccepted: results.filter((result) => result === "accepted").length,
    removedExpired: results.filter((result) => result === "expired").length,
    failed: results.filter((result) => result === "failed").length,
  };
}

export async function sendAdminTestPush(adminUserId: string): Promise<PushDeliveryResult> {
  return sendToAdminUser(adminUserId, {
    title: "Celestia · Test notification",
    body: "Admin push notifications are connected · إشعارات المسؤول متصلة",
    tag: "celestia-admin-push-test",
    url: "/admin",
  });
}

export async function sendAdminNewOrderPush(order: NewOrderPushData): Promise<PushDeliveryResult> {
  const client = getStoreClerkClient();
  if (!client) return { pushServiceAccepted: 0, removedExpired: 0, failed: 0 };
  const accounts = await client.users.getUserList({
    emailAddress: [...STORE_ADMIN_EMAILS],
    limit: STORE_ADMIN_EMAILS.length,
  });
  const adminUserIds = [...new Set(accounts.data.flatMap((account) => {
    const primaryEmail = account.emailAddresses.find(
      (address) => address.id === account.primaryEmailAddressId,
    );
    const normalizedEmail = primaryEmail?.emailAddress.trim().toLowerCase();
    return primaryEmail?.verification?.status === "verified"
      && normalizedEmail
      && (STORE_ADMIN_EMAILS as readonly string[]).includes(normalizedEmail)
      ? [account.id]
      : [];
  }))];
  if (!adminUserIds.length) return { pushServiceAccepted: 0, removedExpired: 0, failed: 0 };
  const products = order.items.map((item) => `${item.gameName} · ${item.itemLabel} × ${item.quantity}`).join(" | ");
  const payload = {
    title: "Celestia · New order / طلب جديد",
    body: `${order.reference} · ${order.customerName}${products ? ` · ${products}` : ""}`,
    tag: `celestia-order-${order.id}`,
    url: `/admin/orders?search=${encodeURIComponent(order.reference)}`,
    orderReference: order.reference,
  };
  const deliveries = await Promise.all(adminUserIds.map((adminUserId) => sendToAdminUser(adminUserId, payload)));
  return deliveries.reduce<PushDeliveryResult>((total, delivery) => ({
    pushServiceAccepted: total.pushServiceAccepted + delivery.pushServiceAccepted,
    removedExpired: total.removedExpired + delivery.removedExpired,
    failed: total.failed + delivery.failed,
  }), { pushServiceAccepted: 0, removedExpired: 0, failed: 0 });
}

export const adminPushNotificationDependencies: AdminPushNotificationDependencies = {
  notifyNewOrder: sendAdminNewOrderPush,
  sendTest: sendAdminTestPush,
};
