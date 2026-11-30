import { randomUUID } from "node:crypto";
import { Router, type IRouter, type RequestHandler } from "express";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { promotionalBannerImages, promotionalBanners, promotionalBannerState } from "@workspace/db/schema";
import {
  CompleteAdminBannerUploadParams, CompleteAdminBannerUploadResponse,
  CreateAdminBannerBody, CreateAdminBannerResponse, DeleteAdminBannerParams,
  GetAdminBannerImageParams, GetAdminBannersResponse, GetPromotionalBannerImageParams,
  GetPromotionalBannersResponse, ReorderAdminBannersBody,
  RequestAdminBannerUploadBody, RequestAdminBannerUploadResponse,
  UpdateAdminBannerBody, UpdateAdminBannerParams, UpdateAdminBannerResponse,
} from "@workspace/api-zod";
import { requireStoreAdmin } from "../middlewares/storeAdmin";
import { HERO_BANNER_ARTWORK } from "../lib/hero-banner-artwork";
import {
  bannerStorage, isSafeBannerDestination, optimizeBannerImage, readBannerObject, writeBannerObject,
} from "../lib/promotional-banner-images";

const BUILTINS: Record<string, { width: number; height: number; objectPath?: string }> = {
  "genshin.jpg": { width: 720, height: 716 },
  "mlbb.jpg": { width: 500, height: 500 },
  "hsr.jpg": { width: 512, height: 512 },
  ...Object.fromEntries(HERO_BANNER_ARTWORK.map((art) => [art.key, art])),
};

async function ensureInitialBanners() {
  await db.transaction(async (tx) => {
    const initialized = await tx.insert(promotionalBannerState).values({ id: 1 })
      .onConflictDoNothing().returning({ id: promotionalBannerState.id });
    const [state] = await tx.select().from(promotionalBannerState).where(eq(promotionalBannerState.id, 1)).for("update");
    if (state!.heroArtworkConfigured) return;
    const legacy = await tx.select({ id: promotionalBanners.id }).from(promotionalBanners)
      .where(inArray(promotionalBanners.builtinImage, ["genshin.jpg", "mlbb.jpg", "hsr.jpg"]));
    // Upgrade the original starter slides once. Never repopulate an intentionally cleared collection.
    if (initialized.length || legacy.length) {
      if (legacy.length) await tx.delete(promotionalBanners).where(inArray(promotionalBanners.id, legacy.map((b) => b.id)));
      await tx.update(promotionalBanners).set({ position: sql`${promotionalBanners.position} + 6` });
      await tx.insert(promotionalBanners).values(HERO_BANNER_ARTWORK.map((art, position) => ({
        titleEn: art.titleEn, titleAr: art.titleAr, destination: art.destination,
        builtinImage: art.key, position, active: true,
      })));
    }
    await tx.update(promotionalBannerState).set({ heroArtworkConfigured: true }).where(eq(promotionalBannerState.id, 1));
  });
}

async function listBanners(admin: boolean) {
  const rows = await db.select({
    banner: promotionalBanners,
    width: promotionalBannerImages.width,
    height: promotionalBannerImages.height,
  }).from(promotionalBanners)
    .leftJoin(promotionalBannerImages, eq(promotionalBannerImages.id, promotionalBanners.imageId))
    .where(admin ? undefined : eq(promotionalBanners.active, true))
    .orderBy(asc(promotionalBanners.position), asc(promotionalBanners.createdAt), asc(promotionalBanners.id));
  return rows.map(({ banner, width, height }) => ({
    id: banner.id, titleEn: banner.titleEn, titleAr: banner.titleAr,
    destination: banner.destination, active: banner.active, position: banner.position,
    isBuiltin: Boolean(banner.builtinImage),
    width: width ?? BUILTINS[banner.builtinImage ?? ""]?.width ?? 1920,
    height: height ?? BUILTINS[banner.builtinImage ?? ""]?.height ?? 720,
    imageUrl: banner.builtinImage && !BUILTINS[banner.builtinImage]?.objectPath ? `/images/${banner.builtinImage}`
      : `/api/banners/${banner.id}/image?v=${banner.updatedAt.getTime()}`,
  }));
}

async function serveImage(id: string, admin: boolean, res: import("express").Response) {
  const [row] = await db.select({ path: promotionalBannerImages.objectPath, builtin: promotionalBanners.builtinImage })
    .from(promotionalBanners)
    .leftJoin(promotionalBannerImages, eq(promotionalBannerImages.id, promotionalBanners.imageId))
    .where(admin
      ? eq(promotionalBanners.id, id)
      : and(eq(promotionalBanners.id, id), eq(promotionalBanners.active, true)))
    .limit(1);
  const artwork = BUILTINS[row?.builtin ?? ""];
  const path = row?.path ?? artwork?.objectPath;
  if (!path) { res.status(404).end(); return; }
  const bytes = await readBannerObject(path);
  res.setHeader("Content-Type", artwork?.objectPath ? "image/jpeg" : "image/webp");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", admin ? "private, no-store" : "public, max-age=0, must-revalidate");
  res.send(bytes);
}

async function removeUnusedImage(id: string) {
  const [attached] = await db.select({ id: promotionalBanners.id }).from(promotionalBanners)
    .where(eq(promotionalBanners.imageId, id)).limit(1);
  if (attached) return;
  const [image] = await db.delete(promotionalBannerImages).where(eq(promotionalBannerImages.id, id)).returning();
  if (!image) return;
  await bannerStorage.deleteObjectEntity(image.sourcePath);
  if (image.objectPath) await bannerStorage.deleteObjectEntity(image.objectPath);
}

export function createBannersRouter(adminGuard: RequestHandler = requireStoreAdmin): IRouter {
  const router = Router();
  router.use("/admin", adminGuard);
  router.use(["/banners", "/admin/banners", "/admin/banner-images"], async (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    try { await ensureInitialBanners(); next(); }
    catch { res.status(503).json({ error: "banners_unavailable" }); }
  });

  router.get("/banners", async (_req, res) => {
    try { res.json(GetPromotionalBannersResponse.parse(await listBanners(false))); }
    catch { res.status(503).json({ error: "banners_unavailable" }); }
  });
  router.get("/admin/banners", async (_req, res) => {
    try { res.json(GetAdminBannersResponse.parse(await listBanners(true))); }
    catch { res.status(503).json({ error: "banners_unavailable" }); }
  });
  router.get("/banners/:id/image", async (req, res) => {
    const params = GetPromotionalBannerImageParams.safeParse(req.params);
    if (!params.success) { res.status(404).end(); return; }
    try { await serveImage(params.data.id, false, res); }
    catch { res.status(503).end(); }
  });
  router.get("/admin/banners/:id/image", async (req, res) => {
    const params = GetAdminBannerImageParams.safeParse(req.params);
    if (!params.success) { res.status(404).end(); return; }
    try { await serveImage(params.data.id, true, res); }
    catch { res.status(503).end(); }
  });

  router.post("/admin/banner-images", async (req, res) => {
    const body = RequestAdminBannerUploadBody.safeParse(req.body);
    if (!body.success) { res.status(400).json({ error: "invalid_banner_file" }); return; }
    try {
      const sourcePath = `/objects/uploads/${randomUUID()}`;
      const uploadUrl = await bannerStorage.getObjectEntityUploadURL(sourcePath);
      const [row] = await db.insert(promotionalBannerImages).values({
        sourcePath, contentType: body.data.contentType, sizeBytes: body.data.sizeBytes,
        adminUserId: res.locals.storeAdminUserId as string,
      }).returning();
      res.status(201).json(RequestAdminBannerUploadResponse.parse({ id: row!.id, uploadUrl }));
    } catch { res.status(503).json({ error: "banner_upload_unavailable" }); }
  });
  router.post("/admin/banner-images/:id/complete", async (req, res) => {
    const params = CompleteAdminBannerUploadParams.safeParse(req.params);
    if (!params.success) { res.status(400).json({ error: "invalid_banner_upload" }); return; }
    try {
      const result = await db.transaction(async (tx) => {
        const [row] = await tx.select().from(promotionalBannerImages).where(and(
          eq(promotionalBannerImages.id, params.data.id),
          eq(promotionalBannerImages.adminUserId, res.locals.storeAdminUserId as string),
        )).for("update").limit(1);
        if (!row) return null;
        if (row.objectPath) return { imageId: row.id, width: row.width!, height: row.height! };
        if (Date.now() - row.createdAt.getTime() > 24 * 60 * 60 * 1000) throw new Error("upload_expired");
        const raw = await readBannerObject(row.sourcePath);
        if (raw.length !== row.sizeBytes) throw new Error("image_size_mismatch");
        const optimized = await optimizeBannerImage(raw, row.contentType);
        const objectPath = `/objects/uploads/${randomUUID()}`;
        await writeBannerObject(objectPath, optimized.bytes);
        await tx.update(promotionalBannerImages).set({
          objectPath, width: optimized.width, height: optimized.height,
        }).where(eq(promotionalBannerImages.id, row.id));
        return { imageId: row.id, width: optimized.width, height: optimized.height, sourcePath: row.sourcePath };
      });
      if (!result) { res.status(404).json({ error: "banner_upload_not_found" }); return; }
      if ("sourcePath" in result) {
        void bannerStorage.deleteObjectEntity(result.sourcePath!).catch(() => req.log?.warn("Banner source cleanup failed"));
      }
      res.json(CompleteAdminBannerUploadResponse.parse(result));
    } catch { res.status(400).json({ error: "invalid_banner_image" }); }
  });

  router.post("/admin/banners", async (req, res) => {
    const body = CreateAdminBannerBody.safeParse(req.body);
    if (!body.success || !body.data.titleEn.trim() || !body.data.titleAr.trim()
      || !isSafeBannerDestination(body.data.destination)) {
      res.status(400).json({ error: "invalid_banner" }); return;
    }
    try {
      const id = await db.transaction(async (tx) => {
        await tx.select().from(promotionalBannerState).where(eq(promotionalBannerState.id, 1)).for("update");
        const [image] = await tx.select().from(promotionalBannerImages).where(and(
          eq(promotionalBannerImages.id, body.data.imageId),
          eq(promotionalBannerImages.adminUserId, res.locals.storeAdminUserId as string),
        )).limit(1);
        if (!image?.objectPath) return null;
        const [aggregate] = await tx.select({ count: sql<number>`count(*)::int`, max: sql<number>`coalesce(max(position), -1)::int` }).from(promotionalBanners);
        if ((aggregate?.count ?? 0) >= 50) return null;
        const [banner] = await tx.insert(promotionalBanners).values({
          ...body.data, titleEn: body.data.titleEn.trim(), titleAr: body.data.titleAr.trim(),
          destination: body.data.destination || null, position: (aggregate?.max ?? -1) + 1,
        }).returning({ id: promotionalBanners.id });
        return banner!.id;
      });
      if (!id) { res.status(400).json({ error: "image_not_ready_or_banner_limit" }); return; }
      res.status(201).json(CreateAdminBannerResponse.parse((await listBanners(true)).find((row) => row.id === id)));
    } catch { res.status(400).json({ error: "banner_could_not_be_created" }); }
  });

  router.put("/admin/banners/reorder", async (req, res) => {
    const body = ReorderAdminBannersBody.safeParse(req.body);
    if (!body.success || new Set(body.data.ids).size !== body.data.ids.length) {
      res.status(400).json({ error: "invalid_banner_order" }); return;
    }
    try {
      const saved = await db.transaction(async (tx) => {
        await tx.select().from(promotionalBannerState).where(eq(promotionalBannerState.id, 1)).for("update");
        const rows = await tx.select({ id: promotionalBanners.id }).from(promotionalBanners);
        if (rows.length !== body.data.ids.length || rows.some((row) => !body.data.ids.includes(row.id))) return false;
        for (const [position, id] of body.data.ids.entries()) {
          await tx.update(promotionalBanners).set({ position, updatedAt: new Date() }).where(eq(promotionalBanners.id, id));
        }
        return true;
      });
      if (!saved) { res.status(409).json({ error: "banner_list_changed" }); return; }
      res.json(await listBanners(true));
    } catch { res.status(503).json({ error: "banners_unavailable" }); }
  });
  router.patch("/admin/banners/:id", async (req, res) => {
    const params = UpdateAdminBannerParams.safeParse(req.params);
    const body = UpdateAdminBannerBody.safeParse(req.body);
    if (!params.success || !body.success || !Object.keys(body.data).length
      || body.data.titleEn?.trim() === "" || body.data.titleAr?.trim() === ""
      || !isSafeBannerDestination(body.data.destination)) {
      res.status(400).json({ error: "invalid_banner" }); return;
    }
    try {
      if (body.data.imageId) {
        const [image] = await db.select().from(promotionalBannerImages).where(and(
          eq(promotionalBannerImages.id, body.data.imageId),
          eq(promotionalBannerImages.adminUserId, res.locals.storeAdminUserId as string),
        )).limit(1);
        if (!image?.objectPath) { res.status(400).json({ error: "image_not_ready" }); return; }
      }
      const [previous] = await db.select({ imageId: promotionalBanners.imageId })
        .from(promotionalBanners).where(eq(promotionalBanners.id, params.data.id)).limit(1);
      const [saved] = await db.update(promotionalBanners).set({
        ...body.data,
        ...(body.data.titleEn === undefined ? {} : { titleEn: body.data.titleEn.trim() }),
        ...(body.data.titleAr === undefined ? {} : { titleAr: body.data.titleAr.trim() }),
        ...(body.data.destination === undefined ? {} : { destination: body.data.destination || null }),
        ...(body.data.imageId ? { builtinImage: null } : {}),
        updatedAt: new Date(),
      }).where(eq(promotionalBanners.id, params.data.id)).returning({ id: promotionalBanners.id });
      if (!saved) { res.status(404).json({ error: "banner_not_found" }); return; }
      if (previous?.imageId && body.data.imageId && previous.imageId !== body.data.imageId) {
        void removeUnusedImage(previous.imageId).catch(() => req.log?.warn("Replaced banner image cleanup failed"));
      }
      res.json(UpdateAdminBannerResponse.parse((await listBanners(true)).find((row) => row.id === saved.id)));
    } catch { res.status(400).json({ error: "banner_could_not_be_updated" }); }
  });
  router.delete("/admin/banners/:id", async (req, res) => {
    const params = DeleteAdminBannerParams.safeParse(req.params);
    if (!params.success) { res.status(404).end(); return; }
    try {
      const removed = await db.transaction(async (tx) => {
        await tx.select().from(promotionalBannerState).where(eq(promotionalBannerState.id, 1)).for("update");
        return tx.delete(promotionalBanners).where(eq(promotionalBanners.id, params.data.id))
          .returning({ id: promotionalBanners.id, imageId: promotionalBanners.imageId });
      });
      if (!removed.length) { res.status(404).json({ error: "banner_not_found" }); return; }
      if (removed[0]?.imageId) {
        void removeUnusedImage(removed[0].imageId).catch(() => req.log?.warn("Deleted banner image cleanup failed"));
      }
      res.json({ deleted: true });
    } catch { res.status(503).json({ error: "banners_unavailable" }); }
  });
  return router;
}
