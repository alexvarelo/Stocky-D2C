import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "sonner";
import PostNotifications from "./components/notifications/PostNotifications";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, Outlet, matchPath, useLocation } from "react-router-dom";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AuthProvider, useAuth } from "@/lib/auth";
import Auth from "./pages/Auth";
import NotFound from "./pages/NotFound";
import { Navbar } from "@/components/navigation/Navbar";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { inject } from "@vercel/analytics"
import { DashboardSkeleton } from "./components/dashboard/DashboardSkeleton";
import { StockyChat } from "./components/dashboard/StockyChat";
import { StockyLogo } from "@/components/brand/StockyLogo";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Footer } from "@/components/layout/Footer";
import { BottomNav } from "@/components/navigation/BottomNav";
import { PageBackdrop } from "@/components/backgrounds/PageBackdrop";
import { useBackground, useBackgroundImage, useForeground } from "@/hooks/useBackground";
import type { BackgroundScope } from "@/lib/backgrounds/settings";
import { cn } from "@/lib/utils";

import { StockyChatProvider, useStockyChat } from "@/contexts/StockyChatContext";

import { motion } from "framer-motion";
import { lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { LanguageSync } from "@/hooks/useLanguage";

// Pages load on demand so the first visit doesn't download every route.
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Portfolios = lazy(() => import("./pages/Portfolios"));
const PortfolioDetail = lazy(() => import("./pages/PortfolioDetail"));
const InstrumentPage = lazy(() => import("./pages/InstrumentPage").then((m) => ({ default: m.InstrumentPage })));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const PortfolioScenarios = lazy(() => import("./pages/PortfolioScenarios"));
const Learn = lazy(() => import("./pages/Learn"));
const LearnTrack = lazy(() => import("./pages/LearnTrack"));
const LearnLesson = lazy(() => import("./pages/LearnLesson"));
const Strategies = lazy(() => import("./pages/Strategies"));
const Watchlists = lazy(() => import("./pages/Watchlists"));
const WatchlistDetail = lazy(() => import("./pages/WatchlistDetail"));
const Compare = lazy(() => import("./pages/Compare"));
const UserProfile = lazy(() => import("./pages/UserProfile"));
const EditProfilePage = lazy(() => import("./pages/EditProfilePage"));
const SettingsPage = lazy(() => import("./pages/Settings"));
const DiscoverPage = lazy(() => import("./pages/Discover"));
const ArticlePage = lazy(() => import("./pages/ArticlePage").then((m) => ({ default: m.ArticlePage })));
const LegalPage = lazy(() => import("./pages/legal/LegalPage").then((m) => ({ default: m.LegalPage })));

function PageFallback() {
  const { t } = useTranslation();
  return (
    <div role="status" className="flex min-h-[40vh] items-center justify-center">
      <span className="sr-only">{t("status.loading")}</span>
      <span aria-hidden="true" className="h-6 w-6 animate-spin rounded-full border-2 border-muted border-t-foreground" />
    </div>
  );
}

// Once per page load. It used to run inside MainLayout on every render.
inject();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes before data becomes stale
      gcTime: 30 * 60 * 1000, // 30 minutes before inactive data is garbage collected
      refetchOnWindowFocus: false, // Don't refetch when window regains focus
      refetchOnMount: false, // Don't refetch when component mounts
      refetchOnReconnect: false, // Don't refetch on reconnect
      retry: 1, // Retry failed requests once
    },
  },
});

// Protected Route Component
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, userProfile, profileLoading } = useAuth();
  const location = useLocation();

  if (loading || (user && profileLoading)) {
    return <DashboardSkeleton />;
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (!userProfile && location.pathname !== "/onboarding") {
    return <Navigate to="/onboarding" replace />;
  }

  return <>{children}</>;
}

/** Pages that can have a photo behind them. */
function backgroundScopeFor(pathname: string): BackgroundScope | null {
  if (pathname === "/dashboard") return "dashboard";
  const portfolioId = matchPath("/portfolio/:portfolioId", pathname)?.params.portfolioId;
  return portfolioId ? `portfolio:${portfolioId}` : null;
}

// Shared shell for every signed-in page. Rendered once as a layout route, so
// navigating between pages keeps the navbar and the open chat mounted.
function MainLayout() {
  return (
    <StockyChatProvider>
      <MainLayoutShell />
    </StockyChatProvider>
  );
}

function MainLayoutShell() {
  const chat = useStockyChat();
  const isChatOpen = chat?.open ?? false;
  const setIsChatOpen = (open: boolean) => chat?.setOpen(open);
  const location = useLocation();
  const { t, i18n } = useTranslation();
  const { setting } = useBackground(backgroundScopeFor(location.pathname));
  const { missing, ...image } = useBackgroundImage(setting?.source);
  const { maskUrl } = useForeground(setting);
  const hasBackground = !!setting && !missing;

  return (
    <div className="min-h-screen flex w-full relative">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg focus:ring-2 focus:ring-ring"
      >
        {t("a11y.skipToContent")}
      </a>

      <Navbar />

      {/* A photo always gets the dark palette: white text is the only one that reads over any image. */}
      <div
        className={cn(
          "flex-1 flex flex-col min-w-0 pb-16 md:pb-0 pt-14 md:pt-0",
          hasBackground && "dark on-photo relative isolate text-foreground",
        )}
      >
        {hasBackground && <PageBackdrop setting={setting} {...image} maskUrl={maskUrl} />}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 py-6 sm:px-2 md:px-6 md:py-4 max-w-[2000px] mx-auto w-full focus:outline-none"
        >
          {/* Keyed by path so one broken page doesn't leave the error up after navigating away,
              and by language so numbers and dates re-render in the new locale. */}
          <ErrorBoundary key={`${location.pathname}:${i18n.resolvedLanguage}`}>
            <Suspense fallback={<PageFallback />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
        <Footer />
      </div>

      <BottomNav />

      {/* Stocky FAB */}
      <motion.button
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsChatOpen(true)}
        aria-label={t("chat.openAssistant")}
        aria-haspopup="dialog"
        className="fixed bottom-24 md:bottom-8 right-6 md:right-8 z-50 rounded-2xl shadow-lg shadow-gray-900/20 overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <StockyLogo variant="ink" size={52} className="block" />
      </motion.button>

      <StockyChat open={isChatOpen} onOpenChange={setIsChatOpen} draft={chat?.draft} />
    </div>
  );
}

/**
 * Full-screen layout for lessons ("focus mode"): no sidebar, footer, bottom tabs or floating chat
 * button. The page brings its own top and bottom bars; the chat stays available through context.
 */
function FocusLayout() {
  return (
    <StockyChatProvider>
      <FocusLayoutShell />
    </StockyChatProvider>
  );
}

function FocusLayoutShell() {
  const chat = useStockyChat();
  const location = useLocation();
  const { i18n } = useTranslation();

  return (
    <div className="min-h-[100svh] w-full bg-background">
      <ErrorBoundary key={`${location.pathname}:${i18n.resolvedLanguage}`}>
        <Suspense fallback={<PageFallback />}>
          <Outlet />
        </Suspense>
      </ErrorBoundary>
      <StockyChat open={chat?.open ?? false} onOpenChange={(open) => chat?.setOpen(open)} draft={chat?.draft} />
    </div>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <ThemeProvider>
        <SidebarProvider>
          <TooltipProvider>
            <LanguageSync />
            <PostNotifications />
            <Toaster />
            <Sonner position="top-right" richColors />
            <BrowserRouter>
              <Suspense fallback={<PageFallback />}>
                <Routes>
                  <Route path="/auth" element={<Auth />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                  {/* Public, so they can be read before signing up. */}
                  <Route path="/legal/:doc" element={<LegalPage />} />
                  <Route
                    path="/onboarding"
                    element={
                      <ProtectedRoute>
                        <Onboarding />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="/" element={<Navigate to="/dashboard" replace />} />
                  <Route
                    element={
                      <ProtectedRoute>
                        <MainLayout />
                      </ProtectedRoute>
                    }
                  >
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/portfolios" element={<Portfolios />} />
                    <Route path="/portfolio/:portfolioId" element={<PortfolioDetail />} />
                    <Route path="/portfolio/:portfolioId/scenarios" element={<PortfolioScenarios />} />
                    <Route path="/strategies" element={<Strategies />} />
                    <Route path="/learn" element={<Learn />} />
                    <Route path="/learn/:trackId" element={<LearnTrack />} />
                    <Route path="/watchlists" element={<Watchlists />} />
                    <Route path="/watchlist/:id" element={<WatchlistDetail />} />
                    <Route path="/article/:id" element={<ArticlePage />} />
                    <Route path="/user/:userId" element={<UserProfile />} />
                    <Route path="/accounts/edit" element={<EditProfilePage />} />
                    <Route path="/discover" element={<DiscoverPage />} />
                    {/* Old links to the removed Market Research page land on Discovery. */}
                    <Route path="/market-research" element={<Navigate to="/discover" replace />} />
                    <Route path="/instrument/:ticker" element={<InstrumentPage />} />
                    <Route path="/compare" element={<Compare />} />
                    <Route path="/settings" element={<SettingsPage />} />
                  </Route>
                  <Route
                    element={
                      <ProtectedRoute>
                        <FocusLayout />
                      </ProtectedRoute>
                    }
                  >
                    <Route path="/learn/:trackId/:lessonId" element={<LearnLesson />} />
                  </Route>
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </TooltipProvider>
        </SidebarProvider>
      </ThemeProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
