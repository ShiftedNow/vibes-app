"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Toaster } from "sonner";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 15_000, retry: (n, e) => n < 2 && !/^(P0|28|42)/.test((e as { code?: string }).code ?? "") } },
  }));
  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster position="top-center" toastOptions={{ classNames: { toast: "!rounded-2xl !border-0 !bg-ink !text-white !font-sans !shadow-lift !text-[15px]", actionButton: "!bg-white !text-ink !rounded-full !font-semibold !h-9 !px-4" } }} />
    </QueryClientProvider>
  );
}
