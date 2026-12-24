import type { Message } from "@vibes/shared";
import * as SecureStore from "expo-secure-store";
import { mergeMessages } from "@/lib/messages";
import { secureStore } from "@/lib/session-store";
import { spread } from "@/lib/spread";

const box = (SecureStore as unknown as { box: Map<string, string> }).box;
describe("session storage", () => {
  it("keeps sessions larger than one keychain entry, and leaves nothing behind", async () => {
    const long = "abc".repeat(2500);
    await secureStore.setItem("k", long);
    expect(await secureStore.getItem("k")).toBe(long);
    await secureStore.setItem("k", "short");
    expect(await secureStore.getItem("k")).toBe("short");
    expect(box.size).toBe(2);
    await secureStore.removeItem("k");
    expect(await secureStore.getItem("k")).toBeNull();
    expect(box.size).toBe(0);
  });
  it("treats a damaged session as signed out", async () => {
    await secureStore.setItem("k", "x".repeat(4000)); box.delete("k.1");
    expect(await secureStore.getItem("k")).toBeNull();
  });
});

const m = (id: string, at: string, x: Partial<Message> = {}): Message => ({ id, conversation_id: "c", sender_id: "me", body: id, client_id: null, created_at: `2026-01-01T10:${at}:00Z`, ...x });
it("shows each message once, newest first", () => {
  const list = mergeMessages([m("draft", "01", { client_id: "1", pending: true })], [m("saved", "01", { client_id: "1" }), m("older", "00")]);
  expect(list.map((x) => x.id)).toEqual(["saved", "older"]);
  expect(mergeMessages(list, [m("saved", "01", { client_id: "1" })])).toHaveLength(2);
  expect(mergeMessages(list, [m("lost", "02", { client_id: "2", failed: true })])[0]!.id).toBe("lost");
});
it("fans out map pins that share a square, and leaves single ones alone", () => {
  const cell = { lat: 51.5, lng: -0.1 }, [a, b, c] = spread([{ cell }, { cell }, { cell: { lat: 40, lng: 2 } }]);
  expect(a!.at).not.toEqual(b!.at);
  expect(c!.at).toEqual({ latitude: 40, longitude: 2 });
});
