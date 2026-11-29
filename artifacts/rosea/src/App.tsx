import { type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { Redirect, Route, Switch, useLocation, Router as WouterRouter } from "wouter";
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
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient();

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
              <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
                <Router />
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
