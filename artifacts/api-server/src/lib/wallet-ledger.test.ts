import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import test from "node:test";
import { walletAccounts, walletNotifications, walletOrderPayments, walletRefunds, walletTopUps, walletTransactions } from "@workspace/db/schema";
import {
  approveOrderPayment,
  approveRefund,
  approveTopUp,
  createTopUpRequest,
  MAX_WALLET_BALANCE_DZD,
  rejectTopUp,
  WalletOperationError,
} from "./wallet-ledger";

type Row = Record<string, unknown>;

class FakeWalletDatabase {
  private readonly transactionContext = new AsyncLocalStorage<{
    releaseTopUpLock?: () => void;
    releaseRefundLock?: () => void;
  }>();
  private topUpLockHeld = false;
  private readonly topUpLockWaiters: Array<() => void> = [];
  private refundLockHeld = false;
  private readonly refundLockWaiters: Array<() => void> = [];
  readonly account: Row = { id: "wallet-1", balanceDzd: "0" };
  readonly topUp: Row = {
    id: "top-up-1",
    walletId: "wallet-1",
    clerkUserId: "customer-1",
    amountDzd: "750",
    method: "ccp",
    paymentReference: null,
    requestReference: "CS-TEST-REFERENCE",
    creditedAmountDzd: null,
    status: "pending",
  };
  readonly orderPayment: Row = {
    id: "payment-1",
    walletId: "wallet-1",
    clerkUserId: "customer-1",
    amountDzd: "200",
    orderReference: "order-1",
    status: "pending",
  };
  readonly refund: Row = {
    id: "refund-1",
    walletId: "wallet-1",
    clerkUserId: "customer-1",
    amountDzd: "750",
    orderReference: "order-1",
    status: "pending",
  };
  readonly transactions: Row[] = [];
  readonly notifications: Row[] = [];

  private rowFor(table: unknown): Row | undefined {
    if (table === walletAccounts) return this.account;
    if (table === walletTopUps) return this.topUp;
    if (table === walletRefunds) return this.refund;
    if (table === walletOrderPayments) return this.orderPayment;
    return undefined;
  }

  readonly select = () => ({
    from: (table: unknown) => ({
      where: () => ({
        for: async () => {
          const context = this.transactionContext.getStore();
          if (table === walletTopUps && context && !context.releaseTopUpLock) {
            context.releaseTopUpLock = await this.acquireTopUpLock();
          }
          if (table === walletRefunds && context && !context.releaseRefundLock) {
            context.releaseRefundLock = await this.acquireRefundLock();
          }
          const row = this.rowFor(table);
          return row ? [row] : [];
        },
      }),
    }),
  });

  readonly update = (table: unknown) => ({
    set: (changes: Row) => ({
      where: async () => {
        const row = this.rowFor(table);
        if (row) Object.assign(row, changes);
        return row ? [row] : [];
      },
    }),
  });

  readonly insert = (table: unknown) => ({
    values: (values: Row) => {
      if (table === walletTopUps) Object.assign(this.topUp, values);
      if (table === walletTransactions) this.transactions.push(values);
      if (table === walletNotifications) this.notifications.push(values);
      const returning = async () => {
        if (table === walletTopUps) {
          return [{
            id: this.topUp.id,
            requestReference: this.topUp.requestReference,
            status: this.topUp.status,
          }];
        }
        return [];
      };
      const done = Promise.resolve(undefined);
      return {
        returning,
        onConflictDoNothing: async () => undefined,
        then: done.then.bind(done),
      };
    },
  });

  private async acquireTopUpLock() {
    if (this.topUpLockHeld) {
      await new Promise<void>((resolve) => this.topUpLockWaiters.push(resolve));
    } else {
      this.topUpLockHeld = true;
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      const nextWaiter = this.topUpLockWaiters.shift();
      if (nextWaiter) nextWaiter();
      else this.topUpLockHeld = false;
    };
  }

  private async acquireRefundLock() {
    if (this.refundLockHeld) {
      await new Promise<void>((resolve) => this.refundLockWaiters.push(resolve));
    } else {
      this.refundLockHeld = true;
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      const nextWaiter = this.refundLockWaiters.shift();
      if (nextWaiter) nextWaiter();
      else this.refundLockHeld = false;
    };
  }

  readonly transaction = async <T>(callback: (tx: this) => Promise<T>) => {
    const context: { releaseTopUpLock?: () => void; releaseRefundLock?: () => void } = {};
    return this.transactionContext.run(context, async () => {
      try {
        return await callback(this);
      } finally {
        context.releaseTopUpLock?.();
        context.releaseRefundLock?.();
      }
    });
  };
}

function asDatabase(fake: FakeWalletDatabase) {
  return fake as unknown as Parameters<typeof approveTopUp>[4];
}

test("creating a top-up request leaves wallet credit unchanged until approval", async () => {
  const fake = new FakeWalletDatabase();
  const database = asDatabase(fake);
  const created = await createTopUpRequest({
    walletId: "wallet-1",
    clerkUserId: "customer-1",
    amountDzd: "750",
    method: "ccp",
    paymentReference: null,
  }, database);

  assert.equal(created.id, "top-up-1");
  assert.equal(created.status, "pending");
  assert.match(created.requestReference, /^CS-[0-9A-F]{32}$/);
  assert.equal(fake.account.balanceDzd, "0");
  assert.equal(fake.transactions.length, 0);

  const approval = await approveTopUp("top-up-1", "admin-1", "500", null, database);
  assert.equal(approval.changed, true);
  assert.equal(fake.account.balanceDzd, "500");
  assert.equal(fake.topUp.creditedAmountDzd, "500");
  assert.equal(fake.transactions[0]?.amountDzd, "500");
  assert.equal(fake.transactions[0]?.referenceLabel, fake.topUp.requestReference);
  assert.equal(fake.transactions[0]?.paymentMethod, "ccp");
});

test("approving the same top-up twice credits it only once", async () => {
  const fake = new FakeWalletDatabase();
  const database = asDatabase(fake);

  const first = await approveTopUp("top-up-1", "admin-1", "750", null, database);
  const second = await approveTopUp("top-up-1", "admin-1", "999", null, database);

  assert.deepEqual(first, { status: "approved", changed: true });
  assert.deepEqual(second, { status: "approved", changed: false });
  assert.equal(fake.account.balanceDzd, "750");
  assert.equal(fake.transactions.length, 1);
});

test("legacy requests waiting on proof remain manually reviewable", async () => {
  const fake = new FakeWalletDatabase();
  fake.topUp.status = "awaiting_proof";

  const result = await approveTopUp("top-up-1", "admin-1", "600", "Transfer independently confirmed", asDatabase(fake));

  assert.deepEqual(result, { status: "approved", changed: true });
  assert.equal(fake.account.balanceDzd, "600");
  assert.equal(fake.topUp.creditedAmountDzd, "600");
});

test("top-up approval rejects a missing or invalid administrator credit amount", async () => {
  const fake = new FakeWalletDatabase();
  const database = asDatabase(fake);

  for (const amount of ["", "0", "-1", "100000001", "1.25"]) {
    await assert.rejects(
      approveTopUp("top-up-1", "admin-1", amount, null, database),
      (error: unknown) => error instanceof WalletOperationError &&
        error.statusCode === 400 &&
        error.code === "invalid_credit_amount",
    );
  }

  assert.equal(fake.account.balanceDzd, "0");
  assert.equal(fake.topUp.status, "pending");
  assert.equal(fake.transactions.length, 0);
});

test("concurrent approvals of the same top-up credit it only once", async () => {
  const fake = new FakeWalletDatabase();
  const database = asDatabase(fake);

  const approvals = await Promise.all([
    approveTopUp("top-up-1", "admin-1", "750", null, database),
    approveTopUp("top-up-1", "admin-2", "999", null, database),
  ]);

  assert.equal(approvals.filter((approval) => approval.changed).length, 1);
  assert.equal(approvals.filter((approval) => !approval.changed).length, 1);
  assert.deepEqual(approvals.map((approval) => approval.status), ["approved", "approved"]);
  assert.equal(fake.account.balanceDzd, "750");
  assert.equal(fake.transactions.length, 1);
});

test("concurrent top-up approval and rejection preserve the decision that locks first", async () => {
  const approvalWins = new FakeWalletDatabase();
  const approvalDatabase = asDatabase(approvalWins);
  const [approvalResult, rejectionResult] = await Promise.allSettled([
    approveTopUp("top-up-1", "admin-1", "750", null, approvalDatabase),
    rejectTopUp("top-up-1", "admin-2", "Payment not confirmed", approvalDatabase),
  ]);

  assert.deepEqual(approvalResult, { status: "fulfilled", value: { status: "approved", changed: true } });
  assert.equal(rejectionResult.status, "rejected");
  if (rejectionResult.status === "rejected") {
    assert.ok(rejectionResult.reason instanceof WalletOperationError);
    assert.equal(rejectionResult.reason.statusCode, 409);
    assert.equal(rejectionResult.reason.code, "top_up_not_pending");
  }
  assert.equal(approvalWins.topUp.status, "approved");
  assert.equal(approvalWins.account.balanceDzd, "750");
  assert.equal(approvalWins.transactions.length, 1);

  const rejectionWins = new FakeWalletDatabase();
  const rejectionDatabase = asDatabase(rejectionWins);
  const [rejected, rejectedApproval] = await Promise.allSettled([
    rejectTopUp("top-up-1", "admin-1", "Payment not confirmed", rejectionDatabase),
    approveTopUp("top-up-1", "admin-2", "750", null, rejectionDatabase),
  ]);

  assert.deepEqual(rejected, { status: "fulfilled", value: { status: "rejected", changed: true } });
  assert.equal(rejectedApproval.status, "rejected");
  if (rejectedApproval.status === "rejected") {
    assert.ok(rejectedApproval.reason instanceof WalletOperationError);
    assert.equal(rejectedApproval.reason.statusCode, 409);
    assert.equal(rejectedApproval.reason.code, "top_up_not_pending");
  }
  assert.equal(rejectionWins.topUp.status, "rejected");
  assert.equal(rejectionWins.account.balanceDzd, "0");
  assert.equal(rejectionWins.transactions.length, 0);
});

test("concurrent approvals of the same refund credit it only once", async () => {
  const fake = new FakeWalletDatabase();
  const database = asDatabase(fake);

  const approvals = await Promise.all([
    approveRefund("refund-1", "admin-1", null, database),
    approveRefund("refund-1", "admin-2", null, database),
  ]);

  assert.equal(approvals.filter((approval) => approval.changed).length, 1);
  assert.equal(approvals.filter((approval) => !approval.changed).length, 1);
  assert.deepEqual(approvals.map((approval) => approval.status), ["credited", "credited"]);
  assert.equal(fake.refund.status, "credited");
  assert.equal(fake.account.balanceDzd, "750");
  assert.equal(fake.transactions.length, 1);
  assert.equal(fake.transactions[0]?.kind, "refund");
  assert.equal(fake.transactions[0]?.amountDzd, "750");
  assert.equal(fake.notifications.length, 1);
});

test("approving a debit larger than the balance does not create a negative balance", async () => {
  const fake = new FakeWalletDatabase();
  fake.account.balanceDzd = "100";
  fake.orderPayment.amountDzd = "200";

  await assert.rejects(
    approveOrderPayment("payment-1", "admin-1", null, asDatabase(fake)),
    (error: unknown) => error instanceof WalletOperationError &&
      error.statusCode === 409 &&
      error.code === "insufficient_balance",
  );

  assert.equal(fake.account.balanceDzd, "100");
  assert.equal(fake.orderPayment.status, "pending");
  assert.equal(fake.transactions.length, 0);
});

test("approving a top-up above the maximum balance changes nothing", async () => {
  const fake = new FakeWalletDatabase();
  fake.account.balanceDzd = (MAX_WALLET_BALANCE_DZD - 749n).toString();
  const balanceBefore = fake.account.balanceDzd;

  await assert.rejects(
    approveTopUp("top-up-1", "admin-1", "750", null, asDatabase(fake)),
    (error: unknown) => error instanceof WalletOperationError &&
      error.statusCode === 409 &&
      error.code === "balance_limit",
  );

  assert.equal(fake.account.balanceDzd, balanceBefore);
  assert.equal(fake.topUp.status, "pending");
  assert.equal(fake.transactions.length, 0);
  assert.equal(fake.notifications.length, 0);
});

test("approving a refund above the maximum balance changes nothing", async () => {
  const fake = new FakeWalletDatabase();
  fake.account.balanceDzd = (MAX_WALLET_BALANCE_DZD - 749n).toString();
  const balanceBefore = fake.account.balanceDzd;

  await assert.rejects(
    approveRefund("refund-1", "admin-1", null, asDatabase(fake)),
    (error: unknown) => error instanceof WalletOperationError &&
      error.statusCode === 409 &&
      error.code === "balance_limit",
  );

  assert.equal(fake.account.balanceDzd, balanceBefore);
  assert.equal(fake.refund.status, "pending");
  assert.equal(fake.transactions.length, 0);
  assert.equal(fake.notifications.length, 0);
});
