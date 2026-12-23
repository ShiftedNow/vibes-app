import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { planTime } from "@vibes/shared";
import { Platform, View } from "react-native";
import { Button, T } from "./ui";
import { colors } from "@/lib/look";

type Props = { label: string; value: Date; onChange: (d: Date) => void; error?: string; min?: Date; max?: Date; dateOnly?: boolean };
/** The phone's own date and time picker. */
export function WhenField({ label, value, onChange, error, min, max, dateOnly }: Props) {
  const text = dateOnly ? value.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : planTime(value.toISOString());
  // Android has no combined picker, so ask for the day and then the time.
  const android = () => DateTimePickerAndroid.open({ value, mode: "date", minimumDate: min, maximumDate: max, onChange: (e, day) => {
    if (e.type !== "set" || !day) return;
    if (dateOnly) return onChange(day);
    DateTimePickerAndroid.open({ value, mode: "time", onChange: (e2, time) => { if (e2.type !== "set" || !time) return; const d = new Date(day); d.setHours(time.getHours(), time.getMinutes(), 0, 0); onChange(d); } });
  } });
  return (
    <View style={{ gap: 6 }}><T v="label">{label}</T>
      {Platform.OS === "android" ? <Button variant="outline" accessibilityLabel={`${label}: ${text}`} onPress={android}>{text}</Button>
        : <DateTimePicker value={value} mode={dateOnly ? "date" : "datetime"} display={dateOnly ? "spinner" : "compact"} minimumDate={min} maximumDate={max} accentColor={colors.hotText} themeVariant="light" onChange={(_, d) => d && onChange(d)} style={{ alignSelf: "flex-start" }} />}
      {error && <T v="small" color={colors.danger} accessibilityRole="alert">{error}</T>}</View>
  );
}
