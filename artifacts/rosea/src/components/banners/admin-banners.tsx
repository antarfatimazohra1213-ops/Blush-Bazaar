import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import {
  deleteAdminBanner, getGetAdminBannersQueryKey, getGetPromotionalBannersQueryKey, reorderAdminBanners, updateAdminBanner,
  useGetAdminBanners, type PromotionalBanner,
} from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";
import { ADMIN_BANNER_TEXT } from "./banner-utils";
import { AdminBannerForm, adminBannerImage } from "./admin-banner-form";

export default function AdminBanners() {
  const { lang } = useI18n();
  const tx = ADMIN_BANNER_TEXT[lang];
  const qc = useQueryClient();
  const query = useGetAdminBanners({
    query: { queryKey: getGetAdminBannersQueryKey(), retry: false, staleTime: 30_000, refetchOnWindowFocus: true },
    request: { cache: "no-store" },
  });
  const [editing, setEditing] = useState<PromotionalBanner | "new" | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const list = [...(query.data ?? [])].sort((a, b) => a.position - b.position);

  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: getGetAdminBannersQueryKey() }),
      qc.invalidateQueries({ queryKey: getGetPromotionalBannersQueryKey() }),
    ]);
  };
  const run = async (id: string, fn: () => Promise<unknown>, ok: string) => {
    setBusyId(id); setNotice(null);
    try { await fn(); await refresh(); setNotice({ ok: true, text: ok }); }
    catch { setNotice({ ok: false, text: tx.failed }); }
    finally { setBusyId(null); }
  };
  const move = (i: number, d: number) => {
    const ids = list.map((b) => b.id);
    const j = i + d;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    void run(list[i].id, () => reorderAdminBanners({ ids }), tx.reordered);
  };

  return (
    <section className="soft-card mt-5 rounded-3xl p-5 sm:p-6" aria-labelledby="h-admin-banners" data-testid="section-admin-banners">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 id="h-admin-banners" className="text-lg font-bold text-[hsl(var(--wine))]">{tx.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{tx.sub}</p>
        </div>
        {editing === null && (
          <button type="button" onClick={() => { setEditing("new"); setNotice(null); }} className="btn-rose inline-flex items-center gap-1.5 self-start rounded-full px-4 py-2 text-sm font-bold" data-testid="button-banner-add">
            <Plus className="h-4 w-4" />{tx.add}
          </button>
        )}
      </div>

      {editing !== null && (
        <AdminBannerForm
          key={editing === "new" ? "new" : editing.id}
          banner={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onDone={(msg) => { setEditing(null); setNotice({ ok: true, text: msg }); void refresh(); }}
        />
      )}

      <div aria-live="polite">
        {notice && (
          <p className={`mt-4 rounded-2xl px-4 py-2.5 text-sm ${notice.ok ? "bg-emerald-50 text-emerald-900" : "bg-[hsl(356_80%_96%)] text-[hsl(var(--destructive))]"}`} data-testid="status-banner-notice">{notice.text}</p>
        )}
      </div>

      {query.isLoading ? (
        <div className="mt-4 space-y-2" aria-busy="true">
          <p className="sr-only">{tx.loading}</p>
          {[0, 1].map((i) => <div key={i} className="h-20 rounded-2xl bg-secondary/70" />)}
        </div>
      ) : query.isError ? (
        <div role="alert" className="mt-4 rounded-2xl bg-secondary px-4 py-3 text-sm text-[hsl(var(--wine))]">
          {tx.loadError}
          <button type="button" onClick={() => void query.refetch()} className="btn-outline ms-3 rounded-full px-4 py-1.5 text-xs font-bold" data-testid="button-banner-retry">{tx.retry}</button>
        </div>
      ) : list.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-secondary px-4 py-3 text-sm text-[hsl(var(--wine))]" data-testid="status-banners-empty">{tx.empty}</p>
      ) : (
        <ol className="mt-4 space-y-2.5">
          {list.map((b, i) => {
            const busy = busyId === b.id;
            const anyBusy = busyId !== null;
            return (
              <li key={b.id} className={`rounded-2xl border border-border bg-card p-3 transition ${b.active ? "" : "opacity-75"}`} data-testid={`row-banner-${b.id}`}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="w-7 shrink-0 text-center font-serif text-sm text-[hsl(var(--rose))]">{tx.position(i + 1)}</span>
                    <div className="promo-admin-thumb h-14 w-28 shrink-0 overflow-hidden rounded-xl border border-border">
                      <img src={adminBannerImage(b)} alt="" className="h-full w-full object-contain" loading="lazy" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[hsl(var(--wine))]" dir="ltr">{b.titleEn}</p>
                      <p className="truncate text-sm text-foreground/80" dir="rtl" lang="ar">{b.titleAr}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span className={`rounded-full px-2 py-0.5 font-bold ${b.active ? "bg-emerald-50 text-emerald-900" : "bg-muted text-muted-foreground"}`}>{b.active ? tx.active : tx.inactive}</span>
                        {b.isBuiltin && <span className="rounded-full bg-secondary px-2 py-0.5 font-bold text-[hsl(var(--wine))]">{tx.builtin}</span>}
                        <span className="truncate" dir="ltr">{b.destination || tx.noLink}</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                    <IconBtn label={tx.up} disabled={anyBusy || i === 0} onClick={() => move(i, -1)} testId={`button-banner-up-${b.id}`}><ArrowUp className="h-4 w-4" /></IconBtn>
                    <IconBtn label={tx.down} disabled={anyBusy || i === list.length - 1} onClick={() => move(i, 1)} testId={`button-banner-down-${b.id}`}><ArrowDown className="h-4 w-4" /></IconBtn>
                    <IconBtn label={b.active ? tx.deactivate : tx.activate} disabled={anyBusy} onClick={() => void run(b.id, () => updateAdminBanner(b.id, { active: !b.active }), tx.updated)} testId={`button-banner-toggle-${b.id}`}>
                      {b.active ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </IconBtn>
                    <IconBtn label={tx.edit} disabled={anyBusy} onClick={() => { setEditing(b); setNotice(null); }} testId={`button-banner-edit-${b.id}`}><Pencil className="h-4 w-4" /></IconBtn>
                    <IconBtn label={tx.del} disabled={anyBusy} onClick={() => setConfirmId(b.id)} testId={`button-banner-delete-${b.id}`} danger><Trash2 className="h-4 w-4" /></IconBtn>
                  </div>
                </div>
                {confirmId === b.id && (
                  <div role="alertdialog" aria-label={tx.confirmDel} className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[hsl(356_80%_97%)] px-3 py-2.5">
                    <p className="text-sm font-semibold text-[hsl(var(--destructive))]">{tx.confirmDel}</p>
                    <div className="flex gap-2">
                      <button type="button" disabled={busy} onClick={() => setConfirmId(null)} className="btn-outline rounded-full px-4 py-1.5 text-xs font-bold" data-testid={`button-banner-delete-cancel-${b.id}`}>{tx.cancel}</button>
                      <button type="button" disabled={busy} onClick={() => void run(b.id, async () => { await deleteAdminBanner(b.id); setConfirmId(null); }, tx.deleted)}
                        className="rounded-full bg-[hsl(var(--destructive))] px-4 py-1.5 text-xs font-bold text-[hsl(var(--destructive-foreground))] disabled:opacity-60" data-testid={`button-banner-delete-confirm-${b.id}`}>{tx.confirmYes}</button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function IconBtn({ label, onClick, disabled, children, testId, danger }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode; testId: string; danger?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} data-testid={testId}
      className={`grid h-9 w-9 place-items-center rounded-full border border-border bg-card transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40 ${danger ? "text-[hsl(var(--destructive))]" : "text-[hsl(var(--wine))]"}`}>
      {children}
    </button>
  );
}
