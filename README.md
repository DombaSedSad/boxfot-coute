# gemas! — fotobox online

The photobooth edits photos in the browser. Downloading a collage stays local; photos are sent to Firebase only when someone chooses **Post ke album bersama** and confirms public sharing.

## Enable the public album

1. Create a Firebase project, register a Web app, and enable Firestore, Cloud Storage, and Anonymous Authentication.
2. Replace the `GANTI_...` placeholders in `firebase-config.js` with the Web app config from Firebase Console. This browser config is public by design; never put service-account credentials or private keys in the site.
3. Create a score-based reCAPTCHA Enterprise Web key for the deployed domain (enable the API if prompted) and register it in Firebase App Check. Paste the public key into `recaptchaEnterpriseSiteKey`; do not add `localhost` to the production key.
4. Add the public site domain to Firebase Authentication's authorized domains. After verifying App Check metrics, enable enforcement for Firestore and Cloud Storage.
5. Apply the database and storage rules from the Firebase project root:

   ```sh
   firebase login
   firebase use --add
   firebase deploy --only firestore:rules,storage
   ```

The feed is public and the latest 24 posts appear automatically. Photos and nicknames are visible to visitors after posting. A poster can remove their own post from the same browser; project owners can remove any post and its image from Firebase Console. Review Firebase quotas and billing before opening public uploads.

Cloud Storage for Firebase requires the pay-as-you-go Blaze plan for a default bucket. The documented Always Free allowance applies to buckets in `US-CENTRAL1`, `US-EAST1`, or `US-WEST1`; these regions may be slower for Indonesian visitors, and usage beyond free limits can be billed. Other bucket regions follow Google Cloud Storage pricing. Check current limits and remove old posts from Firebase Console to manage storage use.

## Build the Android app

The Android app wraps the local web files with Capacitor. To build a debug APK locally, install Node.js 24+, Java 21, and the Android SDK, then run:

```sh
npm ci
npm run android:sync
cd android
./gradlew assembleDebug
```

On Windows, run `gradlew.bat assembleDebug` instead. The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. The repository's **Build Android APK** GitHub Actions workflow can also build it; download the `gemas-fotobox-android` artifact from the completed workflow run. This is a debug-signed APK for direct installation, not a Play Store release.

The album stays disabled until Firebase is configured above. Camera and image editing run in the app on-device; the app does not upload photos unless someone explicitly posts to the public album.
