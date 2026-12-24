import { colors } from "@vibes/shared";
import type { ViewStyle } from "react-native";

export { colors };
export const GRAD = ["#ec2f60", "#f2683f"] as const;
export const font = { regular: "Outfit_400Regular", medium: "Outfit_500Medium", bold: "Outfit_600SemiBold", serif: "DMSerifDisplay_400Regular", italic: "DMSerifDisplay_400Regular_Italic" };
export const shadow: ViewStyle = { boxShadow: "0px 8px 24px -8px rgba(30, 19, 23, 0.16)" };
/** A steady colour pair per person, for anyone without a photo. Same list as the website. */
const PAIRS = [["#ff4f79", "#b5179e"], ["#ff7a3d", "#ff3f8e"], ["#d98b4f", "#8c4a2f"], ["#7b6bff", "#2d2a8f"], ["#ffae3d", "#f0533c"], ["#22c3b4", "#2d6be0"], ["#f07cc4", "#8b3fd1"], ["#34c98e", "#127a6b"]] as const;
export const pairFor = (id: string) => PAIRS[[...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % PAIRS.length]!;
