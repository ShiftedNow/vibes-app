import { useQuery, useQueryClient } from "@tanstack/react-query";
import { clockTime, dayLabel, errorMessage, icebreakersFor, joinChat, MESSAGE_PAGE, planTime, plural, type ChatRoom, type Message } from "@vibes/shared";
import { randomUUID } from "expo-crypto";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, EyeOff, MoreHorizontal, SendHorizontal } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, FlatList, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar, ReportSheet } from "@/components/people";
import { ActionSheet, Empty, IconButton, Loading, Screen, T } from "@/components/ui";
import { VibeTile } from "@/components/vibe-icon";
import { colors, EDGE, font } from "@/lib/look";
import { mergeMessages } from "@/lib/messages";
import { useAction, useMe } from "@/lib/queries";
import { api, supabase } from "@/lib/supabase";
import { toast } from "@/lib/toast";

export default function Chat() { const { id } = useLocalSearchParams<{ id: string }>(); return <Room key={id} id={id} />; }
function Room({ id }: { id: string }) {
  const router = useRouter(), qc = useQueryClient(), me = useMe().data!, info = useQuery({ queryKey: ["conversation", id], queryFn: () => api.conversation(id) });
  const [messages, setMessages] = useState<Message[]>([]), [loaded, setLoaded] = useState(false), [more, setMore] = useState(false), [text, setText] = useState(""), [typing, setTyping] = useState(false), [present, setPresent] = useState<string[]>([]), [readAt, setReadAt] = useState<string | null>(null);
  const [picked, setPicked] = useState<Message | null>(null), [report, setReport] = useState<Message | null>(null), [menu, setMenu] = useState(false), room = useRef<ChatRoom | null>(null), busy = useRef(false);
  const add = useCallback((m: Message[]) => setMessages((old) => mergeMessages(old, m)), []);
  const markRead = useCallback(() => { if (AppState.currentState === "background") return; void api.markConversationRead(id).then(() => { for (const k of ["unread", "conversations"]) void qc.invalidateQueries({ queryKey: [k] }); }).catch(() => {}); }, [id, qc]);
  useEffect(() => {
    let off = false, first = true, quiet: ReturnType<typeof setTimeout>;
    const load = () => api.messages(id).then((page) => { if (off) return; add(page); if (first) { first = false; setMore(page.length === MESSAGE_PAGE); setLoaded(true); } markRead(); }).catch((e) => { if (!off) { setLoaded(true); toast(errorMessage(e)); } });
    void load();
    void supabase.realtime.setAuth().then(() => { if (off) return; room.current = joinChat(supabase, id, me.id, {
      onMessage: (m) => { add([m]); if (m.sender_id !== me.id) { setTyping(false); markRead(); } }, onRead: (u, at) => { if (u !== me.id) setReadAt(at); },
      onTyping: (u) => { if (u === me.id) return; setTyping(true); clearTimeout(quiet); quiet = setTimeout(() => setTyping(false), 3500); }, onPresent: setPresent, onReady: () => void load() }); });
    const app = AppState.addEventListener("change", (s) => { if (s === "active") void load(); });
    return () => { off = true; clearTimeout(quiet); room.current?.leave(); app.remove(); };
  }, [id, me.id, add, markRead]);
  async function older() {
    const last = messages.findLast((m) => !m.pending && !m.failed); if (!more || busy.current || !last) return;
    busy.current = true; try { const page = await api.messages(id, last); setMore(page.length === MESSAGE_PAGE); add(page); } catch (e) { toast(errorMessage(e)); } busy.current = false;
  }
  async function send(body: string, retry?: Message) {
    body = body.trim(); if (!body) return;
    const cid = retry?.client_id ?? randomUUID(), draft: Message = { id: cid, client_id: cid, conversation_id: id, sender_id: me.id, body, created_at: new Date().toISOString(), pending: true };
    add([draft]); if (!retry) setText("");
    try { add([await api.sendMessage(id, body, cid)]); void qc.invalidateQueries({ queryKey: ["conversations"] }); } catch (e) { add([{ ...draft, pending: false, failed: true }]); toast(errorMessage(e)); }
  }
  const mute = useAction((m: boolean) => api.muteConversation(id, m), { refresh: [["conversation", id]], done: (_, m) => (m ? "Muted" : "Notifications are back on") });
  const remove = useAction((m: string) => api.deleteMessage(m), { onDone: (_, m) => setMessages((old) => old.filter((x) => x.id !== m)) });
  const c = info.data;
  if (info.isPending) return <Screen back><Loading /></Screen>;
  if (!c) return <Screen back><Empty icon={EyeOff} title="This chat is not available">It may have been closed, or you may have left the plan.</Empty></Screen>;
  const said = messages.some((m) => m.sender_id === me.id), here = c.person && (present.includes(c.person.id) || c.person.online), theyRead = readAt ?? c.their_last_read_at, lastMine = messages.find((m) => m.sender_id === me.id && !m.pending && !m.failed);
  const row = ({ item: m, index: i }: { item: Message; index: number }) => {
    const before = messages[i + 1], mine = m.sender_id === me.id, day = !before || new Date(before.created_at).toDateString() !== new Date(m.created_at).toDateString(), first = day || before.sender_id !== m.sender_id, who = m.sender_id ? c.members?.[m.sender_id] : undefined;
    return (
      <View>
        {day && <T v="small" style={s.mid}>{dayLabel(new Date(m.created_at)).replace("Tonight", "Today")}</T>}
        {!m.sender_id ? <T v="small" style={s.mid}>{m.body}</T> : <View style={[{ flexDirection: "row", gap: 7, marginTop: first ? 10 : 3 }, mine && { justifyContent: "flex-end" }]}>
          {c.kind === "plan" && !mine && <View style={{ width: 30 }}>{first && who && <Avatar person={who} size={30} />}</View>}
          <Pressable accessibilityHint="Hold for options" onPress={() => { if (m.failed) void send(m.body, m); }} onLongPress={() => { if (!m.pending && !m.failed) setPicked(m); }} style={[s.bubble, mine ? s.mine : s.theirs, m.pending && { opacity: 0.6 }]}>
            {c.kind === "plan" && !mine && first && <T v="label" color={colors.hotText}>{who?.name ?? "Someone who left"}</T>}
            <T color={mine ? "#fff" : colors.ink}>{m.body}</T><T v="small" color={mine ? "#fff" : colors.dim} style={{ fontSize: 11, lineHeight: 15, textAlign: "right" }}>{m.failed ? "Not sent. Tap to retry" : clockTime(m.created_at)}</T></Pressable></View>}
        {c.kind === "direct" && lastMine?.id === m.id && theyRead && Date.parse(theyRead) >= Date.parse(m.created_at) && <T v="small" style={{ textAlign: "right", marginTop: 3 }}>Seen</T>}
      </View>
    );
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}><KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <View style={s.head}><IconButton label="Back" solid={false} onPress={() => (router.canGoBack() ? router.back() : router.replace("/chats"))}><ArrowLeft color={colors.ink} /></IconButton>
        <Pressable accessibilityRole="button" onPress={() => router.push(c.person ? `/people/${c.person.id}` : `/plans/${c.plan!.id}`)} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 11 }}>{c.person ? <Avatar person={c.person} size={42} online={!!here} /> : <VibeTile category={c.plan!.category} size={42} />}<View style={{ flex: 1 }}><T v="strong" numberOfLines={1}>{c.person ? `${c.person.name}, ${c.person.age}` : c.plan!.title}</T><T v="small">{c.person ? (here ? "Online now" : "Offline") : `${planTime(c.plan!.starts_at)} · ${plural(c.plan!.going, "person", "people")}`}</T></View></Pressable>
        <IconButton label="Chat options" solid={false} onPress={() => setMenu(true)}><MoreHorizontal color={colors.mute} /></IconButton></View>
      {!loaded ? <View style={{ flex: 1, backgroundColor: colors.bg }}><Loading /></View> : <FlatList inverted data={messages} keyExtractor={(m) => m.client_id ?? m.id} renderItem={row} onEndReached={() => void older()} keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 15 }} ListHeaderComponent={typing ? <T v="small" style={{ paddingTop: 8 }} accessibilityLiveRegion="polite">{c.person ? `${c.person.name} is typing` : "Someone is typing"}</T> : undefined} />}
      {c.can_send ? <>
        {loaded && !said && <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, padding: 12, paddingBottom: 0 }}>{icebreakersFor(c.vibe?.category ?? c.plan?.category).map((t) => <Pressable key={t} accessibilityRole="button" onPress={() => setText(t)} style={s.idea}><T v="label" color={colors.ink}>{t}</T></Pressable>)}</ScrollView>}
        <View style={s.write}><TextInput accessibilityLabel="Message" value={text} onChangeText={(t) => { setText(t); if (t) room.current?.typing(); }} multiline maxLength={2000} placeholder="Write something warm..." placeholderTextColor={colors.dim} style={s.input} />
          <IconButton label="Send" size={50} solid={false} onPress={() => void send(text)}><View style={[s.send, !text.trim() && { opacity: 0.45 }]}><SendHorizontal size={21} color="#fff" /></View></IconButton></View></> : <T style={{ padding: 20, textAlign: "center" }} color={colors.mute}>This chat is closed.</T>}
      <ActionSheet open={menu} onClose={() => setMenu(false)} title="This chat" items={[{ label: c.muted ? "Unmute" : "Mute", onPress: () => mute.mutate(!c.muted) }]} />
      <ActionSheet open={!!picked} onClose={() => setPicked(null)} title="Message" items={[picked?.sender_id === me.id ? { label: "Delete", danger: true, onPress: () => remove.mutate(picked!.id) } : { label: "Report message", onPress: () => setReport(picked) }]} />
      {report && <ReportSheet type="message" id={report.id} name="this message" open onClose={() => setReport(null)} />}
    </KeyboardAvoidingView></SafeAreaView>
  );
}
const s = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line }, mid: { textAlign: "center", marginVertical: 10 },
  bubble: { maxWidth: "80%", borderRadius: 20, paddingHorizontal: 15, paddingVertical: 9 }, mine: { backgroundColor: colors.ink, borderBottomRightRadius: 6 }, theirs: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.line, borderBottomLeftRadius: 6 },
  idea: { borderWidth: 1, borderColor: EDGE, borderRadius: 12, paddingHorizontal: 15, paddingVertical: 10 }, write: { flexDirection: "row", alignItems: "flex-end", gap: 6, padding: 10 },
  input: { flex: 1, minHeight: 50, maxHeight: 130, borderRadius: 13, borderWidth: 1, borderColor: EDGE, backgroundColor: "#fff", paddingHorizontal: 16, paddingVertical: 13, fontFamily: font.regular, fontSize: 16, color: colors.ink }, send: { width: 48, height: 48, borderRadius: 13, backgroundColor: colors.hot, alignItems: "center", justifyContent: "center" },
});
