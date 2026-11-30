import { useEffect, useRef, useState, type FormEvent } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import {
  completeAdminBannerUpload, createAdminBanner, getGetAdminBannerImageUrl, requestAdminBannerUpload, updateAdminBanner,
  type PromotionalBanner, type PromotionalBannerUploadInputContentType,
} from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";
import { ADMIN_BANNER_TEXT, bannerAssetUrl, bannerTarget } from "./banner-utils";

const TYPES: PromotionalBannerUploadInputContentType[] = ["image/jpeg", "image/png", "image/webp"];
const MAX = 8 * 1024 * 1024;

export function adminBannerImage(b: PromotionalBanner) {
  const version = b.imageUrl.includes("?") ? `?${b.imageUrl.split("?")[1]}` : "";
  return b.imageUrl.startsWith("/images/") ? bannerAssetUrl(b.imageUrl) : bannerAssetUrl(`${getGetAdminBannerImageUrl(b.id)}${version}`);
}

async function uploadImage(file: File): Promise<string> {
  const req = await requestAdminBannerUpload({ fileName: file.name.slice(0, 200) || "banner", contentType: file.type as PromotionalBannerUploadInputContentType, sizeBytes: file.size });
  const put = await fetch(req.uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
  if (!put.ok) throw new Error(`upload ${put.status}`);
  const done = await completeAdminBannerUpload(req.id);
  return done.imageId;
}

export function AdminBannerForm({ banner, onDone, onCancel }: { banner: PromotionalBanner | null; onDone: (msg: string) => void; onCancel: () => void }) {
  const { lang } = useI18n();
  const tx = ADMIN_BANNER_TEXT[lang];
  const [titleEn, setTitleEn] = useState(banner?.titleEn ?? "");
  const [titleAr, setTitleAr] = useState(banner?.titleAr ?? "");
  const [destination, setDestination] = useState(banner?.destination ?? "");
  const [active, setActive] = useState(banner?.active ?? true);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [phase, setPhase] = useState<"idle" | "uploading" | "saving">("idle");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!TYPES.includes(f.type as PromotionalBannerUploadInputContentType)) { setError(tx.badType); return; }
    if (f.size > MAX || f.size < 1) { setError(tx.tooBig); return; }
    setError("");
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };
  const clearFile = () => { setFile(null); setPreview(null); if (inputRef.current) inputRef.current.value = ""; };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const en = titleEn.trim(), ar = titleAr.trim(), dest = destination.trim();
    if (!en || !ar) return setError(tx.needTitles);
    if (dest && !bannerTarget(dest)) return setError(tx.destinationBad);
    if (!banner && !file) return setError(tx.needImage);
    setError("");
    try {
      let imageId: string | undefined;
      if (file) { setPhase("uploading"); imageId = await uploadImage(file); }
      setPhase("saving");
      const base = { titleEn: en, titleAr: ar, destination: dest || null, active };
      if (banner) await updateAdminBanner(banner.id, imageId ? { ...base, imageId } : base);
      else await createAdminBanner({ ...base, imageId: imageId as string });
      onDone(tx.saved);
    } catch {
      setError(tx.failed);
      setPhase("idle");
    }
  };

  const busy = phase !== "idle";
  const shown = preview ?? (banner ? adminBannerImage(banner) : null);

  return (
    <form onSubmit={submit} className="mt-4 rounded-[1.6rem] border border-border bg-[linear-gradient(135deg,hsl(346_72%_96%),hsl(30_60%_99%))] p-4 sm:p-5" data-testid="form-banner">
      <h3 className="text-xl">{banner ? tx.editTitle : tx.newTitle}</h3>
      <div className="mt-4 grid gap-4 md:grid-cols-[1.1fr_1fr]">
        <div>
          <p className="text-sm font-bold text-[hsl(var(--wine))]">{tx.image}</p>
          <div className="promo-admin-thumb mt-2 grid aspect-[8/3] place-items-center overflow-hidden rounded-2xl border border-border">
            {shown ? <img src={shown} alt="" className="h-full w-full object-contain" data-testid="img-banner-preview" />
              : <ImagePlus className="h-8 w-8 text-[hsl(var(--rose))]" />}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{tx.imageHint}</p>
          {banner && !file && <p className="mt-1 text-xs text-muted-foreground">{tx.current}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id="banner-file"
              onChange={(e) => pick(e.target.files?.[0])} disabled={busy} data-testid="input-banner-file" />
            <label htmlFor="banner-file" className="btn-outline inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold">
              <ImagePlus className="h-3.5 w-3.5" />{file || banner ? tx.replace : tx.choose}
            </label>
            {file && (
              <button type="button" onClick={clearFile} disabled={busy} className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-bold text-[hsl(var(--wine))] hover:bg-secondary" data-testid="button-banner-remove-file">
                <X className="h-3.5 w-3.5" />{tx.remove}
              </button>
            )}
          </div>
        </div>
        <div className="space-y-3">
          <label className="block text-sm font-bold text-[hsl(var(--wine))]">{tx.titleEn}
            <input dir="ltr" lang="en" className="form-input mt-1.5 font-normal" maxLength={120} value={titleEn} onChange={(e) => setTitleEn(e.target.value)} disabled={busy} data-testid="input-banner-title-en" />
          </label>
          <label className="block text-sm font-bold text-[hsl(var(--wine))]">{tx.titleAr}
            <input dir="rtl" lang="ar" className="form-input mt-1.5 font-normal" maxLength={120} value={titleAr} onChange={(e) => setTitleAr(e.target.value)} disabled={busy} data-testid="input-banner-title-ar" />
          </label>
          <label className="block text-sm font-bold text-[hsl(var(--wine))]">{tx.destination}
            <input dir="ltr" className="form-input mt-1.5 font-normal" maxLength={2048} placeholder="/game/…" value={destination} onChange={(e) => setDestination(e.target.value)} disabled={busy} data-testid="input-banner-destination" />
            <span className="mt-1 block text-xs font-normal text-muted-foreground">{tx.destinationHint}</span>
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold text-[hsl(var(--wine))]">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} disabled={busy} className="h-4 w-4 accent-[hsl(var(--wine))]" data-testid="checkbox-banner-active" />
            {tx.activeLabel}
          </label>
        </div>
      </div>
      {error && <p role="alert" className="mt-3 rounded-2xl bg-[hsl(356_80%_96%)] px-4 py-2.5 text-sm text-[hsl(var(--destructive))]" data-testid="status-banner-form-error">{error}</p>}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className="btn-outline rounded-full px-5 py-2.5 text-sm font-bold" data-testid="button-banner-cancel">{tx.cancel}</button>
        <button type="submit" disabled={busy} className="btn-rose inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold disabled:opacity-70" data-testid="button-banner-save">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {phase === "uploading" ? tx.uploading : phase === "saving" ? tx.saving : tx.save}
        </button>
      </div>
    </form>
  );
}
