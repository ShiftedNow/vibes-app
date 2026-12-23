import type { ExpoConfig } from "expo/config";

// Your own app id and keys come from the environment, so nothing private lives here. See docs/MOBILE.md.
const id = process.env.VIBES_APP_ID ?? "com.example.vibes";
const maps = process.env.GOOGLE_MAPS_API_KEY;
const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;

const config: ExpoConfig = {
  name: "Vibes",
  slug: "vibes",
  scheme: "vibes",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "light",
  backgroundColor: "#fbf6f2",
  ios: { bundleIdentifier: id, supportsTablet: true, config: { usesNonExemptEncryption: false } },
  android: {
    package: id,
    adaptiveIcon: { foregroundImage: "./assets/icon-front.png", backgroundColor: "#ec2f60" },
    blockedPermissions: ["android.permission.SYSTEM_ALERT_WINDOW", "android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE"],
    softwareKeyboardLayoutMode: "resize",
    // Push on Android needs a Firebase file. Leave this unset to build without push.
    ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
  },
  web: { bundler: "metro", output: "single", favicon: "./assets/icon.png" },
  plugins: [
    "expo-router",
    ["expo-secure-store", { faceIDPermission: false }],
    ["expo-splash-screen", { image: "./assets/splash.png", imageWidth: 150, backgroundColor: "#fbf6f2" }],
    ["expo-location", { locationAlwaysPermission: false, locationAlwaysAndWhenInUsePermission: false, motionUsagePermission: false, locationWhenInUsePermission: "Vibes uses your rough location to show people and plans close enough to meet. Others never see where you are." }],
    ["expo-image-picker", { photosPermission: "Choose a photo for your Vibes profile.", cameraPermission: false, microphonePermission: false }],
    ["expo-notifications", { icon: "./assets/notification.png", color: "#d11f4e", defaultChannel: "default" }],
    ["react-native-maps", maps ? { androidGoogleMapsApiKey: maps } : {}],
  ],
  experiments: { typedRoutes: false },
  extra: { androidMaps: !!maps, ...(projectId ? { eas: { projectId } } : {}) },
};
export default config;
