import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ScrollToTop } from "./components/ScrollToTop";
import { AppLayout } from "./components/AppLayout";

import Index from "./pages/Index";
import RequestsPage from "./pages/RequestsPage";
import PersonnelPage from "./pages/PersonnelPage";
import AdminPage from "./pages/AdminPage";
import NotFound from "./pages/NotFound";

export function AppRouter() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Index />} />
          <Route path="/requests" element={<RequestsPage />} />
          <Route path="/personnel" element={<PersonnelPage />} />
          <Route path="/admin" element={<AdminPage />} />
        </Route>
        {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}
export default AppRouter;
