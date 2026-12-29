# Tara Yantra — Android `.apk` Build & Signing Guide (`linux/amd64`)

Repeatable offline-first build, Capacitor packaging, release signing, and verification steps for **Pop!_OS / Ubuntu Linux (`linux/amd64`)**.

## Overview & Offline Guarantees

- **License:** `AGPL-3.0-only` (compatible with `swisseph-rs` `AGPL-3.0-or-later`).
- **Offline Architecture:** Zero backend, zero login, zero telemetry. `web/dist` is bundled directly inside the APK and served by Android WebView over `https://localhost` (`cleartext: false`, `allowMixedContent: false`).
- **Relative Assets:** `web/vite.config.ts` sets `base: './'`, ensuring `jyotish_core_bg-*.wasm`, JS, CSS, and static assets resolve cleanly inside the WebView.
- **Local Storage:** `localStorage`, `IndexedDB` (`TaraYantraVault`), and `.tarayantra.json` snapshot export/import operate locally without any server dependency.
- **Privacy & Locale Determinism:** `DD/MM/YYYY` formatting, zero personal names in AI prompts or cache keys, and strict `EN` / `KN` / `HI` language isolation.
- **Native PDF Sharing:** `web/src/print/nativeShare.ts` detects native Capacitor Android (`Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android"`), writes the generated `application/pdf` bytes to `CACHE` via `@capacitor/filesystem`, and opens the native Android share sheet via `@capacitor/share` so users can send the PDF directly to WhatsApp. In regular browsers or when plugins are unavailable, it falls back to Web Share `File` API (`navigator.canShare({ files })`) and then direct PDF download with a localized attach notice.

---

## 1. Prerequisites (`linux/amd64`)

### 1.1 Java 17+

```bash
sudo apt update && sudo apt install -y openjdk-17-jdk unzip curl
java -version
```

Add to `~/.bashrc` (adjust if your JDK path differs):

```bash
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
export PATH="$JAVA_HOME/bin:$PATH"
```

### 1.2 Android SDK Command-Line Tools

```bash
mkdir -p "$HOME/Android/Sdk/cmdline-tools"
curl -Lo /tmp/cmdline-tools.zip \
  https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
unzip -q /tmp/cmdline-tools.zip -d /tmp/cmdline-tools-extract
mv /tmp/cmdline-tools-extract/cmdline-tools "$HOME/Android/Sdk/cmdline-tools/latest"
rm -rf /tmp/cmdline-tools.zip /tmp/cmdline-tools-extract
```

Add Android SDK environment variables to `~/.bashrc` and reload:

```bash
export ANDROID_HOME="$HOME/Android/Sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/build-tools/34.0.0:$PATH"
source ~/.bashrc
```

Accept licenses and install required SDK packages:

```bash
yes | sdkmanager --licenses
sdkmanager "platform-tools" "platforms;android-34" "build-tools;34.0.0"
```

> If Capacitor 7+ targets API 35, install `"platforms;android-35" "build-tools;35.0.0"` and update `PATH` accordingly.

### 1.3 Rust, `wasm32-unknown-unknown`, `wasm-pack`, Node.js

```bash
rustup target add wasm32-unknown-unknown
command -v wasm-pack >/dev/null || cargo install wasm-pack
node -v && npm -v
```

---

## 2. Build `jyotish-core.wasm` and `web/dist`

Run from the repository root:

```bash
wasm-pack build crates/jyotish-core --target web --out-dir ../../web/src/wasm/pkg
npm --prefix web run typecheck
npm --prefix web test -- --run
npm --prefix web run build
```

Verify that `web/dist/index.html` and the built JS bundle use relative paths (`./assets/...`):

```bash
grep -E 'src="|href="|jyotish_core_bg' web/dist/index.html
grep -oE 'new URL\([^)]*jyotish_core_bg[^)]*\)' web/dist/assets/index-*.js
ls -lh web/dist/assets/jyotish_core_bg-*.wasm
```

### Optional `.se1` Ephemeris Files

- By default, `jyotish-core.wasm` runs stateless **Moshier** analytical calculations with zero file I/O.
- `*.se1` files remain excluded in `.gitignore` and must never be committed unless licensed and intended for redistribution under `AGPL-3.0`.
- Note: Under current `swisseph-rs 0.4.1` Moshier-only `wasm32` builds, `EphemerisBackend::Se1Memory` explicitly returns `DomainErrorCode::EphemerisUnavailable`.

---

## 3. Configure & Sync Capacitor Android

The root [`capacitor.config.ts`](../capacitor.config.ts) points `webDir` to `web/dist` with `appId: "org.tarayantra.app"`, `appName: "Tara Yantra"`, `androidScheme: "https"`, `cleartext: false`, and `allowMixedContent: false`.

Install Capacitor tooling and native share plugins at the repository root (keeps `web/package.json` runtime bundle lean for web deployments):

```bash
npm install --no-save @capacitor/core @capacitor/android @capacitor/filesystem @capacitor/share
npm install --no-save -D @capacitor/cli
```

Generate the Android project (first time only) and sync `web/dist`:

```bash
npx cap add android
npx cap sync android
```

Or reuse the helper scripts from `web/package.json`:

```bash
npm --prefix web run cap:add:android
npm --prefix web run build:android
```

### Verify `FileProvider` for PDF Sharing

`@capacitor/filesystem` writes generated PDFs to `Directory.Cache` (`directory: "CACHE"`), and `@capacitor/share` grants read permission via Android's `FileProvider`. Confirm that `android/app/src/main/AndroidManifest.xml` includes the `FileProvider` entry and `android/app/src/main/res/xml/file_paths.xml` exposes `<cache-path>`:

```xml
<paths xmlns:android="http://schemas.android.com/apk/res/android">
  <external-path name="my_images" path="." />
  <cache-path name="my_cache_images" path="." />
</paths>
```

> `@capacitor/android` normally generates this automatically during `npx cap add android`. Do **not** commit generated build outputs (`android/app/build/`, `android/.gradle/`, `android/local.properties`, `*.apk`, `*.aab`, or signing keystores).

---

## 4. Build Debug `.apk`

```bash
cd android
./gradlew assembleDebug
ls -lh app/build/outputs/apk/debug/app-debug.apk
```

Install on a connected device via ADB:

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

---

## 5. Generate Keystore & Sign Release `.apk`

> **Security Rule:** Store your keystore and passwords **outside** the repository (e.g., `~/keys/`). Never commit `*.jks`, `*.keystore`, `*.p12`, or `keystore.properties` to Git.

### 5.1 Generate Upload/Release Keystore (one-time)

```bash
mkdir -p "$HOME/keys"
keytool -genkeypair -v \
  -keystore "$HOME/keys/tara-yantra-release.jks" \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -alias tara-yantra
```

### 5.2 Build Unsigned Release `.apk`

```bash
cd android
./gradlew assembleRelease
```

Output: `android/app/build/outputs/apk/release/app-release-unsigned.apk`

### 5.3 Align, Sign, and Verify with `zipalign` + `apksigner`

```bash
UNSIGNED="app/build/outputs/apk/release/app-release-unsigned.apk"
ALIGNED="app/build/outputs/apk/release/app-release-aligned.apk"
SIGNED="app/build/outputs/apk/release/tara-yantra-release.apk"

zipalign -p -f -v 4 "$UNSIGNED" "$ALIGNED"
apksigner sign \
  --ks "$HOME/keys/tara-yantra-release.jks" \
  --ks-key-alias tara-yantra \
  --out "$SIGNED" \
  "$ALIGNED"
apksigner verify --verbose "$SIGNED"
```

---

## 6. Verification Checklist

1. **Offline Boot & WASM Loading (Airplane Mode):**
   - Enable Airplane Mode on the Android device and launch Tara Yantra.
   - Verify the chart computes immediately via `jyotish-core.wasm` (Moshier mode) with no network errors.
   - Optional WebView debugging (debug builds only): temporarily set `webContentsDebuggingEnabled: true` in `capacitor.config.ts`, run `npx cap sync android`, open `chrome://inspect`, and confirm `https://localhost/assets/jyotish_core_bg-*.wasm` loads with status `200` and `application/wasm` MIME type (revert to `false` before release builds).
2. **Local Storage & Vault Persistence:**
   - Save a client record and snapshot, close and reopen the app offline, and confirm persistence via `IndexedDB` / `localStorage`.
   - Test `.tarayantra.json` export/import inside the Vault panel with zero backend calls.
3. **WhatsApp Native PDF Share:**
   - Open **Vault & Export**, tap **Share on WhatsApp**.
   - Confirm the native Android share sheet appears with the generated `application/pdf` file (not a `wa.me` text link) and sends cleanly into WhatsApp.
   - Dismissing the share sheet shows the localized cancellation notice in `EN` / `KN` / `HI`.
   - Verify `EN`, `KN`, and `HI` fallback notices and `DD/MM/YYYY` dates remain strictly isolated.
4. **Git Hygiene:**
   - Run `git status` and confirm zero tracked/untracked `*.apk`, `*.aab`, `*.jks`, `*.keystore`, `*.p12`, `android/local.properties`, `android/app/build/`, or `android/.gradle/`.
