import { View } from "react-native";
import { T } from "./ui";
import type { MapProps } from "./map-types";
/** Browser preview of the app only. The website has its own map. */
export default function NearbyMap(_: MapProps) { return <View style={{ padding: 24, borderRadius: 24, backgroundColor: "#f3e9e3" }}><T>The map opens in the phone app.</T></View>; }
