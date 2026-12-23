import Constants from "expo-constants";
import { LinearGradient } from "expo-linear-gradient";
import { Platform, StyleSheet, Text, View } from "react-native";
import MapView, { Circle, Marker } from "react-native-maps";
import { T } from "./ui";
import type { MapProps } from "./map-types";
import { font, pairFor } from "@/lib/look";
import { spread } from "@/lib/spread";

// Apple Maps on iPhone needs no key. Google Maps on Android closes the app without one, so it stays off until there is a key.
const available = Platform.OS === "ios" || !!Constants.expoConfig?.extra?.androidMaps;
export default function NearbyMap({ center, radius, people, plans, onOpen }: MapProps) {
  if (!available) return <View style={s.off}><T>The map is not set up in this build.</T></View>;
  const pins = spread([
    ...people.filter((p) => p.cell).map((p) => ({ id: p.id, cell: p.cell!, colors: pairFor(p.id) as readonly [string, string], text: p.name.slice(0, 1).toUpperCase(), title: `${p.name}, ${p.age}`, note: p.vibe.title, path: `/people/${p.id}`, plan: false })),
    ...plans.map((p) => ({ id: p.id, cell: p.cell, colors: [p.color1, p.color2] as const, text: p.emoji, title: p.title, note: p.area_label, path: `/plans/${p.id}`, plan: true }))]);
  const d = (radius / 111) * 2.4;
  return (
    <View style={{ gap: 8 }}>
      <MapView key={radius} style={s.map} rotateEnabled={false} pitchEnabled={false} initialRegion={{ latitude: center.lat, longitude: center.lng, latitudeDelta: d, longitudeDelta: d }}>
        <Circle center={{ latitude: center.lat, longitude: center.lng }} radius={radius * 1000} strokeColor="#ff4f79" strokeWidth={2} fillColor="rgba(255,79,121,.08)" />
        {pins.map((p) => <Marker key={p.id} coordinate={p.at} title={p.title} description={p.note} onCalloutPress={() => onOpen(p.path)}><LinearGradient colors={p.colors} style={[s.pin, p.plan && { borderRadius: 14 }]}><Text allowFontScaling={false} style={{ color: "#fff", fontSize: 19, fontFamily: p.plan ? undefined : font.italic }}>{p.text}</Text></LinearGradient></Marker>)}
      </MapView>
      <T v="small">Pins mark a rough area about 1 km wide, never where someone is. Tap a pin, then its label.</T>
    </View>
  );
}
const s = StyleSheet.create({ map: { height: 440, borderRadius: 24, overflow: "hidden" }, off: { padding: 24, borderRadius: 24, backgroundColor: "#f3e9e3" }, pin: { width: 42, height: 42, borderRadius: 21, borderWidth: 3, borderColor: "#fff", alignItems: "center", justifyContent: "center" } });
