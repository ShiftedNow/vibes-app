import { View } from "react-native";
import { T } from "./ui";
import type { MapProps } from "./map-types";
/** Browser preview of the app only. The website has its own map. */
export default function NearbyMap(_: MapProps) { return <View style={{ padding: 24, borderRadius: 16, backgroundColor: "#eceae6" }}><T>The map opens in the phone app.</T></View>; }
