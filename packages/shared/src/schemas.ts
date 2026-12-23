import { z } from "zod";
import { MIN_AGE } from "./constants";
import { ageFrom } from "./time";

// Checked in the apps for quick feedback. The database checks everything again.

const connectionTypes = z.array(z.enum(["friends", "activities", "networking", "social"])).min(1, "Pick at least one");
const optionalText = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`).optional().or(z.literal(""));

export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email");
export const passwordSchema = z.string().min(8, "Use at least 8 characters").max(72, "Use at most 72 characters")
  .regex(/[a-zA-Z]/, "Add a letter").regex(/\d/, "Add a number");
export const signUpSchema = z.object({ email: emailSchema, password: passwordSchema });
export const signInSchema = z.object({ email: emailSchema, password: z.string().min(1, "Enter your password") });

export const birthdateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter your date of birth")
  .refine((v) => { const d = new Date(v + "T00:00:00Z"); return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v); }, "That date does not exist")
  .refine((v) => ageFrom(v) < 110, "Check the year")
  .refine((v) => ageFrom(v) >= MIN_AGE, `You must be ${MIN_AGE} or over to use Vibes`);

export const profileSchema = z.object({
  display_name: z.string().trim().min(1, "Add your first name").max(40, "Keep it under 40 characters"),
  birthdate: birthdateSchema.optional(),
  bio: optionalText(300), city: optionalText(60), gender: optionalText(40), pronouns: optionalText(30),
  photo_path: z.string().nullable().optional(),
  connection_types: connectionTypes.optional(),
  social_style: z.enum(["introvert", "ambivert", "extrovert"]).nullable().optional(),
  group_preference: z.enum(["one_to_one", "small_group", "big_group", "any"]).nullable().optional(),
  favourite_activities: z.array(z.string().trim().min(1).max(40)).max(8, "Up to 8").optional(),
  interests: z.array(z.string()).max(15, "Pick up to 15").optional(),
  prompts: z.array(z.object({ question: z.string().min(3).max(80), answer: z.string().trim().max(160, "Keep it under 160 characters") })).max(3).optional(),
});
export type ProfileInput = z.input<typeof profileSchema>;

export const vibeSchema = z.object({
  title: z.string().trim().min(2, "Give your vibe a name").max(60, "Keep it under 60 characters"),
  category: z.string().min(1, "Pick a category"),
  preset_id: z.string().uuid().nullable().optional(),
  description: optionalText(200),
  emoji: z.string().max(12).nullable().optional(),
  energy: z.number().int().min(0).max(100).default(50),
  visibility: z.enum(["nearby", "connections"]).default("nearby"),
  connection_types: connectionTypes.optional(),
  availability: z.enum(["available", "maybe", "busy"]).default("available"),
  slot: z.enum(["hour", "tonight", "tomorrow", "weekend", "custom"]),
  starts_at: z.string().datetime().nullable().optional(),
  ends_at: z.string().datetime().nullable().optional(),
}).superRefine((v, ctx) => {
  if (v.slot !== "custom") return;
  const issue = (message: string, path = "ends_at") => ctx.addIssue({ code: "custom", message, path: [path] });
  if (!v.ends_at) return issue("Choose when your vibe ends");
  const start = Math.max(v.starts_at ? Date.parse(v.starts_at) : Date.now(), Date.now()), end = Date.parse(v.ends_at);
  if (end < start + 15 * 60_000) issue("A vibe lasts at least 15 minutes");
  else if (end > start + 72 * 3600_000) issue("A vibe lasts up to 3 days");
});
export type VibeInput = z.input<typeof vibeSchema>;

export const planSchema = z.object({
  title: z.string().trim().min(3, "Give your plan a name").max(80, "Keep it under 80 characters"),
  description: optionalText(1000),
  category: z.string().min(1, "Pick a category"),
  starts_at: z.string().datetime("Choose when it starts"),
  ends_at: z.string().datetime("Choose when it ends"),
  area_label: z.string().trim().min(2, "Add an area, such as a neighbourhood").max(60, "Keep it under 60 characters"),
  meeting_point: optionalText(200), meeting_notes: optionalText(500),
  max_participants: z.number().int().min(2, "At least two people").max(50, "At most 50 people").default(6),
  approval_required: z.boolean().default(true),
  visibility: z.enum(["nearby", "connections", "invite"]).default("nearby"),
  lat: z.number().min(-90).max(90).nullable().optional(), lng: z.number().min(-180).max(180).nullable().optional(),
}).refine((p) => Date.parse(p.ends_at) > Date.parse(p.starts_at), { message: "It has to end after it starts", path: ["ends_at"] })
  .refine((p) => Date.parse(p.ends_at) <= Date.parse(p.starts_at) + 4 * 86400_000, { message: "Plans last up to 4 days", path: ["ends_at"] });
export type PlanInput = z.input<typeof planSchema>;

export const sparkSchema = z.string().trim().max(200, "Keep it under 200 characters").refine((v) => !/(https?:\/\/|www\.)/i.test(v), "Links are not allowed in sparks");

/** First problem per field, ready to show next to it. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of error.issues) out[String(i.path[0] ?? "form")] ??= i.message;
  return out;
}
