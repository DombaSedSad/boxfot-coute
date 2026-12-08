# gemas! — fotobox online

The photobooth edits photos in the browser. Downloading a collage stays local; photos are uploaded only when someone chooses **Post ke album bersama** and confirms public sharing.

## Enable the public album with Supabase

1. Create a Supabase project and enable **Anonymous Sign-Ins** under Authentication providers.
2. In Supabase Storage, create a **public** bucket named `community-photos`. Set its maximum file size to 3 MB and allowed MIME type to `image/jpeg`.
3. Open the Supabase SQL Editor and run [`supabase/setup.sql`](supabase/setup.sql). It creates the post table, row-level security policies, upload/delete policies, and realtime publication.
4. Create a Cloudflare Turnstile widget for `dombasedsad.github.io`. In Supabase Authentication's bot/abuse protection settings, enable CAPTCHA with Turnstile and enter its **secret key** there.
5. In `supabase-config.js`, replace the placeholders with the project's URL, its public **publishable key**, and the Turnstile **site key**. These browser values are public; never put a Supabase service-role key or Turnstile secret in this file.
6. In Supabase Auth URL Configuration, set the Site URL to `https://dombasedsad.github.io/boxfot-coute/`. Keep the table's row-level security policies enabled.

The feed shows the latest 24 posts. Photos and nicknames are public. Anonymous owners can delete their own posts from the same browser; clearing its data or changing devices loses that anonymous identity. The bucket is public for image display, while upload and delete require an authenticated anonymous user and matching storage policies.

Supabase Free currently includes 500 MB of database, 1 GB of file storage, 5 GB of egress, and 50,000 monthly active users. Free projects may pause after a week of inactivity, and the quotas can change. Check [current Supabase pricing](https://supabase.com/pricing) before opening public uploads.

## Build the Android app

The Android app wraps the local web files with Capacitor. To build a debug APK locally, install Node.js 24+, Java 21, and the Android SDK, then run:

```sh
npm ci
npm run android:sync
cd android
./gradlew assembleDebug
```

On Windows, run `gradlew.bat assembleDebug` instead. The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. The repository's **Build Android APK** GitHub Actions workflow can also build it; download the `gemas-fotobox-android` artifact from the completed workflow run. This is a debug-signed APK for direct installation, not a Play Store release.

The web app is published by GitHub Pages from `main`. After changing `supabase-config.js`, publish the updated files and rebuild the APK so both use the same project settings. The Android WebView uses the local `https://localhost` origin, so verify that the Turnstile widget allows the app's origin before relying on posting from the APK.
