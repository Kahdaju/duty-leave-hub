import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ScrollToTop } from "./components/ScrollToTop";
import { AppLayout } from "./components/AppLayout";
import { RequireAdmin } from "./components/RequireAdmin";

import Index from "./pages/Index";
import RequestsPage from "./pages/RequestsPage";
import PersonnelPage from "./pages/PersonnelPage";
import NotFound from "./pages/NotFound";

export function AppRouter() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route element={<AppLayout />}>
          {/* Guests can view the schedule and request leave. */}
          <Route path="/" element={<Index />} />
          {/* Admin-only pages. */}
          <Route
            path="/requests"
            element={
              <RequireAdmin title="Leave requests">
                <RequestsPage />
              </RequireAdmin>
            }
          />
          <Route
            path="/personnel"
            element={
              <RequireAdmin title="Personnel">
                <PersonnelPage />
              </RequireAdmin>
            }
          />
        </Route>
        {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}
export default AppRouter;
