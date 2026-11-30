import { useEffect, useRef, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { Redirect, Route, Switch, useLocation, useSearch, Router as WouterRouter } from "wouter";
import { ClerkProvider, SignIn, SignUp, useClerk, useUser } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { arSA } from "@clerk/localizations";
import { ErrorBoundary, type ErrorFallbackProps } from "@/components/error-boundary";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CartProvider } from "@/lib/cart";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { Layout } from "@/components/shop/layout";
import Home from "@/pages/home";
import Games from "@/pages/games";
import Offers from "@/pages/offers";
import GamePage from "@/pages/game";
import Cart from "@/pages/cart";
import Checkout from "@/pages/checkout";
import Faq from "@/pages/faq";
import Contact from "@/pages/contact";
import ReviewsPage from "@/pages/reviews";
import AdminReviewsPage from "@/pages/admin-reviews";
import AdminDashboardPage from "@/pages/admin-dashboard";
import AdminOrdersPage from "@/pages/admin-orders";
import OrderStatusPage from "@/pages/order-status";
import OrderTrackingPage from "@/pages/order-tracking";
import AccountPage from "@/pages/account";
import NotFound from "@/pages/not-found";
import { usePageMeta } from "@/lib/format";

const queryClient = new QueryClient();
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY for administrator sign-in.");
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/images/celestia-logo.png`,
  },
  variables: {
    colorPrimary: "#dc86a2",
    colorForeground: "#54253a",
    colorMutedForeground: "#826d77",
    colorDanger: "#b42318",
    colorBackground: "#fffaf7",
    colorInput: "#fffdfb",
    colorInputForeground: "#54253a",
    colorNeutral: "#54253a",
    fontFamily: "'Nunito Sans', sans-serif",
    borderRadius: "1rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-[hsl(var(--card))] rounded-3xl w-[440px] max-w-full overflow-hidden border border-border shadow-xl",
    card: "!shadow-none !border-0 !bg-transparent",
    footer: "!shadow-none !border-0 !bg-transparent",
    headerTitle: "font-[Fraunces,serif] text-[hsl(var(--wine))]",
    headerSubtitle: "text-muted-foreground",
    formFieldLabel: "text-[hsl(var(--wine))]",
    formFieldInput: "rounded-xl bg-background text-foreground border-border",
    formButtonPrimary: "rounded-full bg-primary text-primary-foreground",
    footerActionLink: "text-[hsl(var(--wine))]",
    footerActionText: "text-muted-foreground",
    socialButtonsBlockButton: "rounded-full border-border bg-card",
  },
};

function stripBase(path: string) {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || "/" : path;
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const client = useQueryClient();
  const previousUserId = useRef<string | null | undefined>(undefined);

  useEffect(() => addListener(({ user }) => {
    const userId = user?.id ?? null;
    if (previousUserId.current !== undefined && previousUserId.current !== userId) {
      client.clear();
    }
    previousUserId.current = userId;
  }), [addListener, client]);

  return null;
}

function AdminSessionGuard() {
  const { isLoaded, user } = useUser();
  const { signOut } = useClerk();

  useEffect(() => {
    if (!isLoaded || !user) return;
    let active = true;

    void fetch("/api/admin/access", { credentials: "same-origin", cache: "no-store" })
      .then((response) => {
        if (active && (response.status === 401 || response.status === 403)) {
          void signOut({ redirectUrl: `${basePath}/` });
        }
      })
      .catch(() => {
        // A temporary network failure must not sign out the administrator.
      });

    return () => { active = false; };
  }, [isLoaded, user?.id, signOut]);

  return null;
}

function ClerkProviderWithRoutes({ children }: { children: ReactNode }) {
  const [, setLocation] = useLocation();
  const { lang, t } = useI18n();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
      localization={lang === "ar" ? {
        ...arSA,
        signIn: { ...(arSA.signIn ?? {}), start: { ...(arSA.signIn?.start ?? {}), title: t.auth.signInTitle, subtitle: t.auth.signInSubtitle } },
        signUp: { ...(arSA.signUp ?? {}), start: { ...(arSA.signUp?.start ?? {}), title: t.auth.signUpTitle, subtitle: t.auth.signUpSubtitle } },
      } : {
        signIn: { start: { title: t.auth.signInTitle, subtitle: t.auth.signInSubtitle } },
        signUp: { start: { title: t.auth.signUpTitle, subtitle: t.auth.signUpSubtitle } },
      }}
    >
      <ClerkQueryClientCacheInvalidator />
      <AdminSessionGuard />
      {children}
    </ClerkProvider>
  );
}

function authRedirectTarget(search: string) {
  const next = new URLSearchParams(search).get("next");
  return next === "/admin" || next === "/admin/orders" || next === "/admin/reviews"
    ? `${basePath}${next}`
    : `${basePath}/admin`;
}

function authRedirectQuery(search: string) {
  const next = new URLSearchParams(search).get("next");
  return next === "/admin" || next === "/admin/orders" || next === "/admin/reviews"
    ? `?next=${encodeURIComponent(next)}`
    : "";
}

function SignInPage() {
  const search = useSearch();
  const { t } = useI18n();
  usePageMeta(t.meta.signInTitle, t.meta.signInDesc, t.meta.suffix);
  const redirectQuery = authRedirectQuery(search);
  return (
    <div className="flex min-h-[65dvh] items-center justify-center px-4 py-10">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up${redirectQuery}`}
        forceRedirectUrl={authRedirectTarget(search)} />
    </div>
  );
}

function SignUpPage() {
  const search = useSearch();
  const { t } = useI18n();
  usePageMeta(t.meta.signUpTitle, t.meta.signUpDesc, t.meta.suffix);
  const redirectQuery = authRedirectQuery(search);
  return (
    <div className="flex min-h-[65dvh] items-center justify-center px-4 py-10">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in${redirectQuery}`}
        forceRedirectUrl={authRedirectTarget(search)} />
    </div>
  );
}

function Router() {
  return (
    <Layout>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={Home} />
          <Route path="/games" component={Games} />
          <Route path="/offers" component={Offers} />
          <Route path="/game/:slug">{(p) => <GamePage key={p.slug} />}</Route>
          <Route path="/shop"><Redirect to="/games" replace /></Route>
          <Route path="/categories"><Redirect to="/games" replace /></Route>
          <Route path="/product/:slug"><Redirect to="/games" replace /></Route>
          <Route path="/cart" component={Cart} />
          <Route path="/checkout" component={Checkout} />
          <Route path="/faq" component={Faq} />
          <Route path="/contact" component={Contact} />
          <Route path="/reviews" component={ReviewsPage} />
          <Route path="/admin" component={AdminDashboardPage} />
          <Route path="/admin/orders" component={AdminOrdersPage} />
          <Route path="/admin/reviews" component={AdminReviewsPage} />
          <Route path="/order-tracking" component={OrderTrackingPage} />
          <Route path="/order-status/:reference">{(p) => <OrderStatusPage reference={p.reference} />}</Route>
          <Route path="/admin/wallet"><Redirect to="/" replace /></Route>
          <Route path="/account" component={AccountPage} />
          <Route path="/wallet"><Redirect to="/" replace /></Route>
          <Route path="/sign-in/*?" component={SignInPage} />
          <Route path="/sign-up/*?" component={SignUpPage} />
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
    </Layout>
  );
}

function LocalizedFallback({ resetError }: ErrorFallbackProps) {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-md px-5 py-24 text-center" role="alert">
      <h1 className="text-3xl">{t.error.title}</h1>
      <p className="mt-2 text-muted-foreground">{t.error.body}</p>
      <button type="button" onClick={resetError} className="btn-rose mt-6 rounded-full px-6 py-3 font-bold" data-testid="button-error-retry">{t.error.retry}</button>
    </div>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location} FallbackComponent={LocalizedFallback}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <TooltipProvider>
          <MotionConfig reducedMotion="user">
            <CartProvider>
              <WouterRouter base={basePath}>
                <ClerkProviderWithRoutes>
                  <Router />
                </ClerkProviderWithRoutes>
              </WouterRouter>
            </CartProvider>
          </MotionConfig>
          <Toaster />
        </TooltipProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}

export default App;
