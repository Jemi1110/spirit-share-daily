import React from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Feed from "./pages/Feed";
import Library from "./pages/Library";
import BibleReader, { BibleStart } from "./pages/BibleReader";
import BookDetail from "./pages/BookDetail";
import Stats from "./pages/Stats";
import Friends from "./pages/Friends";
import Community from "./pages/Community";
import DevotionalDetail from "./pages/DevotionalDetail";
import BlogDetail from "./pages/BlogDetail";
import PartnerDetail from "./pages/PartnerDetail";
import SeriesDetail from "./pages/SeriesDetail";
import Profile from "./pages/Profile";
import PersonProfile from "./pages/PersonProfile";
import CollaborativeReader from "./pages/CollaborativeReader";
import Groups from "./pages/Groups";
import GroupDetail from "./pages/GroupDetail";
import GroupInvite from "./pages/GroupInvite";
import { RequireLogin } from "./components/RequireLogin";
import Credits from "./pages/Credits";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

// Error Boundary Component
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error?: Error }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('App Error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
          <h1 className="text-2xl font-medium">Algo falló en esta página</h1>
          <p className="text-muted-foreground">Recárgala para volver a intentarlo.</p>
          <Button onClick={() => window.location.reload()}>Recargar</Button>
        </div>
      );
    }

    return this.props.children;
  }
}

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/feed" element={<Feed />} />
            <Route path="/bible" element={<Library />} />
            <Route path="/bible/read" element={<BibleStart />} />
            <Route path="/bible/read/:bibleId/:chapterId" element={<BibleReader />} />
            <Route path="/books/:bookId" element={<BookDetail />} />
            <Route path="/stats" element={<RequireLogin><Stats /></RequireLogin>} />
            <Route path="/friends" element={<RequireLogin><Friends /></RequireLogin>} />
            <Route path="/people/:userId" element={<RequireLogin><PersonProfile /></RequireLogin>} />
            <Route path="/community" element={<Community />} />
            {/* They had a page each before */}
            <Route path="/devotionals" element={<Navigate to="/community" replace />} />
            <Route path="/devotionals/:id" element={<DevotionalDetail />} />
            <Route path="/prayer" element={<Navigate to="/community?ver=oracion" replace />} />
            <Route path="/blog" element={<Navigate to="/community" replace />} />
            <Route path="/blog/:id" element={<BlogDetail />} />
            <Route path="/series/:id" element={<SeriesDetail />} />
            <Route path="/partners/:id" element={<PartnerDetail />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/collaborative-reader/:documentId" element={<CollaborativeReader />} />
            <Route path="/collaborative-reader/:documentId/:sessionId" element={<CollaborativeReader />} />
            {/* Catch malformed collaborative reader URLs */}
            <Route path="/collaborative-reader/*" element={<CollaborativeReader />} />
            <Route path="/groups" element={<RequireLogin><Groups /></RequireLogin>} />
            <Route path="/groups/invite/:code" element={<RequireLogin><GroupInvite /></RequireLogin>} />
            <Route path="/groups/:groupId" element={<RequireLogin><GroupDetail /></RequireLogin>} />
            <Route path="/credits" element={<Credits />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
