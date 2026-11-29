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
  WalletOperationError,
} from "./wallet-ledger";

type Row = Record<string, unknown>;

class FakeWalletDatabase {
  private readonly transactionContext = new AsyncLocalStorage<{ releaseTopUpLock?: () => void }>();
  private topUpLockHeld = false;
  private readonly topUpLockWaiters: Array<() => void> = [];
  readonly account: Row = { id: "wallet-1", balanceDzd: "0" };
  readonly topUp: Row = {
    id: "top-up-1",
    walletId: "wallet-1",
    clerkUserId: "customer-1",
    amountDzd: "750",
    method: "ccp",
    paymentReference: "reference-1",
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
          return [{ id: this.topUp.id, status: this.topUp.status }];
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

  readonly transaction = async <T>(callback: (tx: this) => Promise<T>) => {
    const context: { releaseTopUpLock?: () => void } = {};
    return this.transactionContext.run(context, async () => {
      try {
        return await callback(this);
      } finally {
        context.releaseTopUpLock?.();
      }
    });
  };
}

function asDatabase(fake: FakeWalletDatabase) {
  return fake as unknown as Parameters<typeof approveTopUp>[3];
}

test("creating a top-up request leaves wallet credit unchanged until approval", async () => {
  const fake = new FakeWalletDatabase();
  const database = asDatabase(fake);
  const created = await createTopUpRequest({
    walletId: "wallet-1",
    clerkUserId: "customer-1",
    amountDzd: "750",
    method: "ccp",
    paymentReference: "reference-1",
  }, database);

  assert.deepEqual(created, { id: "top-up-1", status: "awaiting_proof" });
  assert.equal(fake.account.balanceDzd, "0");
  assert.equal(fake.transactions.length, 0);

  fake.topUp.status = "pending";
  assert.equal(fake.account.balanceDzd, "0");
  const approval = await approveTopUp("top-up-1", "admin-1", null, database);
  assert.equal(approval.changed, true);
  assert.equal(fake.account.balanceDzd, "750");
});

test("approving the same top-up twice credits it only once", async () => {
  const fake = new FakeWalletDatabase();
  const database = asDatabase(fake);

  const first = await approveTopUp("top-up-1", "admin-1", null, database);
  const second = await approveTopUp("top-up-1", "admin-1", null, database);

  assert.deepEqual(first, { status: "approved", changed: true });
  assert.deepEqual(second, { status: "approved", changed: false });
  assert.equal(fake.account.balanceDzd, "750");
  assert.equal(fake.transactions.length, 1);
});

test("concurrent approvals of the same top-up credit it only once", async () => {
  const fake = new FakeWalletDatabase();
  const database = asDatabase(fake);

  const approvals = await Promise.all([
    approveTopUp("top-up-1", "admin-1", null, database),
    approveTopUp("top-up-1", "admin-2", null, database),
  ]);

  assert.equal(approvals.filter((approval) => approval.changed).length, 1);
  assert.equal(approvals.filter((approval) => !approval.changed).length, 1);
  assert.deepEqual(approvals.map((approval) => approval.status), ["approved", "approved"]);
  assert.equal(fake.account.balanceDzd, "750");
  assert.equal(fake.transactions.length, 1);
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
    approveTopUp("top-up-1", "admin-1", null, asDatabase(fake)),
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
