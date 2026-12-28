// Providers shared by every page. Route definitions live in AppRouter.tsx.
//
// This app is backed by Supabase (or its local demo store) and doesn't use
// the template's Nostr stack, so those providers are intentionally left out —
// it keeps the bundle small and page loads fast.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createHead, UnheadProvider } from '@unhead/react/client';
import { InferSeoMetaPlugin } from 'unhead/plugins';
import { Suspense } from 'react';
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppProvider } from '@/components/AppProvider';
import { AdminAuthProvider } from '@/components/AdminAuthProvider';
import { AppConfig } from '@/contexts/AppContext';
import { APP_RELAYS } from '@/lib/appRelays';
import AppRouter from './AppRouter';

const head = createHead({
  plugins: [
    InferSeoMetaPlugin(),
  ],
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 60000, // 1 minute
      gcTime: Infinity,
      // Fail once, fast, and show the reason. The default is 3 retries with
      // backoff, which (combined with the request timeout) could leave a page
      // loading for well over a minute when Supabase is slow or unreachable.
      retry: false,
    },
  },
});

const defaultConfig: AppConfig = {
  theme: "light",
  relayMetadata: APP_RELAYS,
  blossomServerMetadata: {
    servers: [],
    updatedAt: 0,
  },
  useAppBlossomServers: false,
};

export function App() {
  return (
    <UnheadProvider head={head}>
      <AppProvider storageKey="dutyhub:app-config" defaultConfig={defaultConfig}>
        <QueryClientProvider client={queryClient}>
          <AdminAuthProvider>
            <TooltipProvider>
              <Toaster />
              <Suspense>
                <AppRouter />
              </Suspense>
            </TooltipProvider>
          </AdminAuthProvider>
        </QueryClientProvider>
      </AppProvider>
    </UnheadProvider>
  );
}

export default App;
