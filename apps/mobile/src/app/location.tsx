import { useRouter } from "expo-router";
import { LocationPicker } from "@/components/pickers";
import { Screen, T } from "@/components/ui";
export default function LocationScreen() { const router = useRouter(); return <Screen back><T v="h1">Where are you?</T><T>Vibes only works with people close enough to meet.</T><LocationPicker onSet={() => router.back()} /></Screen>; }
