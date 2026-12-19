# AGENTS.md

Comprehensive guidance for contributors and AI agents working on Andrejevici.

## Project overview

Andrejevici is a Next.js photo and video album PWA. The client supports gallery browsing, search and filtering, EXIF metadata extraction, media uploads, metadata editing, Firebase Authentication, FCM notifications, and an admin interface.

## Technology and prerequisites

- Next.js 16 App Router with static export, React 19, strict TypeScript 5.9, and `reactStrictMode`.
- Tailwind CSS 4, Headless UI, Heroicons, `next-themes`, and `yet-another-react-lightbox`.
- Firebase 11 client SDK, Firestore, Storage, Authentication, Functions, Messaging, and Analytics.
- Zustand 5 with modular slices and memoized selectors.
- Workbox Build 7 and a custom service worker.
- Root package Node engine: 18, 20, 22, or 24. The three Cloud Function packages specify Node 24.
- npm and Firebase CLI (`firebase` can be installed globally or run through `npx`).

`src/config.ts` contains the project Firebase configuration and application limits. It is intentionally ignored by the repository's `config.ts` rule; use the project-provided local file and never add local configuration changes to a commit.

## Development workflow

Install dependencies and start the local backend and frontend in separate terminals:

```bash
npm install
./ands run
npm run dev
```

The development Firebase client connects to emulators at `127.0.0.1` for Auth, Firestore, Storage, and Functions. `./ands run` imports and exports emulator state through the ignored `./data` directory; the directory is local state, not repository seed data.

For PWA behavior during development:

```bash
npm run dev:pwa
```

### npm scripts

| Command           | Actual operation                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------ |
| `npm run dev`     | Start Next.js development server.                                                          |
| `npm run dev:pwa` | Run `scripts/build-pwa.js`, then start Next.js with `NEXT_PUBLIC_PWA_DEV=true`.            |
| `npm run build`   | Run `next build --webpack`, then `scripts/build-pwa.js`.                                   |
| `npm run start`   | Run the existing `next start` script; not the configured Firebase Hosting deployment path. |
| `npm run lint`    | Run ESLint.                                                                                |
| `npm run format`  | Run Prettier over matching source, style, Markdown, and JSON files.                        |
| `npm run icons`   | Run `scripts/build-icons.js`.                                                              |
| `npm test`        | Run tests with `tsx --test`.                                                               |

### `./ands` operations

| Command            | Actual operation                                                           |
| ------------------ | -------------------------------------------------------------------------- |
| `./ands run`       | `firebase emulators:start --import ./data --export-on-exit ./data`.        |
| `./ands build`     | Replace `NEXT_PUBLIC_BUILD` in `.env`, then run `npm run build`.           |
| `./ands deploy`    | `firebase deploy --only hosting`; deploys the generated `dist/` site only. |
| `./ands indexes`   | Deploy `firestore.indexes.json`.                                           |
| `./ands functions` | Build all three function packages, then deploy all functions.              |
| `./ands icons`     | Run `npm run icons`.                                                       |
| `./ands test`      | Run the targeted command `npm test test/slug.ts`.                          |

`firebase.json` configures these emulator ports: Auth `9099`, Firestore `8080`, Realtime Database `9000`, Hosting `5000`, Storage `9199`, Functions `5001`, Emulator UI `4000`, Hub `4400`, and Logging `4500`.

## Build and PWA behavior

`next.config.ts` sets:

```ts
{
  generateBuildId: async () => process.env.GIT_HASH ?? null,
  output: 'export',
  distDir: 'dist',
  images: { unoptimized: true },
  reactStrictMode: true,
  devIndicators: false,
}
```

The production result is a static site in `dist/`. Firebase Hosting serves that directory; unknown paths fall through to the exported `dist/404.html` page (served as HTTP 404). Use `./ands build` followed by `./ands deploy` for the configured deployment workflow. `next start` exists as an npm script but is not the normal production serving path for this static export.

`scripts/build-pwa.js` copies `src-pwa/manifest.json` to `public/` and `dist/`, bundles `src-pwa/custom-service-worker.ts` with esbuild, injects a Workbox precache manifest for generated static assets, writes `dist/sw.js`, removes its temporary bundle, and copies the generated worker to `public/sw.js`.

`src/app/AppInitializer.tsx` registers `/sw.js` in production or when `NEXT_PUBLIC_PWA_DEV=true`. The worker precaches generated assets, caches Google Fonts with Cache First for one year, and caches images with Stale While Revalidate for 30 days. The generated worker also references `public/firebase-messaging-sw.js` for Firebase Messaging.

## Application structure

### Routes and app lifecycle

- `/` — home/gallery entry point.
- `/list` — gallery listing, search/filter controls, infinite scrolling, media carousel, and photo information.
- `/add` — photo/video upload tabs and metadata flow.
- `/admin` — repair, metadata, and user administration tabs.
- `/401` — unauthorized page.
- `/404` — not-found page.
- `not-found` — not-found handling.

`src/app/layout.tsx` defines metadata, PWA links, icons, and the root `ClientProviders`. `ClientProviders` wraps the app in `ThemeProvider` from `next-themes`, statically mounts `AppToast` (the Sonner `<Toaster>`), and dynamically imports `AppInitializer` so its client bundle never blocks the shell from rendering. Toasts are mounted in the shell rather than lazily because Sonner only delivers toasts created after its `<Toaster>` mounts, and `AppInitializer` can raise one on its first effects. `AppInitializer` resets UI state, fetches bucket and counter values, observes Firebase Auth, listens to the signed-in user document, defers FCM foreground message setup until the page is idle (via `requestIdleCallback`), and subscribes to the latest record.

### Components

- `src/components/atoms/` — `AppBadge`, `AppBanner`, `AppButton`, `AppCheckbox`, `AppCombobox`, `AppDialog`, `AppIcon`, `AppInput`, `AppProgress`, `AppSelect`, `AppTabs`, `AppToast`, and `ThemeToggle`.
- `src/components/layouts/` — `DefaultLayout`, `PlainLayout`, and `Sidebar`.
- Other components cover autocomplete, search (global and local), media cards, photo/video record editing, selection management, tag merging, navigation, errors, and push-message sending.
- `src/composables/` — `useInfiniteScroll` and `useScreen` reusable UI hooks.
- `src/hooks/` — `useEditRecord` feature hook for record editing.

### Zustand stores

Each store has a top-level barrel file and a subdirectory containing slice creators and a `types.ts` file:

- `src/stores/appStore.ts` → `app/`: `createUiSlice`, `createRecordsSlice`, `createPhotoOpsSlice`, `types.ts`.
- `src/stores/userStore.ts` → `user/`: `createAuthSlice`, `createNotificationsSlice`, `createUsersAdminSlice`, `types.ts`.
- `src/stores/valuesStore.ts` → `values/`: `createCountersSlice`, `createValuesSlice`, `selectors.ts`, `types.ts`.
- `src/stores/bucketStore.ts` → `bucket/`: `createBucketSlice`, `types.ts`.
- `src/stores/transferStore.ts` → `transfer/`: `createTransferSlice`, `selectors.ts`, `types.ts`, and `upload.ts` (the real byte transfer, kept separate so the store can be exercised with an injected fake). Ephemeral — no `persist` middleware, unlike `appStore`.

`src/stores/toastStore.ts` is not a Zustand store: it adapts the app's `NotifyOptions` contract onto Sonner's imperative API, rendering `ToastCard` from `AppToast` through `toast.custom`. A truthy `group` becomes the Sonner toast id (updating instead of stacking) and `timeout: 0` maps to an infinite duration.

`values/selectors.ts` exports memoized selectors (`selectTagsValues`, `selectModelValues`, `selectAllSuggestions`, etc.) that cache derived data and rebuild only when the underlying values reference changes.

Use selector hooks in components rather than subscribing to an entire store:

```tsx
const user = useUserStore((state) => state.user)
```

### Helpers

`src/helpers/` contains:

- `collections.ts` — lazy Firebase collection references (created on first use to avoid pulling Firestore into every route).
- `devices.ts` — batch deletion of FCM device-token documents under `User/{email}/Device`.
- `exif.ts` — client-side EXIF extraction.
- `index.ts` — dates, slugs/transliteration, permissions, thumbnails, YouTube helpers, and shared utilities.
- `models.ts` — TypeScript models such as `PhotoType`, `MyUserType`, and `ValuesState`.
- `notify.ts` — client notification/toast helper.
- `remedy.ts` — storage/Firestore consistency and thumbnail repair actions.
- `uploadTracker.ts` — the per-transfer state machine (`UploadTracker`) and the shared `ProgressThrottle`. Both are free of the Firebase SDK and the DOM, so they are unit-testable with plain objects.
- `userDoc.ts` — the pure rules for a `User` document: the email key, the legacy `uid`/`id` fields to strip, and how a legacy document merges into an email-keyed one.
- `users.ts` — Firestore-side user migration: moves a uid-keyed document and its `Device` subcollection onto the email key. `migrateUserDoc()` is called during sign-in when only a legacy document exists.

### Firebase initialization

`src/firebase.ts` exposes lazy singleton accessors — `auth()`, `db()`, `storage()`, `functions()` — that create each Firebase service on first call and connect to emulators in development. This keeps SDK modules a route never touches out of its initial bundle. It also re-exports `logAnalyticsEvent`, which dynamically imports `src/analytics.ts`.

`src/messaging.ts` is a separate lazy module for Firebase Messaging. It is only reached through a dynamic `import()` in `AppInitializer` so the Messaging and Installations SDKs stay out of the initial bundle. `src/analytics.ts` follows the same pattern for Firebase Analytics.

## Firebase data model

Use the typed collection references from `src/helpers/collections.ts`. The current case-sensitive collection names are:

- `User` — user documents are keyed by the trimmed, lowercased email.
- `Photo` — photo and video metadata documents.
- `Counter` — metadata counter documents consumed by `valuesStore`.
- `Bucket` — aggregate storage information, including `Bucket/total`.
- `Rename` — rename mappings used by metadata management.
- `LastRecord` — latest-record subscription state.
- `Device` — a subcollection at `User/{normalized-email}/Device` containing FCM device tokens.

Do not introduce documentation or code that assumes separate lowercase `users`, `photos`, `tags`, `photographers`, `lenses`, or `models` collections without first changing and verifying the implementation.

A photo document follows `PhotoType` in `src/helpers/models.ts`: it includes an id, Storage URL, byte size, uploader email/nickname, optional headline/tags/search text, optional thumbnail URL/path, asset kind, and EXIF fields such as date, camera model, lens, focal length, aperture, shutter, ISO, flash, dimensions, and location.

## Upload and publish flow

Uploading and publishing are separate phases. Bytes are written to Cloud Storage by the upload phase; a Firestore `Photo` document written by the publish phase is what makes the image visible in the gallery. A file that is uploaded but never published is not shown anywhere and leaves an orphaned Storage object.

### Upload phase

`src/app/add/PhotoTab.tsx` owns the photo upload queue:

- A selected file is stored under the object name `uuidv4().substring(0, 8) + '_' + file.name`. That name becomes the record `id`, so the original filename is preserved inside it.
- `useTransferStore.getState().startTransfer(file, 'upload')` runs the transfer. `src/stores/transfer/upload.ts` issues the `uploadBytesResumable` call, sending the original bytes unchanged with the file's `contentType` and `cacheControl: 'public, max-age=604800'`. Originals are never re-encoded or resized.
- `src/helpers/uploadTracker.ts` holds the atomic state transitions (`pending`, `uploading`, `completed`, `error`, `cancelled`) and is free of the Firebase SDK, so it is unit-testable with a plain `{ cancel }` object. A `storage/canceled` error raised _because_ we cancelled never overwrites the cancellation, and a failure keeps the last known progress rather than resetting the bar.
- The store's single shared `ProgressThrottle` collapses the SDK's per-chunk `state_changed` events into at most one `patchTransfers` write per 100ms across the whole queue, and is bypassed for terminal transitions. The store is ephemeral — had this state lived in the persisted `appStore`, every progress event would have triggered a synchronous `localStorage.setItem`.
- `src/components/TransferStrip.tsx`, rendered once inside the header in `src/components/layouts/DefaultLayout.tsx`, is the only progress surface: one equal-width segment per active transfer, falling back to an indeterminate bar while `appStore.busy` covers work with no measurable progress.
- On completion the download URL is resolved and a partial `PhotoType` — `id`, `url`, `size`, `email`, `nick`, and `kind` only — is appended to `store.uploaded`. It has no `thumb`, `headline`, EXIF, or search text yet.
- The Storage trigger `generateThumbnailOnUpload` starts generating the thumbnail for the finished file at the same moment, without the client waiting for it, so the queue card appears immediately.
- Local `File` objects are retained in a ref for later EXIF reads. Each finished upload is also cropped on a canvas into a client-side `CONFIG.thumbSize` thumbnail, held as a `blob:` URL in component state rather than the persisted store; that preview is what the queue card and the `EditPhotoRecord` dialog paint, so neither decodes a full-resolution original. Previews are revoked as records leave the queue.
- `CONFIG.fileSize` and `CONFIG.fileMax` are enforced when files are selected or dropped, and failed uploads return to the pending file list for retry.

### Thumbnails

The server owns thumbnail generation for uploads. `functionThumb`'s Storage trigger `generateThumbnailOnUpload` fires on `onObjectFinalized` as soon as an original lands, guards itself with the `thumbnailLocks` collection, streams the source through sharp, and writes the canonical `thumbnails/<name>_400x400.jpeg` object — the path `thumbName()` derives and publishing looks for.

`PhotoTab` builds a client-side thumbnail but never uploads one. A canvas crop sent to the trigger's object would race it and lose, so the browser-side bytes stay local: the queue card and the `EditPhotoRecord` dialog paint a display-only `blob:` preview while the record has no `thumb`, which is faster than decoding the full-resolution original and costs the server nothing. That preview is superseded by the server URL as soon as the record is published. `swapRecord` follows the same rule, cropping the new local `File` for display only: the gallery paints that `blob:` preview immediately, while the document written to Firestore keeps the server URL. Both previews stay in local state — `saveRecord` resolves the canonical URL whenever it sees a `blob:`/`data:` thumbnail, so a preview can never be persisted.

Generation is best-effort — a failed crop falls back to the local file, and neither the upload nor the server trigger is affected. `saveRecord` resolves the thumbnail URL through `resolveThumbUrl` in `createPhotoOpsSlice.ts`, including whenever an edit hands it a `blob:`/`data:` preview. `swapRecord` does not wait on the trigger: it writes the predictive `thumbUrl(newFilename)` at once and lets its client-side preview carry the display. Production stores the predictive URL derived from the bucket and object path, which Storage serves without a token. Development polls the real `getDownloadURL` for up to about six seconds in `resolveThumbUrl` instead: the emulator serves objects from its own host behind a download token, so the predictive URL would 404 against the real bucket, and a thumbnail that 404s shows the broken-image overlay, which also sits over the image and swallows the card's click. An original uploaded outside the client is covered by the same trigger.

### Publish phase

Publishing is started by the "Publish all" / "Publish selected" controls or by the per-card edit action; both call `completePhoto` and then `saveRecord` in `src/stores/app/createPhotoOpsSlice.ts`.

`completePhoto` reads EXIF with `readExif(source ?? rec.url)`, preferring the local `File` so the original is not re-downloaded just to parse the first few kilobytes. It extracts camera model and lens (resolving renames through the `Rename` collection), date fields, aperture, shutter, ISO, focal length, flash, dimensions, and GPS. Date fields default to the upload time and can be overwritten by the EXIF `DateTimeOriginal`. The headline defaults to `CONFIG.noTitle`, `text` is `sliceSlug(headline)`, and a fired flash is added to `tags`.

`saveRecord` branches on whether `obj.thumb` is set:

- **Set — update path.** `setDoc` with merge, replace the record in `objects`, diff the counters, and notify that the record was updated.
- **Unset — publish path.** Assign the thumbnail URL, write the `Photo` document, adjust `Bucket/total`, increment the counters, drop the record from `uploaded`, log the `published` analytics event, move the gallery to the record's date, and refetch records.

Publishing also updates `Counter` documents (`increment(±1)` per metadata value in `CONFIG.photo_filter`) and the `Bucket/total` aggregate.

### Video, swap, and delete

- `VideoTab` and `saveVideo` publish a YouTube record in a single phase: no bytes are uploaded, `size` is `0`, and the thumbnail is derived from the video id. `saveVideo` does not touch `Bucket/total`.
- `swapRecord` is the only flow that uploads and publishes together. It is gated by `isAuthorOrAdmin` and refuses a replacement whose extension is not in `CONFIG.fileType` (`isAllowedFileType`, checked before anything is uploaded or written, because the picker's `accept` is only a hint), and runs its bytes through `useTransferStore.getState().startTransfer(newFile, 'swap')` — so a multi-megabyte replacement reports real progress instead of an indeterminate spinner — preserving the old headline, tags, and author, writing the new document, deleting the old document, and removing the old Storage objects. The transfer's id _is_ the new object name, and its segment stays on the header through the record rewrite, settled by `handle.succeed()` once the swap is fully done. It stores the predictive `thumbUrl(newFilename)` rather than uploading a thumbnail, leaving the canonical bytes to `generateThumbnailOnUpload`, and crops the new local `File` into a display-only `blob:` thumbnail so the swapped card paints without waiting for that object. A failure part-way can leave the new document plus an orphaned old object.
- `deleteRecord` deletes the document together with the original and thumbnail Storage objects, then reverses the counters and bucket. A Storage object that is already missing is tolerated, so deleting a queued item or a record whose thumbnail never materialized does not error. It branches on `thumb` only for local state: published records leave `objects`, queued ones leave `uploaded`.

## Authentication and permissions

Anonymous visitors can browse and read. Firebase Authentication uses Google sign-in. On sign-in, the app creates or loads a `User` document.

The client-side `canContribute()` helper in `src/helpers/index.ts` returns true only when the user has:

1. A signed-in user object.
2. A non-empty nickname that is not `???`.
3. `isAuthorized` or `isAdmin` set to true.

`/add`, upload controls, selection tools, and edit/delete actions use this gate. Record-level edit/delete additionally permits only the original uploader or an admin. `/admin` requires `isAdmin`.

The first newly created user is initialized as `admin`, authorized, and allowed push notifications. Later new users initially have an empty nickname and false authorization/admin flags until an administrator updates them. User timestamps are checked against `CONFIG.loginDays` (60 days). `AppInitializer` attaches a Firestore `onSnapshot` listener to the active user document, so permission changes and invalidation can take effect without a page reload. FCM token refresh and device writes are conditional on `allowPush`.

These are application-level gates. The current `firestore.rules` and `storage.rules` allow public reads and writes from authenticated clients; they do not enforce the client-side admin/editor roles. Treat any rules change as a security-sensitive change and inspect the deployed rules before relying on it.

## Cloud Functions

Each function directory has its own `package.json`, lockfile, TypeScript configuration, and Node 24 engine. Source files live at the directory root (`index.ts`), not in a `src/` subdirectory. All functions use the `firebase-functions/v2` API.

### `functionThumb`

- Exports callable `generateThumbnail`, which requires authentication.
- Exports Storage-triggered `generateThumbnailOnUpload`.
- Processes supported image extensions and skips existing `thumbnails/` objects.
- Uses `sharp` for a 400px by 400px `fit: cover` crop, progressive JPEG quality 85.
- Writes `thumbnails/<original-directory>/<name>_400x400.jpeg` using the event/request bucket.
- Uses the `thumbnailLocks` Firestore collection to avoid duplicate processing.

### `functionCron`

- `cronCounters` scans `Photo` and rebuilds metadata counters in `Counter`.
- `cronBucket` totals `Photo` count and size and writes `Bucket/total`.
- Both schedules run every three days in the configured `America/Los_Angeles` timezone.

### `functionNotify`

- Exposes the HTTP `notify` endpoint.
- Reads token documents through the `Device` collection group.
- Sends multicast FCM notifications.
- Deletes failed device-token documents after delivery attempts.

## Coding and verification rules

1. Use strict TypeScript and explicit types; use type-only imports when appropriate.
2. Reuse typed Firebase collection references instead of raw collection strings in client code.
3. Use Zustand selectors in React components.
4. Keep client permission checks and Firebase security rules conceptually separate.
5. Run `npm run lint` after changes. Use `npm run format` deliberately because it writes every matching file.
6. For PWA changes, run `npm run dev:pwa` and verify service-worker registration/caching in a browser.
7. For build/deploy changes, verify `dist/index.html`, `dist/sw.js`, and `dist/manifest.json`; use Firebase Hosting rather than assuming `next start` serves the exported site.
8. Before changing Firestore paths, check `src/helpers/collections.ts`, both function implementations, indexes, and deployed rules for case-sensitive names.
