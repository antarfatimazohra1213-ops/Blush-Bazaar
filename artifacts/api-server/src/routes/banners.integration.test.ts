import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import express, { type RequestHandler } from "express";
import test from "node:test";
import sharp from "sharp";
import { createBannersRouter } from "./banners";
import { isSafeBannerDestination, optimizeBannerImage, bannerStorage, readBannerObject } from "../lib/promotional-banner-images";
import { HERO_BANNER_ARTWORK } from "../lib/hero-banner-artwork";

test("the six supplied hero banners retain their original bytes and requested sequence", {
  skip: !process.env.DATABASE_URL,
}, async () => {
  assert.deepEqual(HERO_BANNER_ARTWORK.map((art) => art.titleEn), [
    "Mobile Legends", "Genshin Impact", "Honkai: Star Rail", "Zenless Zone Zero",
    "Wuthering Waves", "Neverness to Ever (NTE)",
  ]);
  for (const art of HERO_BANNER_ARTWORK) {
    const bytes = await readBannerObject(art.objectPath);
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 32);
    assert.equal(hash, art.objectPath.split("/").at(-1)!.replaceAll("-", ""));
    const metadata = await sharp(bytes).metadata();
    assert.equal(metadata.format, "jpeg");
    assert.equal(metadata.width, art.width);
    assert.equal(metadata.height, art.height);
  }
});

test("banner links reject unsafe protocols and images are verified and optimized", async () => {
  for (const link of [null, "", "/game/genshin-impact", "/games?popular=1", "https://example.com/offers"]) {
    assert.equal(isSafeBannerDestination(link), true);
  }
  for (const link of ["javascript:alert(1)", "data:text/html,test", "//example.com", "/\\example.com", "https://a:b@example.com", "http://example.com", "/game/\ntrick"]) {
    assert.equal(isSafeBannerDestination(link), false, link);
  }
  const bytes = await sharp({ create: { width: 2200, height: 880, channels: 3, background: "#e889a8" } }).png().toBuffer();
  const optimized = await optimizeBannerImage(bytes, "image/png");
  assert.equal(optimized.width, 1920);
  assert.equal(optimized.height, 768);
  assert.equal((await sharp(optimized.bytes).metadata()).format, "webp");
  await assert.rejects(optimizeBannerImage(bytes, "image/jpeg"));
  await assert.rejects(optimizeBannerImage(Buffer.from("<svg></svg>"), "image/png"));
  await assert.rejects(optimizeBannerImage(Buffer.alloc(8 * 1024 * 1024 + 1), "image/png"));
});

test("banner management persists and validates uploads while public users see only active banners", {
  skip: !process.env.DATABASE_URL,
}, async (t) => {
  const [{ db }, { promotionalBanners, promotionalBannerImages }, { eq, inArray }] = await Promise.all([
    import("@workspace/db"), import("@workspace/db/schema"), import("drizzle-orm"),
  ]);
  const identity = `banner-test-${randomUUID()}`;
  const guard: RequestHandler = (req, res, next) => {
    if (!req.get("x-test-admin")) { res.status(401).json({ error: "unauthorized" }); return; }
    if (req.get("x-test-admin") !== identity) { res.status(403).json({ error: "forbidden" }); return; }
    res.locals.storeAdminUserId = identity;
    next();
  };
  const app = express();
  app.use(express.json());
  app.use(createBannersRouter(guard));
  const server = app.listen(0);
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const origin = `http://127.0.0.1:${address.port}`;
  const headers = { "content-type": "application/json", "x-test-admin": identity, connection: "close" };
  const bannerIds: string[] = [];
  const imageIds: string[] = [];
  t.after(async () => {
    if (bannerIds.length) await db.delete(promotionalBanners).where(inArray(promotionalBanners.id, bannerIds));
    if (imageIds.length) {
      const images = await db.delete(promotionalBannerImages).where(inArray(promotionalBannerImages.id, imageIds)).returning();
      for (const image of images) {
        await bannerStorage.deleteObjectEntity(image.sourcePath).catch(() => undefined);
        if (image.objectPath) await bannerStorage.deleteObjectEntity(image.objectPath).catch(() => undefined);
      }
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  for (const adminHeader of [undefined, "ordinary-customer"]) {
    const response = await fetch(`${origin}/admin/banners`, {
      headers: adminHeader ? { "x-test-admin": adminHeader, connection: "close" } : { connection: "close" },
    });
    assert.equal(response.status, adminHeader ? 403 : 401);
  }
  const initial = await (await fetch(`${origin}/admin/banners`, { headers })).json() as Array<{ id: string }>;
  assert.ok(Array.isArray(initial));
  const invalidUpload = await fetch(`${origin}/admin/banner-images`, {
    method: "POST", headers, body: JSON.stringify({ fileName: "not-image.svg", contentType: "image/svg+xml", sizeBytes: 100 }),
  });
  assert.equal(invalidUpload.status, 400);
  const bytes = await readFile(new URL("../../../rosea/public/images/mlbb.jpg", import.meta.url));
  const upload = await fetch(`${origin}/admin/banner-images`, {
    method: "POST", headers,
    body: JSON.stringify({ fileName: "mlbb.jpg", contentType: "image/jpeg", sizeBytes: bytes.length }),
  });
  assert.equal(upload.status, 201);
  const uploadInfo = await upload.json() as { id: string; uploadUrl: string };
  imageIds.push(uploadInfo.id);
  const premature = await fetch(`${origin}/admin/banners`, {
    method: "POST", headers,
    body: JSON.stringify({ titleEn: "QA game", titleAr: "اختبار", imageId: uploadInfo.id, active: false }),
  });
  assert.equal(premature.status, 400, "unvalidated files cannot be attached");
  const put = await fetch(uploadInfo.uploadUrl, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: bytes });
  assert.ok(put.ok, "direct object-storage upload succeeds");
  const complete = await fetch(`${origin}/admin/banner-images/${uploadInfo.id}/complete`, { method: "POST", headers });
  assert.equal(complete.status, 200);
  const image = await complete.json() as { imageId: string; width: number; height: number };
  assert.equal(image.width, 500);
  const create = await fetch(`${origin}/admin/banners`, {
    method: "POST", headers,
    body: JSON.stringify({ titleEn: `QA ${identity}`, titleAr: "موبايل ليجندز", imageId: image.imageId, destination: "/game/mobile-legends", active: false }),
  });
  assert.equal(create.status, 201);
  const created = await create.json() as { id: string; imageUrl: string };
  bannerIds.push(created.id);
  let publicRows = await (await fetch(`${origin}/banners`)).json() as Array<{ id: string; imageId?: string; sourcePath?: string }>;
  assert.ok(!publicRows.some((row) => row.id === created.id));
  assert.ok(publicRows.every((row) => !("sourcePath" in row) && !("imageId" in row)));
  assert.equal((await fetch(`${origin}${created.imageUrl.replace(/^\/api/, "")}`)).status, 404, "inactive images are not publicly served");
  const preview = await fetch(`${origin}/admin/banners/${created.id}/image`, { headers });
  assert.equal(preview.status, 200);
  assert.equal(preview.headers.get("content-type"), "image/webp");
  assert.equal((await sharp(Buffer.from(await preview.arrayBuffer())).metadata()).format, "webp");
  const badLink = await fetch(`${origin}/admin/banners/${created.id}`, {
    method: "PATCH", headers, body: JSON.stringify({ destination: "javascript:alert(1)" }),
  });
  assert.equal(badLink.status, 400);
  const activate = await fetch(`${origin}/admin/banners/${created.id}`, {
    method: "PATCH", headers, body: JSON.stringify({ active: true, titleEn: "Updated game banner" }),
  });
  assert.equal(activate.status, 200);
  publicRows = await (await fetch(`${origin}/banners`)).json() as typeof publicRows;
  assert.ok(publicRows.some((row) => row.id === created.id));
  assert.equal((await fetch(`${origin}${created.imageUrl.replace(/^\/api/, "")}`)).status, 200);
  const [persisted] = await db.select().from(promotionalBanners).where(eq(promotionalBanners.id, created.id));
  assert.equal(persisted?.titleEn, "Updated game banner");
  const duplicateOrder = await fetch(`${origin}/admin/banners/reorder`, {
    method: "PUT", headers, body: JSON.stringify({ ids: [created.id, created.id] }),
  });
  assert.equal(duplicateOrder.status, 400);
  const order = [...initial.map((row) => row.id), created.id];
  const reordered = await fetch(`${origin}/admin/banners/reorder`, {
    method: "PUT", headers, body: JSON.stringify({ ids: order }),
  });
  assert.equal(reordered.status, 200);
  assert.deepEqual((await reordered.json() as Array<{ id: string }>).map((row) => row.id), order);
  const missingId = await fetch(`${origin}/admin/banners/reorder`, {
    method: "PUT", headers, body: JSON.stringify({ ids: [created.id] }),
  });
  assert.equal(missingId.status, 409);
  const removed = await fetch(`${origin}/admin/banners/${created.id}`, { method: "DELETE", headers });
  assert.equal(removed.status, 200);
  assert.ok(!(await (await fetch(`${origin}/admin/banners`, { headers })).json() as Array<{ id: string }>).some((row) => row.id === created.id),
    "deleted banners are not recreated by bootstrap");
});
