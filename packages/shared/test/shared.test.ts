import { describe, expect, it } from "vitest";
import { ageFrom, birthdateSchema, distanceLabel, errorMessage, fieldErrors, notificationPath, passwordSchema, planSchema, planTime, sparkSchema, vibeSchema, vibeTimeLabel, vibeWindow, windowPreview } from "../src";

const d = (s: string) => new Date(s); // local time, no zone
const iso = (x: Date) => x.toISOString();

describe("vibeWindow", () => {
  it("next hour starts now", () => {
    const w = vibeWindow("hour", d("2026-06-10T14:20"));
    expect([w.start, w.end]).toEqual([d("2026-06-10T14:20"), d("2026-06-10T15:20")]);
  });
  it("tonight runs from 5 PM to 3 AM", () => {
    const w = vibeWindow("tonight", d("2026-06-10T14:20"));
    expect([w.start, w.end]).toEqual([d("2026-06-10T17:00"), d("2026-06-11T03:00")]);
  });
  it("tonight starts now once the evening has begun", () => {
    expect(vibeWindow("tonight", d("2026-06-10T21:00")).start).toEqual(d("2026-06-10T21:00"));
  });
  it("at 1 AM, tonight is still the night you are in", () => {
    const w = vibeWindow("tonight", d("2026-06-11T01:00"));
    expect([w.start, w.end]).toEqual([d("2026-06-11T01:00"), d("2026-06-11T03:00")]);
  });
  it("tomorrow is the next day", () => {
    const w = vibeWindow("tomorrow", d("2026-06-10T14:20"));
    expect([w.start, w.end]).toEqual([d("2026-06-11T06:00"), d("2026-06-12T03:00")]);
  });
  it.each([
    ["Monday", "2026-06-08T10:00", "2026-06-12T17:00"],
    ["Friday noon", "2026-06-12T12:00", "2026-06-12T17:00"],
    ["Saturday", "2026-06-13T12:00", "2026-06-13T12:00"],
    ["Sunday night", "2026-06-14T23:00", "2026-06-14T23:00"],
    ["Monday 1 AM", "2026-06-15T01:00", "2026-06-15T01:00"],
  ])("weekend from %s", (_, now, start) => {
    const w = vibeWindow("weekend", d(now));
    expect([w.start, w.end]).toEqual([d(start), d("2026-06-15T03:00")]);
  });
});

describe("labels", () => {
  const now = d("2026-06-10T14:00");
  it("counts the small hours as the night before", () => {
    const at = (s: string, from: string) => planTime(iso(d(s)), d(from));
    expect(at("2026-06-11T00:50", "2026-06-10T14:00")).toBe("Tonight, 12:50 AM");
    expect(at("2026-06-11T01:00", "2026-06-11T00:30")).toBe("Tonight, 1 AM");
    expect(at("2026-06-11T20:30", "2026-06-11T01:30")).toBe("Today, 8:30 PM");
    expect(at("2026-06-11T09:00", "2026-06-10T14:00")).toBe("Tomorrow, 9 AM");
    expect(at("2026-06-12T01:00", "2026-06-10T14:00")).toBe("Friday, 1 AM");
  });
  it("names a vibe's time", () => {
    const label = (slot: "hour" | "tonight" | "tomorrow" | "weekend" | "custom", a: string, b: string) => vibeTimeLabel({ slot, starts_at: iso(d(a)), ends_at: iso(d(b)) }, now);
    expect(label("hour", "2026-06-10T13:30", "2026-06-10T14:30")).toBe("30 min left");
    expect(label("tonight", "2026-06-10T17:00", "2026-06-11T03:00")).toBe("Tonight");
    expect(label("tomorrow", "2026-06-11T06:00", "2026-06-12T03:00")).toBe("Tomorrow");
    expect(vibeTimeLabel({ slot: "tomorrow", starts_at: iso(d("2026-06-11T06:00")), ends_at: iso(d("2026-06-12T03:00")) }, d("2026-06-11T01:30"))).toBe("Tomorrow"); // still up after midnight
    expect(label("weekend", "2026-06-12T17:00", "2026-06-15T03:00")).toBe("This weekend");
    expect(label("custom", "2026-06-12T09:30", "2026-06-12T12:00")).toBe("Friday, 9:30 AM");
    expect(label("hour", "2026-06-10T10:00", "2026-06-10T11:00")).toBe("Ended");
  });
  it("previews a window", () => {
    const w = vibeWindow("tonight", now);
    expect(windowPreview(w.start, w.end, now)).toBe("Tonight, 5 PM until 3 AM");
  });
  it("words distances without false precision", () => {
    expect(distanceLabel(0.5)).toBe("Under 1 km away");
    expect(distanceLabel(2.5)).toBe("About 2.5 km away");
    expect(distanceLabel(null)).toBeNull();
  });
});

describe("validation", () => {
  const years = (n: number, days = 0) => { const x = new Date(); x.setFullYear(x.getFullYear() - n); x.setDate(x.getDate() + days); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
  it("accepts 18 today, refuses the day before", () => {
    expect(birthdateSchema.safeParse(years(18)).success).toBe(true);
    expect(birthdateSchema.safeParse(years(18, 1)).success).toBe(false);
    expect(birthdateSchema.safeParse("2001-02-30").success).toBe(false);
  });
  it("counts age by calendar", () => {
    expect(ageFrom("2000-06-15", d("2026-06-14T12:00"))).toBe(25);
    expect(ageFrom("2000-06-15", d("2026-06-15T12:00"))).toBe(26);
  });
  it("wants a real password", () => {
    for (const p of ["short1", "allletters", "12345678"]) expect(passwordSchema.safeParse(p).success).toBe(false);
    expect(passwordSchema.safeParse("walkhome7").success).toBe(true);
  });
  it("checks custom vibe times", () => {
    const v = (h: number | null) => vibeSchema.safeParse({ title: "Walk", category: "wellness", slot: "custom", ends_at: h === null ? null : new Date(Date.now() + h * 3600_000).toISOString() });
    expect(v(null).success).toBe(false);
    expect(v(0.1).success).toBe(false);
    expect(v(3).success).toBe(true);
    expect(v(80).success).toBe(false);
  });
  it("reports one problem per field", () => {
    const r = planSchema.safeParse({ title: "x", category: "", area_label: "", starts_at: "2026-01-02T10:00:00Z", ends_at: "2026-01-02T09:00:00Z" });
    expect(Object.keys(fieldErrors(r.error!)).sort()).toEqual(expect.arrayContaining(["area_label", "category", "title"]));
  });
  it("keeps links out of sparks", () => {
    expect(sparkSchema.safeParse("see www.example.com").success).toBe(false);
    expect(sparkSchema.safeParse("Fancy a walk?").success).toBe(true);
  });
});

describe("messages people see", () => {
  it("shows database messages and hides technical ones", () => {
    expect(errorMessage({ code: "P0001", message: "This plan is full" })).toBe("This plan is full");
    expect(errorMessage({ code: "42501", message: "permission denied for table profiles" })).toBe("You do not have access to that.");
    expect(errorMessage({ code: "23514", message: "violates check constraint" })).toBe("Something went wrong. Please try again.");
  });
  it("routes notifications", () => {
    expect(notificationPath({ type: "message", data: { conversation_id: "c" } })).toBe("/chats/c");
    expect(notificationPath({ type: "plan_request", data: { plan_id: "p" } })).toBe("/plans/p");
    expect(notificationPath({ type: "spark_received", data: { user_id: "u" } })).toBe("/sparks");
  });
});
