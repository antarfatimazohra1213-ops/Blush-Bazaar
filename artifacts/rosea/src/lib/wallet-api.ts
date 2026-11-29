export type WalletMethod = "baridimob" | "ccp" | "binance";
export type WalletStatus = "awaiting_proof" | "pending" | "approved" | "rejected" | "credited";
export type WalletNotificationType = "top_up_approved" | "top_up_rejected" | "refund_credited" | "order_payment_approved" | "order_payment_rejected";

export type WalletSnapshot = {
  balanceDzd: string;
  topUps: Array<{
    id: string;
    requestReference: string;
    amountDzd: string;
    creditedAmountDzd: string | null;
    method: WalletMethod;
    paymentReference: string | null;
    hasProof: boolean;
    status: "awaiting_proof" | "pending" | "approved" | "rejected";
    createdAt: string;
    submittedAt: string | null;
    reviewedAt: string | null;
  }>;
  refunds: Array<{
    id: string;
    amountDzd: string;
    orderReference: string;
    reason: string | null;
    status: "pending" | "credited" | "rejected";
    createdAt: string;
    reviewedAt: string | null;
  }>;
  orderPayments: Array<{
    id: string;
    amountDzd: string;
    orderReference: string;
    status: "pending" | "approved" | "rejected";
    createdAt: string;
    reviewedAt: string | null;
  }>;
  transactions: Array<{
    id: string;
    kind: "top_up" | "refund" | "order_payment";
    direction: "credit" | "debit";
    amountDzd: string;
    balanceAfterDzd: string;
    referenceType: string;
    referenceId: string;
    referenceLabel: string | null;
    paymentMethod: WalletMethod | null;
    status: "completed";
    memo: string | null;
    createdAt: string;
  }>;
  notifications: Array<{
    id: string;
    type: WalletNotificationType;
    referenceId: string;
    amountDzd: string | null;
    referenceLabel: string | null;
    createdAt: string;
    readAt: string | null;
  }>;
  paymentMethods: Array<{ method: WalletMethod; enabled: boolean; instructions: string }>;
};

export type AdminWalletOverview = {
  topUps: Array<{
    id: string; clerkUserId: string; customerEmail: string | null; amountDzd: string; creditedAmountDzd: string | null;
    requestReference: string; method: WalletMethod; paymentReference: string | null; hasProof: boolean;
    status: "awaiting_proof" | "pending" | "approved" | "rejected"; createdAt: string; submittedAt: string | null;
    reviewedAt: string | null; adminNote: string | null;
  }>;
  refunds: Array<{
    id: string; clerkUserId: string; customerEmail: string | null; amountDzd: string; orderReference: string;
    reason: string | null; status: "pending"; createdAt: string;
  }>;
  orderPayments: Array<{
    id: string; clerkUserId: string; customerEmail: string | null; amountDzd: string; orderReference: string;
    status: "pending"; createdAt: string;
  }>;
  transactions: Array<{
    id: string; clerkUserId: string; customerEmail: string | null; kind: "top_up" | "refund" | "order_payment";
    direction: "credit" | "debit"; amountDzd: string; balanceAfterDzd: string; referenceType: string;
    referenceId: string; referenceLabel: string | null; paymentMethod: WalletMethod | null; status: "completed";
    memo: string | null; createdAt: string;
  }>;
  paymentMethods: Array<{
    method: WalletMethod; enabled: boolean; instructions: string; complianceConfirmedAt: string | null; updatedAt: string | null;
  }>;
};

async function readResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code = typeof data.error === "string" ? data.error : "request_failed";
    throw new Error(code);
  }
  return data as T;
}

async function jsonRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  return readResponse<T>(response);
}

export const getWallet = () => jsonRequest<WalletSnapshot>("/api/wallet");

export function createTopUp(input: { amountDzd: string; method: WalletMethod; paymentReference?: string }) {
  return jsonRequest<{ id: string; requestReference: string; status: "pending" }>("/api/wallet/top-ups", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function uploadTopUpProof(id: string, file: File) {
  const response = await fetch(`/api/wallet/top-ups/${encodeURIComponent(id)}/proof`, {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": file.type },
    body: file,
  });
  return readResponse<{ id: string; status: "pending" }>(response);
}

export function requestWalletPayment(input: { amountDzd: string; orderReference: string }) {
  return jsonRequest<{ id: string; status: "pending" }>("/api/wallet/order-payments", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function markWalletNotificationRead(id: string) {
  return jsonRequest<{ read: boolean }>(`/api/wallet/notifications/${encodeURIComponent(id)}/read`, { method: "POST" });
}

export const getAdminWalletOverview = () => jsonRequest<AdminWalletOverview>("/api/admin/wallet/overview");

export function setWalletMethod(
  method: WalletMethod,
  input: { enabled: boolean; instructions: string; complianceConfirmed: boolean },
) {
  return jsonRequest(`/api/admin/wallet/payment-methods/${method}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function searchWalletAccounts(search: string) {
  return jsonRequest<{ accounts: Array<{ id: string; clerkUserId: string; customerEmail: string | null; balanceDzd: string; createdAt: string }> }>(
    `/api/admin/wallet/accounts?search=${encodeURIComponent(search)}`,
  );
}

export function createAdminRefund(input: { customerEmail: string; amountDzd: string; orderReference: string; reason: string }) {
  return jsonRequest<{ id: string; status: "pending" }>("/api/admin/wallet/refunds", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function moderateWalletRecord(
  type: "top-ups" | "refunds" | "order-payments",
  id: string,
  action: "approve" | "reject",
  adminNote = "",
  creditedAmountDzd?: string,
) {
  return jsonRequest<{ status: string; changed: boolean }>(`/api/admin/wallet/${type}/${encodeURIComponent(id)}/${action}`, {
    method: "POST",
    body: JSON.stringify({ adminNote, ...(creditedAmountDzd ? { creditedAmountDzd } : {}) }),
  });
}
