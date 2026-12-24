import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { errorMessage, type DiscoverFilters, type PlanFilters } from "@vibes/shared";
import { api } from "./supabase";
import { toast } from "./toast";

export const useCatalog = () => useQuery({ queryKey: ["catalog"], queryFn: () => api.catalog(), staleTime: Infinity });
export const useMe = (enabled = true) => useQuery({ queryKey: ["me"], queryFn: () => api.myProfile(), staleTime: 60_000, enabled });
export const usePreferences = () => useQuery({ queryKey: ["preferences"], queryFn: () => api.preferences() });
export const useUnread = () => useQuery({ queryKey: ["unread"], queryFn: () => api.unread(), refetchInterval: 300_000 });
export const useMyVibes = () => useQuery({ queryKey: ["vibes"], queryFn: () => api.myVibes(), refetchInterval: 300_000 });
export const useDiscover = (f: DiscoverFilters) => useQuery({ queryKey: ["discover", f], queryFn: () => api.discover(f), refetchInterval: 300_000, placeholderData: (p) => p });
export const useFeed = () => useQuery({ queryKey: ["feed"], queryFn: () => api.feed() });
export const usePerson = (id: string) => useQuery({ queryKey: ["person", id], queryFn: () => api.person(id), retry: false });
export const useSparks = () => useQuery({ queryKey: ["sparks"], queryFn: () => api.sparks() });
export const usePlans = (f: PlanFilters) => useQuery({ queryKey: ["plans", f], queryFn: () => api.plans(f), placeholderData: (p) => p });
export const useMyPlans = () => useQuery({ queryKey: ["my-plans"], queryFn: () => api.myPlans() });
export const usePlan = (id: string) => useQuery({ queryKey: ["plan", id], queryFn: () => api.plan(id), retry: false });
export const useConversations = () => useQuery({ queryKey: ["conversations"], queryFn: () => api.conversations() });
export const useNotifications = () => useQuery({ queryKey: ["notifications"], queryFn: () => api.notifications() });

/** Runs a change, refreshes what it touches, and shows what went wrong if it fails. */
export function useAction<A, R>(fn: (a: A) => Promise<R>, opts: { refresh?: QueryKey[]; done?: string | ((r: R, a: A) => string | undefined); onDone?: (r: R, a: A) => void } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r, a) => {
      for (const k of opts.refresh ?? []) void qc.invalidateQueries({ queryKey: k });
      const text = typeof opts.done === "function" ? opts.done(r, a) : opts.done;
      if (text) toast(text);
      opts.onDone?.(r, a);
    },
    onError: (e) => toast(errorMessage(e)),
  });
}
export const PEOPLE_KEYS: QueryKey[] = [["discover"], ["person"], ["sparks"], ["feed"], ["unread"]];
export const PLAN_KEYS: QueryKey[] = [["plans"], ["my-plans"], ["plan"], ["feed"], ["conversations"]];
export const VIBE_KEYS: QueryKey[] = [["vibes"], ["discover"], ["feed"], ["unread"]];
