import type { SupabaseClient } from "@supabase/supabase-js";
import { MESSAGE_PAGE } from "./constants";
import { planSchema, profileSchema, vibeSchema, type PlanInput, type ProfileInput, type VibeInput } from "./schemas";
import { deviceTimeZone } from "./time";
import type * as T from "./types";

// The one way both apps talk to the backend. Every call maps to a database
// function that checks who is asking, so nothing here is a security boundary.

export type DiscoverFilters = { radius_km?: number; category?: string | null; connection?: T.ConnectionType | null; when?: T.When; available_only?: boolean };
export type PlanFilters = { radius_km?: number; category?: string | null; when?: T.When };

export function createApi(db: SupabaseClient) {
  async function rpc<R>(fn: string, args: Record<string, unknown> = {}): Promise<R> {
    const { data, error } = await db.rpc(fn, args);
    if (error) throw error;
    return data as R;
  }
  const must = <R>(r: { data: R | null; error: unknown }): R => { if (r.error) throw r.error; return r.data as R; };

  return {
    // Reference data
    async catalog(): Promise<T.Catalog> {
      const [c, p, i] = await Promise.all([
        db.from("vibe_categories").select("*").eq("is_active", true).order("sort"),
        db.from("vibe_presets").select("id,name,category,emoji,color1,color2,is_featured,sort").eq("is_active", true).order("sort").order("name"),
        db.from("interests").select("*").order("sort"),
      ]);
      return { categories: must(c) as T.Category[], presets: must(p) as T.Preset[], interests: must(i) as T.Interest[] };
    },

    // Me
    myProfile: () => rpc<T.MyProfile | null>("my_profile"),
    saveProfile: (input: Partial<ProfileInput>) => rpc<T.MyProfile>("save_my_profile", { p: profileSchema.partial().parse(input) }),
    touchPresence: () => rpc<void>("touch_presence"),
    setLocation: (l: { lat: number; lng: number; label?: string | null }) =>
      rpc<void>("set_my_location", { p_lat: l.lat, p_lng: l.lng, p_area_label: l.label ?? null, p_tz: deviceTimeZone() }),
    clearLocation: () => rpc<void>("clear_my_location"),
    async preferences(): Promise<T.Preferences> {
      return must(await db.from("user_preferences").select("*").single()) as T.Preferences;
    },
    async updatePreferences(userId: string, patch: Partial<Omit<T.Preferences, "user_id" | "timezone">>): Promise<void> {
      must(await db.from("user_preferences").update(patch).eq("user_id", userId));
    },
    exportMyData: () => rpc<Record<string, unknown>>("export_my_data"),
    /** Removes photos first: files are not covered by the database cascade. */
    async deleteAccount(userId: string): Promise<void> {
      const files = must(await db.storage.from("avatars").list(userId, { limit: 100 })) ?? [];
      if (files.length) must(await db.storage.from("avatars").remove(files.map((f) => `${userId}/${f.name}`)));
      await rpc<void>("delete_my_account");
    },
    /** File names are random, so a photo address cannot be guessed from a profile id. */
    async uploadPhoto(userId: string, body: Blob | ArrayBuffer, contentType: string, name: string): Promise<string> {
      const path = `${userId}/${name}.${contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg"}`;
      must(await db.storage.from("avatars").upload(path, body, { contentType, cacheControl: "31536000" }));
      const old = (await db.storage.from("avatars").list(userId, { limit: 100 })).data?.map((f) => `${userId}/${f.name}`).filter((f) => f !== path) ?? [];
      if (old.length) await db.storage.from("avatars").remove(old);
      return path;
    },
    photoUrl: (path: string | null | undefined) => (path ? db.storage.from("avatars").getPublicUrl(path).data.publicUrl : null),

    // Vibes
    publishVibe(input: VibeInput) {
      const v = vibeSchema.parse(input);
      return rpc<T.Vibe>("publish_vibe", {
        p_title: v.title, p_category: v.category, p_slot: v.slot, p_tz: deviceTimeZone(), p_preset_id: v.preset_id ?? null,
        p_description: v.description || null, p_emoji: v.emoji ?? null, p_energy: v.energy, p_visibility: v.visibility,
        p_connection_types: v.connection_types ?? null, p_availability: v.availability,
        p_starts_at: v.slot === "custom" ? v.starts_at ?? null : null, p_ends_at: v.slot === "custom" ? v.ends_at ?? null : null,
      });
    },
    myVibes: () => rpc<T.MyVibe[]>("my_vibes"),
    updateVibe: (id: string, patch: { availability?: T.Availability; description?: string; visibility?: T.Vibe["visibility"] }) =>
      rpc<T.Vibe>("update_vibe", { p_vibe: id, p_availability: patch.availability ?? null, p_description: patch.description ?? null, p_visibility: patch.visibility ?? null }),
    cancelVibe: (id: string) => rpc<void>("cancel_vibe", { p_vibe: id }),

    // Discovery
    discover: (f: DiscoverFilters = {}, limit = 40, offset = 0) => rpc<T.Discovery>("discover_people", {
      p_radius_km: f.radius_km ?? null, p_category: f.category ?? null, p_connection: f.connection ?? null, p_when: f.when ?? "any",
      p_available_only: f.available_only ?? false, p_tz: deviceTimeZone(), p_limit: limit, p_offset: offset,
    }),
    pulse: () => rpc<Record<string, number>>("nearby_pulse"),
    passPerson: (id: string) => rpc<void>("pass_person", { p_user: id }),
    resetPasses: () => rpc<void>("reset_passes"),
    person: (id: string) => rpc<T.Person>("get_person", { p_user: id }),
    feed: () => rpc<T.FeedItem[]>("local_feed"),

    // Sparks
    sendSpark: (to: string, message?: string, vibeId?: string | null) =>
      rpc<{ status: "sent" | "connected"; conversation_id?: string }>("send_spark", { p_to: to, p_message: message || null, p_vibe_id: vibeId ?? null }),
    respondSpark: (id: string, accept: boolean) =>
      rpc<{ status: "connected" | "declined"; conversation_id?: string }>("respond_spark", { p_spark: id, p_accept: accept }),
    withdrawSpark: (id: string) => rpc<void>("withdraw_spark", { p_spark: id }),
    sparks: () => rpc<T.Sparks>("my_sparks"),
    removeConnection: (id: string) => rpc<void>("remove_connection", { p_user: id }),

    // Chat
    conversations: () => rpc<T.Conversation[]>("my_conversations"),
    async conversation(id: string): Promise<T.Conversation | null> {
      return (await rpc<T.Conversation[]>("my_conversations", { p_conversation: id }))[0] ?? null;
    },
    /** Newest first. Pass the oldest message you have to load the page before it. */
    async messages(conversationId: string, before?: { created_at: string; id: string }): Promise<T.Message[]> {
      let q = db.from("messages").select("id,conversation_id,sender_id,body,client_id,created_at").eq("conversation_id", conversationId)
        .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(MESSAGE_PAGE);
      if (before) q = q.or(`created_at.lt.${before.created_at},and(created_at.eq.${before.created_at},id.lt.${before.id})`);
      return must(await q) as T.Message[];
    },
    sendMessage: (conversationId: string, body: string, clientId: string) =>
      rpc<T.Message>("send_message", { p_conversation: conversationId, p_body: body, p_client_id: clientId }),
    deleteMessage: (id: string) => rpc<void>("delete_message", { p_message: id }),
    markConversationRead: (id: string) => rpc<void>("mark_conversation_read", { p_conversation: id }),
    muteConversation: (id: string, muted: boolean) => rpc<void>("mute_conversation", { p_conversation: id, p_muted: muted }),

    // Plans
    plans: (f: PlanFilters = {}) => rpc<{ needs_location: boolean; radius_km?: number; plans: T.Plan[] }>("browse_plans", {
      p_radius_km: f.radius_km ?? null, p_category: f.category ?? null, p_when: f.when ?? "any", p_tz: deviceTimeZone(),
    }),
    myPlans: () => rpc<T.Plan[]>("my_plans"),
    plan: (id: string) => rpc<T.PlanDetail>("get_plan", { p_plan: id }),
    createPlan(input: PlanInput) {
      const p = planSchema.parse(input);
      return rpc<T.PlanDetail>("create_plan", {
        p_title: p.title, p_category: p.category, p_starts_at: p.starts_at, p_ends_at: p.ends_at, p_area_label: p.area_label,
        p_description: p.description || null, p_max: p.max_participants, p_approval: p.approval_required, p_visibility: p.visibility,
        p_meeting_point: p.meeting_point || null, p_meeting_notes: p.meeting_notes || null, p_lat: p.lat ?? null, p_lng: p.lng ?? null,
      });
    },
    updatePlan: (id: string, patch: Partial<Omit<PlanInput, "lat" | "lng" | "visibility" | "category">>) => rpc<T.PlanDetail>("update_plan", { p_plan: id, p: patch }),
    cancelPlan: (id: string, reason?: string) => rpc<void>("cancel_plan", { p_plan: id, p_reason: reason || null }),
    joinPlan: (id: string, note?: string) => rpc<T.PlanDetail>("join_plan", { p_plan: id, p_note: note || null }),
    leavePlan: (id: string) => rpc<void>("leave_plan", { p_plan: id }),
    respondToRequest: (planId: string, userId: string, approve: boolean) => rpc<T.PlanDetail>("respond_to_request", { p_plan: planId, p_user: userId, p_approve: approve }),
    removeFromPlan: (planId: string, userId: string) => rpc<T.PlanDetail>("remove_from_plan", { p_plan: planId, p_user: userId }),
    togglePlanInterest: (id: string) => rpc<boolean>("toggle_plan_interest", { p_plan: id }),
    inviteSuggestions: (id: string) => rpc<T.InviteSuggestion[]>("invite_suggestions", { p_plan: id }),
    inviteToPlan: (planId: string, userId: string) => rpc<T.PlanDetail>("invite_to_plan", { p_plan: planId, p_user: userId }),

    // Notifications
    async notifications(limit = 60): Promise<T.Notification[]> {
      return must(await db.from("notifications").select("id,type,title,body,data,read_at,created_at").neq("type", "message")
        .order("created_at", { ascending: false }).limit(limit)) as T.Notification[];
    },
    markNotificationsRead: (ids?: string[]) => rpc<void>("mark_notifications_read", { p_ids: ids ?? null }),
    unread: () => rpc<T.UnreadCounts>("unread_counts"),
    registerDevice: (token: string, platform: "ios" | "android") => rpc<void>("register_device", { p_token: token, p_platform: platform }),
    unregisterDevice: (token: string) => rpc<void>("unregister_device", { p_token: token }),

    // Safety
    block: (id: string) => rpc<void>("block_user", { p_user: id }),
    unblock: (id: string) => rpc<void>("unblock_user", { p_user: id }),
    blocks: () => rpc<T.BlockedPerson[]>("my_blocks"),
    report: (type: T.ReportType, id: string, reason: T.ReportReason, details?: string) =>
      rpc<void>("report_content", { p_type: type, p_target: id, p_reason: reason, p_details: details || null }),

    // Moderation team
    adminOverview: () => rpc<T.AdminOverview>("admin_overview"),
    adminReports: (status: T.AdminReport["status"]) => rpc<T.AdminReport[]>("admin_reports", { p_status: status }),
    adminResolve: (id: string, action: T.ModerationAction, note?: string, days = 7) =>
      rpc<void>("admin_resolve_report", { p_report: id, p_action: action, p_note: note || null, p_days: days }),
    adminModerate: (userId: string, action: T.ModerationAction, note?: string, days = 7) =>
      rpc<void>("admin_moderate_user", { p_user: userId, p_action: action, p_note: note || null, p_days: days }),
    adminFindPeople: (query: string) => rpc<T.AdminPerson[]>("admin_find_people", { p_query: query }),
  };
}
export type Api = ReturnType<typeof createApi>;
