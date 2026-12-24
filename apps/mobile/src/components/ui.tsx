import { LinearGradient } from "expo-linear-gradient";
import { useIsFocused, useRouter } from "expo-router";
import { ArrowLeft, X } from "lucide-react-native";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Switch as NativeSwitch, Text, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { colors, font, GRAD, shadow } from "@/lib/look";
import { onToast } from "@/lib/toast";

// ---------- Text ----------
const looks = {
  hero: { fontFamily: font.serif, fontSize: 48, lineHeight: 52, letterSpacing: -0.8 },
  h1: { fontFamily: font.serif, fontSize: 38, lineHeight: 42, letterSpacing: -0.6 },
  h2: { fontFamily: font.serif, fontSize: 27, lineHeight: 32, letterSpacing: -0.3 },
  h3: { fontFamily: font.serif, fontSize: 22, lineHeight: 27 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 23 },
  strong: { fontFamily: font.bold, fontSize: 16, lineHeight: 22 },
  label: { fontFamily: font.bold, fontSize: 14, lineHeight: 19, color: colors.mute },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 19, color: colors.dim },
} satisfies Record<string, TextStyle>;
type TProps = TextProps & { v?: keyof typeof looks; color?: string; italic?: boolean };
export function T({ v = "body", color, italic, style, ...p }: TProps) {
  const heading = v === "hero" || v === "h1" || v === "h2" || v === "h3";
  return <Text accessibilityRole={heading ? "header" : undefined} maxFontSizeMultiplier={heading ? 1.3 : 1.7} {...p} style={[{ color: colors.ink }, looks[v], italic && { fontFamily: font.italic }, color ? { color } : null, style]} />;
}
export const Star = ({ size = 20, color = colors.ink }: { size?: number; color?: string }) => <Svg width={size} height={size} viewBox="0 0 24 24"><Path fill={color} d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z" /></Svg>;
export const Logo = () => (
  <View style={s.logo} accessibilityLabel="Vibes"><LinearGradient colors={GRAD} style={s.logoDot}><Star size={17} color="#fff" /></LinearGradient><T v="h2" italic>vibes</T></View>
);

// ---------- Buttons ----------
type Variant = "primary" | "dark" | "outline" | "ghost" | "danger";
type BtnProps = Omit<PressableProps, "children" | "style"> & { children: string; variant?: Variant; small?: boolean; loading?: boolean; icon?: (color: string) => ReactNode; style?: StyleProp<ViewStyle> };
export function Button({ children, variant = "primary", small, loading, icon, disabled, style, accessibilityLabel, ...p }: BtnProps) {
  const color = variant === "primary" || variant === "dark" ? "#fff" : variant === "danger" ? colors.danger : variant === "ghost" ? colors.mute : colors.ink;
  const off = disabled || loading;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? children} accessibilityState={{ disabled: !!off, busy: !!loading }} disabled={off} hitSlop={small ? 6 : 0} {...p}
      style={({ pressed }) => [s.btn, small && s.btnSmall, variant === "dark" && { backgroundColor: colors.ink }, variant === "outline" && s.btnOutline, variant === "danger" && s.btnDanger, { opacity: off ? 0.55 : pressed ? 0.85 : 1 }, style]}>
      {variant === "primary" && <LinearGradient colors={GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />}
      {loading ? <ActivityIndicator size="small" color={color} /> : icon && <View>{icon(color)}</View>}
      <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: font.bold, fontSize: small ? 14 : 17, color }}>{children}</Text>
    </Pressable>
  );
}
export function IconButton({ label, onPress, children, solid = true, size = 44 }: { label: string; onPress: () => void; children: ReactNode; solid?: boolean; size?: number }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={({ pressed }) => [s.center, { width: size, height: size, borderRadius: size / 2, opacity: pressed ? 0.7 : 1 }, solid && s.iconSolid]}>{children}</Pressable>;
}

// ---------- Choices ----------
type Option<V extends string> = { value: V; label: string; emoji?: string };
/** One choice out of a few, or several when `value` is a list. */
export function Chips<V extends string>({ options, value, onChange, label, scroll }: { options: readonly Option<V>[]; value: V | V[] | null; onChange: (v: V) => void; label: string; scroll?: boolean }) {
  const chips = options.map((o) => {
    const on = Array.isArray(value) ? value.includes(o.value) : value === o.value;
    return (
      <Pressable key={o.value} accessibilityRole="button" accessibilityLabel={o.label} accessibilityState={{ selected: on }} aria-pressed={on} onPress={() => onChange(o.value)} style={[s.chip, on && s.chipOn]}>
        <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: font.bold, fontSize: 15, color: on ? colors.hotText : colors.mute }}>{o.emoji ? `${o.emoji}  ` : ""}{o.label}</Text>
      </Pressable>
    );
  });
  return scroll ? <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" accessibilityLabel={label} style={s.bleed} contentContainerStyle={s.chipRow}>{chips}</ScrollView>
    : <View accessibilityLabel={label} style={s.chipWrap}>{chips}</View>;
}
export const toggleIn = <V,>(list: V[], v: V) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return <View style={s.toggle}><View style={{ flex: 1 }}><T v="strong">{label}</T>{hint && <T v="small">{hint}</T>}</View>
    <NativeSwitch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: colors.hotText, false: "#d9ccc6" }} thumbColor="#fff" ios_backgroundColor="#d9ccc6" /></View>;
}
export function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, v)));
  return <View style={s.toggle}><T v="strong" style={{ flex: 1 }}>{label}</T><IconButton label={`Fewer: ${label}`} onPress={() => set(value - 1)}><T v="h3">−</T></IconButton><T v="h3" style={{ minWidth: 30, textAlign: "center" }} accessibilityLiveRegion="polite">{value}</T><IconButton label={`More: ${label}`} onPress={() => set(value + 1)}><T v="h3">+</T></IconButton></View>;
}

// ---------- Forms ----------
export function Field({ label, error, hint, style, ...p }: TextInputProps & { label: string; error?: string; hint?: string }) {
  const [on, setOn] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T v="label">{label}</T>
      <TextInput accessibilityLabel={label} accessibilityHint={error ?? hint} placeholderTextColor={colors.dim} maxFontSizeMultiplier={1.5} {...p} onFocus={(e) => { setOn(true); p.onFocus?.(e); }} onBlur={(e) => { setOn(false); p.onBlur?.(e); }}
        style={[s.input, on && { borderColor: colors.hot, backgroundColor: "#fff" }, !!error && { borderColor: colors.danger }, p.multiline && { minHeight: 92, textAlignVertical: "top" }, style]} />
      {(error || hint) && <T v="small" color={error ? colors.danger : colors.dim} accessibilityRole={error ? "alert" : undefined}>{error ?? hint}</T>}
    </View>
  );
}
export const Problem = ({ text }: { text?: string }) => (text ? <View style={s.problem} accessibilityRole="alert"><T color={colors.danger}>{text}</T></View> : null);

// ---------- Surfaces ----------
export const Card = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.card, shadow, style]}>{children}</View>;
export const Tag = ({ children, tone = "plain" }: { children: string; tone?: "plain" | "hot" | "demo" | "live" | "glass" }) => {
  const [bg, fg] = { plain: [colors.sunken, colors.mute], hot: [colors.hotSoft, colors.hotText], demo: ["#fff3cd", "#6b4e00"], live: ["#e2f8ee", colors.liveText], glass: ["rgba(20,8,12,.3)", "#fff"] }[tone] as [string, string];
  return <View style={[s.tag, { backgroundColor: bg }]}><Text maxFontSizeMultiplier={1.4} style={{ fontFamily: font.bold, fontSize: 13, color: fg }}>{children}</Text></View>;
};
export const DemoTag = ({ show }: { show: boolean }) => (show ? <Tag tone="demo">Demo</Tag> : null);
export const Row = ({ children, gap = 8, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap }, style]}>{children}</View>;
export function Empty({ emoji = "✨", title, children, action }: { emoji?: string; title: string; children?: string; action?: ReactNode }) {
  return <Card style={{ alignItems: "center", paddingVertical: 32 }}><Text style={{ fontSize: 42 }}>{emoji}</Text><T v="h2" style={{ textAlign: "center" }}>{title}</T>{children && <T color={colors.mute} style={{ textAlign: "center" }}>{children}</T>}{action && <View style={{ gap: 10, marginTop: 8, alignSelf: "stretch" }}>{action}</View>}</Card>;
}
export const Loading = () => <View style={{ padding: 48 }} accessibilityLabel="Loading"><ActivityIndicator color={colors.hotText} /></View>;
export const SectionTitle = ({ children, em, aside }: { children: string; em?: string; aside?: string }) => <View style={s.section}><T v="h2">{children}{em && <T v="h2" italic> {em}</T>}</T>{aside && <T v="small">{aside}</T>}</View>;

/** The page every screen sits on. `back` adds the back arrow, `tab` leaves room above the tab bar. */
export function Screen({ children, back, title, right, onRefresh, footer, tab }: { children: ReactNode; back?: boolean; title?: string; right?: ReactNode; onRefresh?: () => Promise<unknown>; footer?: ReactNode; tab?: boolean }) {
  const router = useRouter(), [busy, setBusy] = useState(false), covered = !useIsFocused() && Platform.OS === "web"; // phones hide covered screens by themselves
  return (
    <SafeAreaView style={[s.page, covered && { display: "none" }]} edges={tab ? ["top"] : ["top", "bottom"]}>
      {(back || right || title) && <View style={s.bar}>{back && <IconButton label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/discover"))}><ArrowLeft size={21} color={colors.ink} /></IconButton>}<View style={{ flex: 1 }}>{title && <T v="h3" numberOfLines={1}>{title}</T>}</View>{right}</View>}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content} refreshControl={onRefresh ? <RefreshControl refreshing={busy} tintColor={colors.hotText} onRefresh={() => { setBusy(true); void onRefresh().finally(() => setBusy(false)); }} /> : undefined}>{children}</ScrollView>
        {footer}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** A panel that slides up from the bottom. */
export function Sheet({ open, onClose, title, description, children }: { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(30,19,23,.45)" }]} />
        <View style={s.sheet} accessibilityViewIsModal>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16, padding: 22, paddingBottom: 22 + bottom }}>
            <View style={{ flexDirection: "row", gap: 12 }}><View style={{ flex: 1, gap: 6 }}><T v="h2">{title}</T>{description && <T color={colors.mute}>{description}</T>}</View><IconButton label="Close panel" onPress={onClose}><X size={20} color={colors.ink} /></IconButton></View>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
export function Confirm({ open, onClose, title, body, action, loading, onConfirm }: { open: boolean; onClose: () => void; title: string; body: string; action: string; loading?: boolean; onConfirm: () => void }) {
  return <Sheet open={open} onClose={onClose} title={title} description={body}><Button variant="danger" loading={loading} onPress={onConfirm}>{action}</Button><Button variant="ghost" onPress={onClose}>Never mind</Button></Sheet>;
}
/** A list of things to do, opened from a "more" button. */
export function ActionSheet({ open, onClose, title, items }: { open: boolean; onClose: () => void; title: string; items: ({ label: string; danger?: boolean; onPress: () => void } | false)[] }) {
  // iOS cannot open one panel while another is closing, so wait for this one to leave.
  return <Sheet open={open} onClose={onClose} title={title}>{items.filter((i) => !!i).map((i) => <Button key={i.label} variant={i.danger ? "danger" : "outline"} onPress={() => { onClose(); setTimeout(i.onPress, 400); }}>{i.label}</Button>)}</Sheet>;
}

export function Toasts() {
  const { top } = useSafeAreaInsets(), [text, setText] = useState<string>();
  useEffect(() => { let t: ReturnType<typeof setTimeout>; const off = onToast((x) => { setText(x); clearTimeout(t); t = setTimeout(() => setText(undefined), 3500); }); return () => { off(); clearTimeout(t); }; }, []);
  if (!text) return null;
  return <View pointerEvents="none" style={[s.toast, { top: top + 10 }]} accessibilityLiveRegion="polite" accessibilityRole="alert"><T color="#fff" style={{ fontFamily: font.medium }}>{text}</T></View>;
}

const s = StyleSheet.create({
  logo: { flexDirection: "row", alignItems: "center", gap: 8 }, logoDot: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  btn: { minHeight: 52, borderRadius: 26, paddingHorizontal: 24, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, overflow: "hidden" },
  btnSmall: { minHeight: 42, borderRadius: 21, paddingHorizontal: 17 },
  btnOutline: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.line }, btnDanger: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#edc4c4" },
  center: { alignItems: "center", justifyContent: "center" }, iconSolid: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.line },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: "#fff", justifyContent: "center" }, chipOn: { backgroundColor: colors.hotSoft, borderColor: colors.hotText },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, chipRow: { gap: 8, paddingHorizontal: 18 }, bleed: { marginHorizontal: -18, flexGrow: 0 },
  toggle: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 56, paddingVertical: 6 },
  input: { minHeight: 50, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: "#fbf7f5", paddingHorizontal: 16, paddingVertical: 12, fontFamily: font.regular, fontSize: 16, color: colors.ink },
  problem: { backgroundColor: colors.hotSoft, borderRadius: 16, padding: 14 },
  card: { backgroundColor: colors.card, borderRadius: 24, borderWidth: 1, borderColor: colors.line, padding: 18, gap: 12 },
  tag: { borderRadius: 99, paddingHorizontal: 11, paddingVertical: 5, alignSelf: "flex-start" },
  section: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 6, marginTop: 14 },
  page: { flex: 1, backgroundColor: colors.bg }, bar: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingVertical: 8 },
  content: { padding: 18, paddingBottom: 36, gap: 16, width: "100%", maxWidth: 640, alignSelf: "center" },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 30, borderTopRightRadius: 30, maxHeight: "88%", width: "100%", maxWidth: 640, alignSelf: "center" },
  toast: { position: "absolute", left: 18, right: 18, backgroundColor: colors.ink, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 14, zIndex: 50 },
});
