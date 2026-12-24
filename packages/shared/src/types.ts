// What the database functions return. Both apps use these, so a change here shows up in both.

export type ConnectionType = "friends" | "activities" | "networking" | "social";
export type Slot = "hour" | "tonight" | "tomorrow" | "weekend" | "custom";
export type When = "any" | "now" | "tonight" | "tomorrow" | "weekend";
export type Availability = "available" | "maybe" | "busy";
export type Relationship = "self" | "none" | "spark_sent" | "spark_received" | "connected";

export type Category = { slug: string; name: string; emoji: string; color1: string; color2: string; sort: number; is_active: boolean };
export type Preset = { id: string; name: string; category: string; emoji: string | null; color1: string; color2: string; is_featured: boolean; sort: number };
export type Interest = { slug: string; name: string; emoji: string; category: string; sort: number };
export type Catalog = { categories: Category[]; presets: Preset[]; interests: Interest[] };

export type Prompt = { question: string; answer: string };

export type MyProfile = {
  id: string; display_name: string; birthdate: string; age: number; bio: string | null; photo_path: string | null;
  city: string | null; gender: string | null; pronouns: string | null; connection_types: ConnectionType[];
  social_style: "introvert" | "ambivert" | "extrovert" | null;
  group_preference: "one_to_one" | "small_group" | "big_group" | "any" | null;
  favourite_activities: string[]; verification: "none" | "verified"; role: "member" | "moderator" | "admin";
  status: "active" | "suspended" | "banned"; suspended_until: string | null; is_demo: boolean;
  interests: string[]; prompts: Prompt[];
  location: { area_label: string | null; updated_at: string; lat: number; lng: number } | null;
};

export type Preferences = {
  user_id: string; discoverable: boolean; show_online: boolean; show_distance: boolean; radius_km: number;
  notify_vibes: boolean; notify_plans: boolean; notify_plan_updates: boolean; notify_sparks: boolean; notify_messages: boolean;
  push_enabled: boolean; push_previews: boolean; timezone: string;
};

export type PersonCard = { id: string; name: string; age: number; photo_path: string | null; verified: boolean; online: boolean; is_demo: boolean };

export type Vibe = {
  id: string; title: string; description: string | null; emoji: string; category: string; category_name: string;
  color1: string; color2: string; preset_id: string | null; energy: number; visibility: "nearby" | "connections";
  connection_types: ConnectionType[]; availability: Availability; slot: Slot; starts_at: string; ends_at: string;
  is_live: boolean; created_at: string;
};
export type MyVibe = Vibe & { match_count: number };

/** Centre of a map square about 1 km wide. Never an exact position. */
export type Cell = { lat: number; lng: number };

export type DiscoveredPerson = PersonCard & {
  vibe: Vibe; score: number; same_vibe: boolean; shared_interests: string[]; distance_km: number | null; cell: Cell | null;
  bio: string | null; prompt: Prompt | null; relationship: Relationship;
};
export type Discovery = { needs_location: boolean; radius_km?: number; total?: number; more?: boolean; people: DiscoveredPerson[] };

export type Person = PersonCard & {
  bio: string | null; city: string | null; pronouns: string | null; connection_types: ConnectionType[];
  social_style: MyProfile["social_style"]; group_preference: MyProfile["group_preference"]; favourite_activities: string[];
  joined_at: string; interests: string[]; shared_interests: string[]; prompts: Prompt[]; favourite_vibes: string[]; vibes: Vibe[];
  mutual_connections: number; distance_km: number | null; relationship: Relationship; spark_id: string | null; conversation_id: string | null;
};

export type PlanStatus = "invited" | "requested" | "approved" | "declined" | "left" | "removed";
export type Plan = {
  id: string; title: string; description: string | null; category: string; category_name: string; emoji: string; color1: string; color2: string;
  starts_at: string; ends_at: string; area_label: string; max_participants: number; approval_required: boolean;
  visibility: "nearby" | "connections" | "invite"; status: "scheduled" | "cancelled" | "completed"; cancel_reason: string | null;
  under_review: boolean; created_at: string; host: PersonCard; going: number; interested: number; i_am_interested: boolean;
  my_status: PlanStatus | null; is_host: boolean; friends_going: PersonCard[]; distance_km: number | null; cell: Cell;
};
/** `private`, `conversation_id` and `participants` only come back for people who are going; `requests` and `invited` only for the host. */
export type PlanDetail = Plan & {
  private?: { meeting_point: string | null; meeting_notes: string | null };
  conversation_id?: string;
  participants?: (PersonCard & { role: "host" | "guest" })[];
  requests?: (PersonCard & { note: string | null; requested_at: string })[];
  invited?: PersonCard[];
};
export type InviteSuggestion = PersonCard & { connected: boolean; fits: boolean };

export type Spark = { id: string; message: string | null; created_at: string; person: PersonCard; vibe?: Vibe | null };
export type Connection = PersonCard & { since: string; conversation_id: string | null };
export type Sparks = { received: Spark[]; sent: Spark[]; connections: Connection[] };

export type Conversation = {
  id: string; kind: "direct" | "plan"; last_message_at: string; muted: boolean; can_send: boolean;
  person: PersonCard | null; their_last_read_at: string | null; vibe: Vibe | null;
  plan: { id: string; title: string; category: string; starts_at: string; status: Plan["status"]; color1: string; color2: string; emoji: string; going: number } | null;
  last_message: { body: string; sender_id: string | null; sender_name: string | null; created_at: string } | null;
  unread: number; members: Record<string, PersonCard> | null;
};
export type Message = { id: string; conversation_id: string; sender_id: string | null; body: string; client_id: string | null; created_at: string; pending?: boolean; failed?: boolean };

export type NotificationType =
  | "vibe_match" | "plan_nearby" | "plan_request" | "plan_approved" | "plan_declined" | "plan_invite" | "plan_joined" | "plan_updated"
  | "plan_cancelled" | "plan_reminder" | "plan_interest" | "spark_received" | "spark_accepted" | "message" | "safety";
export type Notification = {
  id: string; type: NotificationType; title: string; body: string | null; read_at: string | null; created_at: string;
  data: { vibe_id?: string; plan_id?: string; user_id?: string; conversation_id?: string; spark_id?: string; category?: string };
};
export type UnreadCounts = { notifications: number; sparks: number; messages: number };

export type FeedItem =
  | { kind: "plan"; at: string; plan: Plan }
  | { kind: "joined"; at: string; count: number; plan: Plan }
  | { kind: "vibe"; at: string; vibe: Vibe; person: PersonCard; distance_km: number | null; relationship: Relationship };

export type ReportType = "user" | "vibe" | "plan" | "message";
export type ReportReason = "harassment" | "spam" | "fake" | "underage" | "unsafe" | "inappropriate" | "other";
export type BlockedPerson = { id: string; name: string; blocked_at: string };

export type ModerationAction = "dismiss" | "warn" | "remove_content" | "restore_content" | "suspend" | "ban" | "reinstate" | "verify" | "unverify";
export type AdminReport = {
  id: string; target_type: ReportType; target_id: string; reason: ReportReason; details: string | null; snapshot: Record<string, string | null>;
  status: "open" | "resolved" | "dismissed"; created_at: string; reporter: string | null;
  reported: { id: string; name: string; status: MyProfile["status"]; suspended_until: string | null; verification: string } | null;
  content_state: string | null; reports_against: number; history: { action: ModerationAction; note: string | null; created_at: string }[];
};
export type AdminPerson = {
  id: string; name: string; city: string | null; status: MyProfile["status"]; role: MyProfile["role"]; suspended_until: string | null;
  verification: string; is_demo: boolean; created_at: string; reports_against: number;
};
export type AdminOverview = Record<"people" | "demo_people" | "live_vibes" | "upcoming_plans" | "open_reports" | "sparks_7d" | "connections_7d", number>;
