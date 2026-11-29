import { useClerk, useUser } from "@clerk/react";
import { Link } from "wouter";
import { useI18n } from "@/lib/i18n";
import { usePageMeta } from "@/lib/format";

export default function AccountPage() {
  const { t, lang } = useI18n();
  const { isLoaded, isSignedIn, user } = useUser();
  const { signOut } = useClerk();
  usePageMeta(t.meta.accountTitle, t.meta.accountDesc, t.meta.suffix);

  if (!isLoaded) {
    return <div className="mx-auto max-w-3xl px-5 py-16 text-center text-sm text-muted-foreground" role="status">{t.auth.accountSubtitle}</div>;
  }

  if (!isSignedIn || !user) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-12 sm:py-16">
        <section className="soft-card rounded-[2rem] p-7 text-center sm:p-10">
          <p className="eyebrow">{t.auth.account}</p>
          <h1 className="mt-2 text-3xl text-[hsl(var(--wine))] sm:text-4xl">{t.auth.guestTitle}</h1>
          <p className="mx-auto mt-3 max-w-lg text-sm text-muted-foreground">{t.auth.guestBody}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/sign-in" className="btn-outline rounded-full px-6 py-3 text-sm font-bold" data-testid="link-account-login">{t.auth.login}</Link>
            <Link href="/sign-up" className="btn-rose rounded-full px-6 py-3 text-sm font-bold" data-testid="link-account-register">{t.auth.register}</Link>
          </div>
        </section>
      </div>
    );
  }

  const email = user.primaryEmailAddress;
  const displayName = user.fullName || user.username || email?.emailAddress || t.auth.account;
  const verified = email?.verification?.status === "verified";
  const firstLetter = displayName.trim().charAt(0).toLocaleUpperCase(lang === "ar" ? "ar-DZ" : "en");

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 sm:py-14">
      <header className="text-center">
        <p className="eyebrow">{t.auth.account}</p>
        <h1 className="mt-2 text-4xl text-[hsl(var(--wine))] sm:text-5xl">{t.auth.accountTitle}</h1>
        <p className="mt-3 text-sm text-muted-foreground">{t.auth.accountSubtitle}</p>
      </header>
      <section className="soft-card mt-8 rounded-[2rem] p-6 sm:p-8" aria-label={t.auth.accountTitle}>
        <div className="flex items-center gap-4 border-b border-border/70 pb-6">
          {user.imageUrl ? (
            <img src={user.imageUrl} alt="" referrerPolicy="no-referrer" className="h-14 w-14 rounded-full border border-border object-cover" />
          ) : (
            <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-secondary text-xl font-semibold text-[hsl(var(--wine))]">{firstLetter}</span>
          )}
          <div className="min-w-0">
            <h2 className="truncate text-xl font-semibold text-[hsl(var(--wine))]">{displayName}</h2>
            {user.username && <p className="mt-1 truncate text-sm text-muted-foreground">@{user.username}</p>}
          </div>
        </div>
        <dl className="grid gap-4 pt-6 sm:grid-cols-[140px_1fr] sm:gap-x-5">
          <dt className="text-sm font-semibold text-[hsl(var(--wine))]">{t.auth.name}</dt>
          <dd className="break-words text-sm text-foreground/85">{displayName}</dd>
          {email && <>
            <dt className="text-sm font-semibold text-[hsl(var(--wine))]">{t.auth.email}</dt>
            <dd className="flex flex-wrap items-center gap-2 text-sm text-foreground/85">
              <bdi dir="ltr" className="break-all">{email.emailAddress}</bdi>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${verified ? "bg-secondary text-[hsl(var(--wine))]" : "bg-amber-100 text-amber-900"}`}>
                {verified ? t.auth.emailVerified : t.auth.emailUnverified}
              </span>
            </dd>
          </>}
        </dl>
      </section>
      <div className="mt-6 flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        <Link href="/" className="btn-outline rounded-full px-6 py-3 text-center text-sm font-bold" data-testid="link-account-home">{t.auth.backToStore}</Link>
        <button type="button" onClick={() => void signOut({ redirectUrl: "/" })}
          className="btn-rose rounded-full px-6 py-3 text-sm font-bold" data-testid="button-account-logout">
          {t.auth.logout}
        </button>
      </div>
    </div>
  );
}
