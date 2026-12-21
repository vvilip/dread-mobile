# dread-mobile

The iOS and Android app for **dread**, a self-hosted PDF and EPUB reader. Your books and reading positions sync through your own [dread-server](../dread-server), so you can start a chapter on the web and keep reading on your phone at the same page.

Built with Expo (SDK 58), React Native, expo-router, Reanimated, pdf.js (bundled, in a WebView) and `@epubjs-react-native/core`.

## Features

- **Connect to your server.** Enter the server address, sign in, or create an account when the server has registration open.
- **Library.** Cover grid (the server's cover, or a generated typographic one), a "Continue reading" card (tap anywhere on it), shelves (All · Reading · Planned · Done; opens on Reading when you are reading something) with an animated switcher, and pull to refresh. Sort by Last read (default), Finished, Rating, Title or Added; the choice is remembered on the device. Tiles show your star rating and a small lock on private books.
- **Search.** The search button opens a centered overlay over a blurred library: recently read books when empty, live results with highlighted matches.
- **Book details.** The ⓘ on a cover (or a long press, or ⓘ in the reader) shows progress ("Page 42 of 412 · 30%"), when and where you last read, format, size and dates. Set the shelf, rate it with 1–5 stars, mark a book as finished, switch it to Private (friends can't see or borrow it), and rename, delete or remove the download behind "Edit details".
- **Finishing books.** At the end of a book the reader offers to mark it as finished, with a small celebration.
- **Stats.** A GitHub-style heatmap of pages read per day over the last 12 months, pages read, books finished, reading time and pages per hour for 7 days, 30 days, 12 months, this year or all time, plus a per-book breakdown.
- **Quotes.** Select text in the reader (PDF or EPUB) and tap "Save quote". Saved quotes appear as highlights in the book, can have a note and are private to you. The quotes screen lists them all and links back into the book.
- **Friends and loans.** Add friends by their exact username (request and accept) and browse their libraries, with a heatmap of their pages read per day over the last 12 months. Ask to borrow a single book or a friend's whole library, including future books; the owner accepts, declines or revokes. Borrowers read with their own progress. Private books are hidden from friends and left out of whole-library loans.
- **Upload.** Add a PDF or EPUB from the Files app (the `+` button).
- **Offline.** A book is downloaded the first time you open it and stays on the device. The library list is cached, so the app also opens offline.
- **Reader.** PDFs page horizontally in portrait and scroll vertically at full width in landscape; PDF text can be selected and copied (long press), and the position is saved within the page (`page:12@0.375`). EPUBs are paginated. Tap the left or right third of the screen to turn pages. The position reads "Page 28 of 102 · 27%" (EPUB pages are epub.js locations, about 1600 characters each, so they match the web app). Tap the middle of the page to show or hide the controls. There is a scrubber for jumping, light / sepia / dark / auto themes, EPUB text size, and the screen stays on while you read.
- **Sync.** When you open a book, the app restores whichever position is newer: the server's or the one on the device. Positions are written 1.5 s after you stop turning pages. Offline, they are queued (stored on the device) and sent once you are back online or the app returns to the foreground. If another device has read further, the app jumps there and shows a toast like "Synced from Web – page 42".
- **Animations.** Cards scale when pressed, the grid fades in item by item, the book cover zooms into the reader, progress bars animate, and you get light haptics. All of this respects the system's Reduce Motion setting.

## Requirements

- Node 20+ and npm (this repo uses **npm**, the default for Expo tooling)
- Xcode (iOS) and/or Android Studio (Android) for local dev builds, or an [EAS](https://expo.dev/eas) account for cloud builds
- A running [dread-server](../dread-server)

## Setup

```bash
npm install
```

### Development build (required, Expo Go is not enough)

The PDF and EPUB readers use `react-native-webview`, which together with the other native modules is not fully available in **Expo Go**. You need a development build:

```bash
npx expo run:ios        # or: npm run ios
npx expo run:android    # or: npm run android
```

This runs `expo prebuild` behind the scenes, which generates the `ios/` and `android/` folders from `app.json` (Continuous Native Generation). Those folders are git-ignored. Don't edit them by hand; change `app.json` or the config plugins instead and rebuild.

`expo-clipboard` is a native module: after pulling a version that adds it, rebuild the dev client (`npx expo run:ios|android` or a new EAS development build). Reloading Metro is not enough.

After the first build, `npm start` starts Metro for the installed dev client.

### Cloud builds with EAS

```bash
npx eas-cli@latest build --profile development --platform ios
npx eas-cli@latest build --profile production --platform all
```

(Run `npx eas-cli@latest build:configure` once to create `eas.json`.)

## Connecting to your self-hosted server

On first launch the address field is empty unless the build sets `EXPO_PUBLIC_DEFAULT_SERVER_URL` (e.g. `EXPO_PUBLIC_DEFAULT_SERVER_URL=https://books.example.org` in `.env`). Enter the address of your dread-server:

| You type                                                | The app uses                                                       |
| ------------------------------------------------------- | ------------------------------------------------------------------ |
| `books.example.org`                                     | `https://books.example.org`                                        |
| `192.168.1.20:8080`, `nas.local:8080`, `localhost:8080` | `http://…` (LAN addresses default to plain HTTP)                   |
| `https://example.org/dread/`                            | `https://example.org/dread` (a trailing `/` or `/api` is stripped) |

The app checks the address with `GET /api/info`. If registration is open (for example, you are the first user), you can create the account right in the app.

### Plain HTTP and App Transport Security

- **iOS** blocks plain-HTTP connections by default (App Transport Security). `app.json` sets `NSAllowsLocalNetworking`, which allows HTTP to LAN hosts (`*.local`, plain hostnames, local IPs). It also adds a local-network usage description, because iOS asks for permission the first time the app connects. **Public hostnames need HTTPS.** Put the server behind a reverse proxy with TLS, for example Caddy or Traefik.
- **Android** allows cleartext traffic through `expo-build-properties` (`usesCleartextTraffic: true`), so `http://` LAN servers work there too. If you only use HTTPS, you can remove it for production builds.

## Scripts

| Script                            | What it does                                                                           |
| --------------------------------- | -------------------------------------------------------------------------------------- |
| `npm start`                       | Metro dev server (for an installed dev build)                                          |
| `npm run ios` / `npm run android` | Build and run a dev build locally                                                      |
| `npm test`                        | Jest unit tests (`jest-expo` preset)                                                   |
| `npm run lint`                    | ESLint (`eslint-config-expo` + prettier)                                               |
| `npm run format` / `format:check` | Prettier                                                                               |
| `npm run typecheck`               | `tsc --noEmit`                                                                         |
| `npm run validate`                | typecheck + lint + tests                                                               |
| `npm run generate:icons`          | Regenerate app icon, adaptive icon and splash PNGs in `assets/` from the Fraunces font |

## Project layout

```
src/
  app/                  expo-router screens
    _layout.tsx         fonts, providers, auth-guarded stack
    connect.tsx         server URL + sign in / register
    index.tsx           library
    friends.tsx         friends and loans
    friends/[id].tsx    a friend's library
    quotes.tsx          saved quotes
    reader/[id].tsx     PDF/EPUB reader
  components/           UI (covers, cards, sheets, scrubber, reader views)
  lib/
    api/                typed API client (contract: dread-server/docs/API.md)
    sync/               locator parsing, offline progress queue, debounced sync engine
    storage/            AsyncStorage + SecureStore (token) helpers
    downloads.ts        offline book files (expo-file-system)
    library.ts          sorting, search, continue-reading selection
  state/                app/session/library context, toasts
  theme/                design tokens (shared with the web app) + theme provider
```

The logic that matters for sync (API client, locators, queue, conflict handling, debouncing) is plain TypeScript with no React Native imports. It is covered by unit tests in `src/lib/__tests__`.

## Design tokens

Shared with the web app: Fraunces (display) and Inter (UI). Light: `#F7F4EE` background, `#1C1A17` ink, `#E4572E` accent. Dark: `#121110` / `#F2EEE7` / `#FF7A50`. Sepia reader: `#F4ECD8` / `#5B4636`. Corner radius is 14 for cards and fully rounded for pills; springs use stiffness 400 and damping 30. See `src/theme/tokens.ts`.

## PDF viewer bundle

The PDF reader runs pdf.js inside a WebView, fully offline. `scripts/build-pdf-viewer.mjs` inlines `pdfjs-dist` (pinned, legacy build), the viewer runtime (`scripts/pdf-viewer/`) and `src/lib/pdfGeometry.ts` into `src/components/reader/pdfViewerHtml.generated.ts`, which is committed. Regenerate it after changing any of those or bumping `pdfjs-dist`:

```bash
npm run generate:pdf-viewer
```

At runtime the HTML is written once per version hash to the cache directory and loaded from there, so the WebView can read the downloaded book via `file://`.
