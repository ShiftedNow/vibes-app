# The phone app

## Look at it quickly

```bash
npm run preview -w @vibes/mobile     # http://localhost:8081
```

This shows the app's own screens in a browser. It is a preview for development: maps, push and the photo picker need a real phone.

## Run it on a phone or simulator

The app needs its own development build, because it uses native maps and push.

- **iPhone simulator** (Mac with Xcode): `npm run ios -w @vibes/mobile`
- **Android emulator** (Android Studio): `npm run android -w @vibes/mobile`
- **Without either**, build in Expo's cloud: `cd apps/mobile && npx eas-cli build --profile development`, install the result, then run `npm run dev:mobile`

`npm run db:env` points the app at your computer's network address, so a phone on the same Wi-Fi can reach the local backend. If your address changes, run `npm run db:env -- --force`. This replaces the settings files of both apps.

## Settings

Copy `apps/mobile/.env.example` to `apps/mobile/.env.local`. For cloud builds, add the same names as environment variables in your Expo project.

| Name | Needed for |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Everything |
| `EXPO_PUBLIC_SITE_URL` | Email links, terms, privacy and moderation, which open on the website |
| `VIBES_APP_ID` | Your own app id, such as `com.yourcompany.vibes`. It cannot change after the first store release |
| `EXPO_PUBLIC_EAS_PROJECT_ID` | Cloud builds and push |
| `GOOGLE_MAPS_API_KEY` | The map on Android. iPhones use Apple Maps and need no key |
| `GOOGLE_SERVICES_JSON` | Push on Android: the path to Firebase's `google-services.json` |

The `EXPO_PUBLIC_` values end up inside the app, so never put a secret there. Restrict the Google Maps key to your app id.

## Build and release

1. Create an [Expo](https://expo.dev) account, then `cd apps/mobile`, `npx eas-cli login` and `npx eas-cli init`. Put the project id in `EXPO_PUBLIC_EAS_PROJECT_ID`.
2. Join the [Apple Developer Program](https://developer.apple.com/programs/) and [Google Play Console](https://play.google.com/console). Both charge a fee.
3. Push: Expo sets up Apple's key during the first iPhone build. For Android, create a Firebase project and follow [Expo's guide](https://docs.expo.dev/push-notifications/fcm-credentials/). Then do step 4 in [SETUP.md](SETUP.md).
4. Build and send to the stores:
   ```bash
   npx eas-cli build --platform all --profile preview      # to test on your own devices
   npx eas-cli build --platform all --profile production
   npx eas-cli submit --platform all
   ```

The stores will ask for an age rating (18+), a privacy policy address, a test account for the reviewer, and what data you collect: email, name, birthday, photo, rough location, messages. They also require reporting, blocking and in-app account deletion, which are built in.

## Check on real phones before release

These could not be tested without devices: the map, location permission, photo picker, push arriving and opening the right screen, the keyboard in chat, and screen readers.
