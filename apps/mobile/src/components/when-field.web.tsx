import { View } from "react-native";
import { T } from "./ui";
import { colors } from "@/lib/look";

type Props = { label: string; value: Date; onChange: (d: Date) => void; error?: string; min?: Date; max?: Date; dateOnly?: boolean };
/** Browser preview of the app only. Phones use when-field.tsx. */
export function WhenField({ label, value, onChange, error, dateOnly }: Props) {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, dateOnly ? 10 : 16);
  return <View style={{ gap: 6 }}><T v="label">{label}</T><input aria-label={label} type={dateOnly ? "date" : "datetime-local"} value={local} onChange={(e) => { const d = new Date(dateOnly ? `${e.target.value}T12:00` : e.target.value); if (!Number.isNaN(d.getTime())) onChange(d); }} style={{ font: "inherit", padding: 14, borderRadius: 16, border: `1px solid ${colors.line}` }} />{error && <T v="small" color={colors.danger}>{error}</T>}</View>;
}
