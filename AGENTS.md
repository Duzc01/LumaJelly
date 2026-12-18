# Agent instructions

Read [CLAUDE.md](CLAUDE.md) and [CONTRIBUTING.md](CONTRIBUTING.md) before any code or
review work in this repository. `CLAUDE.md` is the index of conventions and learned facts
for every assistant, not only Claude.

When asked to review a pull request or the current branch, read
[.claude/skills/review-pr/SKILL.md](.claude/skills/review-pr/SKILL.md) and follow it.

---

## 1. Project & Fork Positioning

- **Repository**: `Duzc01/Lumafin` (formerly `LumaJelly`), forked from `streamyfin/streamyfin` (`upstream`). Active branch is `develop` (`origin/develop`).
- **App identity**: Display name `Lumafin`, Android package & iOS bundle ID `com.duzc.lumafin`, URL scheme `lumafin` ([app.json](app.json)). Official Streamyfin Expo/Firebase/Sentry default endpoints are intentionally stripped so Lumafin installs side-by-side with upstream without cross-updating or telemetry leakage.
- **Product direction**: Mobile UX/UI is intentionally aligned with **Hills** (compact dark glass aesthetics, centered flat floating capsule bottom bar, below-artwork card titles, multi-server federation, dedicated native video player on Android/iOS, silent UX without haptics). Keep TV support intact where shared code is touched (see [docs/conventions/tv.md](docs/conventions/tv.md)).

## 2. Architecture Overview

### 2.1 Navigation & Route Layout

- **Root-stack secondary screens**: Each tab group under `app/(auth)/(tabs)/` (`(home)`, `(libraries)`, `(watching)`, `(more)`, plus TV `(search)`, `(tv-favorites)`, `(tv-watchlists)`, `(tv-settings)`) contains **only its root `index` screen**. All secondary routes (`[libraryId]`, `series/[id]`, `items/page`, `search`, `servers`, `add-server`, `settings/*`, `downloads`, `favorites`, `watchlists`, `seerr/*`, `livetv/*`, `music/*`, `audiobooks/*`, `player/*`) live directly under `app/(auth)/` on the root `<Stack>` in [app/_layout.tsx](app/_layout.tsx) so they cover the bottom tab bar instead of duplicating stacks across tabs.
- **Floating capsule tab bar**: Mobile renders 4 tabs (`Home`, `Library`, `Watching`, `More`) via [components/navigation/FloatingTabBar.tsx](components/navigation/FloatingTabBar.tsx) and [constants/BottomNav.ts](constants/BottomNav.ts). Only tab root screens apply `FLOATING_TAB_BAR_CLEARANCE`; secondary screens on the root stack must not reserve extra bottom tab-bar clearance.
- **Router wrapper**: Always use `useAppRouter` from [hooks/useAppRouter.ts](hooks/useAppRouter.ts) instead of `useRouter` / `router` from `expo-router` so offline mode is preserved.
- **Android transitions & Toolbar alignment**: Secondary push transitions use Hills-style `depthSlide` (avoiding series-detail black flash), and [plugins/withAndroidToolbarAlignment.ts](plugins/withAndroidToolbarAlignment.ts) patches Android `styles.xml` (`Widget.AppCompat.Toolbar.Button.Navigation` + `buttonGravity="center_vertical"`) so Toolbar back buttons align vertically with header titles under edge-to-edge Material 3.

### 2.2 Dual-Stack Video Player (Native Chrome vs. JS Player)

Video playback spans **3 UI chrome stacks** across **2 playback engines (`mpv` / `exoplayer`)**, sharing pure TS policy modules:

| Layer | Native Player Chrome (Default on Mobile) | JS Player (Fallback / Explicit Setting / TV) |
| --- | --- | --- |
| Entry & orchestration | [providers/NativePlayerProvider.tsx](providers/NativePlayerProvider.tsx) | `app/(auth)/player/direct-player.tsx` |
| Native UI host | Android: `NativePlayerActivity.kt` + Jetpack Compose under `modules/mpv-player/android/.../nativeplayer/ui/`<br>iOS: `NativePlayerViewController.swift` + SwiftUI under `modules/mpv-player/ios/NativePlayer/` | React Native controls under `components/video-player/controls/` (`Controls.tsx`, `HeaderControls.tsx`, `BottomControls.tsx`, `CenterControls.tsx`, `GestureOverlay.tsx`, `PlayerPopoverMenu.tsx`, `PlayerSideDrawer.tsx`) |
| Shared pure logic | `utils/nativePlayer/*`, `utils/directPlayer/*`, `utils/subtitles/*`, [utils/seriesTrackMemory.ts](utils/seriesTrackMemory.ts), [utils/autoSubtitleOnMute.ts](utils/autoSubtitleOnMute.ts), `utils/remotePlayer/*` | Same pure policy modules, consumed from JS hooks & controls |

- **Mandatory all-player parity rule (改播放器必须全套一起改)**: Whenever changing user-facing player UI, gestures, controls, menus, notices, or playback behavior (subtitles, audio tracks, speed, skip intro/outro, quality picker, Cast/DLNA hand-off, series track memory, auto-subtitle on mute, etc.), **update all applicable player stacks together in the same change**:
  1. **Android Native Player** (Compose UI + `NativePlayerSession.kt` / `PlayerViewModel.kt` + `NativePlayerProvider.tsx`)
  2. **iOS Native Player** (SwiftUI + `PlayerViewModel.swift` + `NativePlayerProvider.tsx`)
  3. **JS Player** (`app/(auth)/player/direct-player.tsx` + `components/video-player/controls/*`)
  4. **Remote / Cast Player** (`utils/remotePlayer/*`, when touching tracks, subtitles, auto-subtitle on mute, episodes, or technical info)
  - Also check both engines (`mpv` and `exoplayer`, including lockstep constants like `ExoPlayerView.kt` / `ExoPlayerEngine.kt`) when touching engine/playback behavior.
  - Never patch only the JS player or only one native platform and leave the others drifted. Only skip a stack if the feature/bug strictly cannot exist there (e.g., an Android-only Activity theme or Fabric hit-test bug) or the user explicitly narrows scope—and call out the exception explicitly in the final reply.

### 2.3 Multi-Server Federation & Private Servers

- **Server identity**: Every saved session is keyed by **`(normalizedServerUrl, userId)`** via `buildServerSessionKey` in [utils/multiServer.ts](utils/multiServer.ts) and [utils/secureCredentials.ts](utils/secureCredentials.ts)—never by server URL alone.
- **Federation**: [hooks/useMultiServerSessions.ts](hooks/useMultiServerSessions.ts) resolves non-private passwordless accounts in parallel for Home, Watching, Libraries, and Federated Search, isolating single-server failures and auto-switching sessions when tapping another server's item.
- **Privacy**: Private accounts (`SavedServerAccount.isPrivate`) are hidden everywhere by default (home switcher, previous server list, cross-server aggregation). They are revealed only in [components/servers/ServersManager.tsx](components/servers/ServersManager.tsx) after 7 consecutive taps on the header title, with per-account eye toggles and temporary reveal. When private accounts are locked, `filterPublicServerEntries` must recompute `countByUrl` over **public entries only** so display names never leak that a hidden account exists on the same URL.
- **Entry placement**: Keep server management out of `MoreMenu.tsx` and keep extra Add Server buttons out of `Libraries.tsx` (accessible from Home server switcher and Settings).

### 2.4 Hills Library, Watching & Cards

- **Media cards**: [components/cards/Card.tsx](components/cards/Card.tsx) defaults to `textPlacement="below"` globally across Home, Watching, and Library grids (reserving height via `CARD_BELOW_TEXT_HEIGHT` / `cardRowHeight`).
- **Library detail tabs** ([components/library/HillsLibraryView.tsx](components/library/HillsLibraryView.tsx), [components/library/HillsLibraryCategoryPages.tsx](components/library/HillsLibraryCategoryPages.tsx)):
  - **All tab**: Mixed/untyped libraries exclude flat `Episode` / `Season` / `Folder` rows via [utils/library/libraryTabs.ts](utils/library/libraryTabs.ts) and fold stray episodes into Series/Season entries via [utils/library/groupLibraryItems.ts](utils/library/groupLibraryItems.ts).
  - **Continue Watching tab**: Powered by [utils/library/continueWatching.ts](utils/library/continueWatching.ts). Show **only the latest in-progress episode per series** (or standalone movie/video)—never season container cards or sibling episodes from the same show.
  - **Folders tab**: Powered by [utils/library/folderItems.ts](utils/library/folderItems.ts). Top-level cards are real directory names; drilling down strictly mirrors the actual disk directory/file hierarchy with original filenames and no Series/Season aggregation or splitting.
- **Image caching**: URL-keyed L1/L2 image caching + Hero disk LRU cache. Always render Jellyfin/Seerr images through [components/common/ServerImage.tsx](components/common/ServerImage.tsx) and `getItemImageUrl`.

### 2.5 Custom Native Modules & Android CI

- **Fork-added / customized modules**:
  - `modules/mpv-player`: Native player (`NativePlayerActivity` on Android, `NativePlayerViewController` on iOS), Cast, bundled Noto Sans + `fonts.conf` for ASS subtitle spacing on Android.
  - `modules/dlna-cast`: Zero-dependency LAN UPnP/DLNA MediaRenderer discovery & SOAP playback, merged into the shared Cast output picker.
  - `modules/hyperos-glass`: Xiaomi HyperOS 4 Liquid Glass & HyperOS 1–3 frosted blur on Android.
- **Android push CI** ([.github/workflows/build-apk-on-push.yml](.github/workflows/build-apk-on-push.yml)):
  - Single-job `arm64-v8a` release build signed with the dedicated release keystore (`ANDROID_KEYSTORE_*` GitHub Secrets via [scripts/ci/configure-android-signing.ts](scripts/ci/configure-android-signing.ts)), verified with `apksigner`, published to rolling prerelease tag `dev-snapshot` (`--latest=false`).
  - **Fast JS repack**: When `@expo/fingerprint` matches the previous native build, [scripts/ci/repack-android.ts](scripts/ci/repack-android.ts) reuses the shrunk seed APK and repacks only the JS bundle (~1.5–2 min).
  - **Packaging & size target (< 50 MB)**: [app.json](app.json) sets top-level `expo-build-properties.android.useLegacyPackaging: true` (compresses `.so`) and `enableBundleCompression: true` (compresses `index.android.bundle`). [scripts/ci/tune-android-dev-build.ts](scripts/ci/tune-android-dev-build.ts) keeps R8 minification & resource shrinking **on by default** (`ENABLE_MINIFY !== "false"`).

## 3. Cross-Session Pitfalls & Guardrails

These rules come directly from regressions and hard-won debugging across prior sessions:

### Player & Touch Hit-Testing

1. **Never use `headerBackground: () => null` on transparent stacks**: Even with `headerShown: false`, Expo Router / `react-native-screens` can create a ~96dp transparent sibling overlay that silently swallows all top-bar touches in the JS player.
2. **Android Fabric 0-height touch clipping**: Never place a `position: "absolute"` child inside an absolutely positioned `Animated.View` without explicit dimensions; Fabric collapses the wrapper height to `0` and clips every button tap. Use normal flow + safe-area padding on control roots and `pointerEvents="box-none"` on interactive overlay wrappers.
3. **Never share one `useAnimatedStyle` across two `<Animated.View>` nodes**: Split scrim and control animated styles (e.g., `scrimAnimatedStyle` vs `centerAnimatedStyle`), and keep layout `zIndex` / `elevation` in static `StyleSheet` rules.
4. **Avoid unmemoized callbacks in `useEffect` on hidden modals**: Mounting a hidden modal (`visible={false}`) whose `useEffect` calls an unmemoized TanStack Query `mutation.reset()` creates a synchronous infinite render loop that freezes the JS thread (native MPV video keeps playing while taps and system Back stop working). Memoize `reset` with `useCallback`, run reset only on `true -> false` transitions, and mount heavy player panels lazily only when opened.
5. **Player entry, rotation & Android Activity themes**:
   - Mobile controls stay hidden on initial entry until manually toggled.
   - Wait for the fullscreen slide-in transition before rotating orientation; prevent portrait flash on quality switches.
   - Do not put legacy `android:windowFullscreen` in `values-v30` player themes; handle system bars & display cutouts via WindowInsets APIs.
   - Guard nullable Kotlin `MetadataRecord?` accesses (`metadata?.itemId`) in `NativePlayerSession.kt`.
6. **Auto-subtitles on mute**: Stay completely silent when no subtitle tracks are available; only show a notice when restart is required ([utils/autoSubtitleOnMute.ts](utils/autoSubtitleOnMute.ts)).

### Hills UI, Navigation & State

7. **Preserve centered capsule geometry**: "Flat" (`扁平`) bottom nav means flat dark surface without liquid-glass bevel—**never** an edge-to-edge full-width bar.
8. **No haptic feedback**: Keep [hooks/useHaptic.ts](hooks/useHaptic.ts) a no-op and `hapticsEnabled: false` across JS, native players, and carousels.
9. **Android favorite icons**: Bundled icon fonts can map filled/outline hearts to the same glyph under a white theme—render distinct visual states (unfavorited white outline vs. favorited filled pink) and invalidate all favorite queries per `(serverUrl, userId)` (Watching, Library, More, TV).
10. **Never persist live `Api` instances in React Query**: Any persisted query cache entry (e.g., user views) must store plain serializable data only, never Axios/SDK `Api` objects.
11. **Include `userId` in per-account query keys**: Every account-scoped React Query key (library counts, favorites, views) must include both server URL and `userId` so two accounts on the same server never share stale cache.
12. **Dark `RefreshControl`**: Always supply dark backing (`progressBackgroundColor`) and crisp light indicator (`colors` / `tintColor`) so pull-to-refresh is visible on dark surfaces.

### Android Build, CI & Packaging

13. **`expo-build-properties` key placement**: `useLegacyPackaging` and `enableBundleCompression` belong directly under `expo-build-properties.android`—nesting `useLegacyPackaging` under `packagingOptions.jniLibs` is silently ignored and inflates the APK by ~35 MB.
14. **Verify Android XML parent styles against actual AARs**: Never invent Material 3 style names (e.g., `Widget.Material3.Toolbar.Button.Navigation` does not exist; use `Widget.AppCompat.Toolbar.Button.Navigation`).
15. **R8 keep rules for new native reflection/JSON classes**: Keep ProGuard/R8 rules updated (`extraProguardRules` in `app.json` or module `consumer-rules.pro`) whenever adding custom Kotlin/Java classes accessed via reflection or serialization.
16. **GitHub Actions env & expressions**:
    - On `push`, `workflow_dispatch` `inputs.*` evaluate to `""`, not their `default` values; guard boolean opt-outs with `!== "false"` rather than `&& ... || true`.
    - Writing to `$GITHUB_ENV` only affects *subsequent* steps; pass variables explicitly if needed in the same step.
    - Do not enable Gradle `--configuration-cache` until configuration-time Node `.execute()` / `providers.exec` probes are removed from `build.gradle`.
    - When changing `app.json`, `plugins/`, or `modules/`, native fingerprint changes and CI runs a full Gradle build (~12–15 min); avoid slow local Gradle builds unless specifically debugging native compilation.

### Testing, i18n & Repo Invariants

17. **RNTL v14 is async**: Always `await render(...)`, `await fireEvent.press(...)`, and `await fireEvent.changeText(...)` in React Native Testing Library specs.
18. **Jest mock scoping & native module isolation**: Variables referenced inside `jest.mock(...)` factories must start with `mock`. Mock hooks that transitively import `JellyfinProvider` / `BackgroundDownloader` (e.g. `usePrefetchSeriesEpisodes`) in lightweight route/component tests.
19. **i18n checks**: Add/remove source keys in `translations/en.json` (and update `translations/zh-CN.json` when shipping localized Lumafin UI text so Chinese users never see raw keys). Verify no **new** missing keys with `bun scripts/check-i18n-keys.ts`—baseline `develop` has pre-existing unrelated missing/unused keys that should not be churned unless asked.
20. **`CLAUDE.test.ts` invariants**: Any change to tab groups, native modules, providers in `app/_layout.tsx`, or relative Markdown links/anchors in `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, or `GEMINI.md` is enforced by [CLAUDE.test.ts](CLAUDE.test.ts). Keep `CLAUDE.md` and `AGENTS.md` in sync.

## 4. Mandatory Multi-Place Sync Matrix (必须同步修改清单)

Before finishing a change in any area below, verify every coupled surface is updated together rather than patching only one screen or platform:

| Change area | Surfaces that must be updated together |
| --- | --- |
| **Player UI, gestures, menus, notices, playback logic** | Android Native (`NativePlayerActivity` / Compose / `PlayerViewModel.kt`), iOS Native (`NativePlayerViewController` / SwiftUI / `PlayerViewModel.swift`), JS Player (`direct-player.tsx` / `components/video-player/controls/*`), Remote/Cast (`utils/remotePlayer/*`), and both engines (`mpv` + `exoplayer`, incl. lockstep constants in `ExoPlayerView.kt` & `ExoPlayerEngine.kt`). |
| **Native player strings & config fields** | `translations/en.json` + `translations/zh-CN.json` → [utils/nativePlayer/buildNativePlayerConfig.ts](utils/nativePlayer/buildNativePlayerConfig.ts) → Android `PlayerStrings.kt` / `PlayerConfig.kt` → iOS `PlayerConfig.swift` (and native views reading them). |
| **Media item routing & context menus** | [components/common/TouchableItemRouter.tsx](components/common/TouchableItemRouter.tsx) (`itemRouter`), [components/cards/useItemCardBehavior.tsx](components/cards/useItemCardBehavior.tsx) (`getItemNavigation`), and [hooks/useItemActionSheet.ts](hooks/useItemActionSheet.ts) (long-press actions). |
| **Global card styling, favorites & played-state sync** | All entry surfaces (**Home**, **Watching**, **Library**, **More**, and **TV**), including invalidating every corresponding account-scoped React Query key on mutations. |
| **Multi-server identity & private accounts** | [utils/secureCredentials.ts](utils/secureCredentials.ts), [utils/multiServer.ts](utils/multiServer.ts), [hooks/useMultiServerSessions.ts](hooks/useMultiServerSessions.ts), [components/servers/ServersManager.tsx](components/servers/ServersManager.tsx), [components/home/HomeServerSwitcher.tsx](components/home/HomeServerSwitcher.tsx), [components/PreviousServersList.tsx](components/PreviousServersList.tsx), and all per-account `(serverUrl, userId)` query keys. |
| **UI copy & localization (i18n)** | Always update `translations/en.json` (source of truth checked by `scripts/check-i18n-keys.ts`) **and** `translations/zh-CN.json` (since Lumafin does not pull upstream Crowdin) in the same commit; verify no new missing keys are introduced. |
| **App settings, architecture & native config** | New [utils/atoms/settings.ts](utils/atoms/settings.ts) keys must be exposed in mobile/TV settings UI; new tabs/providers/native modules must update [CLAUDE.md](CLAUDE.md); new native reflection/serialization classes must update R8 keep rules (`app.json` `extraProguardRules` or module `consumer-rules.pro`). |

## 5. Development & Delivery Workflow

1. **Tooling**: Always use `bun` (pinned `1.4.5` in CI; older Bun versions fail on `bun.lock`). Never use `npm`, `yarn`, or `npx`.
2. **Minimum validation before committing**:
   ```bash
   bun run typecheck
   bun run check
   bunx jest <targeted-spec-files>
   ```
   Run `bunx jest CLAUDE.test.ts` whenever editing agent docs, routes, providers, or native modules.
3. **Git hygiene & worktrees**:
   - Multiple parallel sessions may share or leave dirty files in the working tree—always inspect `git status --short` and stage **only** task-specific files (never blind `git add .`).
   - Use Conventional Commits (`feat(scope):`, `fix(scope):`, `refactor(scope):`, `ci(scope):`, `docs(scope):`, `chore(scope):`).
   - `gh` default repo is configured to `Duzc01/Lumafin`.
4. **Delivery preference**: Once requested changes are implemented and validated locally, commit cleanly and push directly to `origin/develop` without pausing for routine push confirmation (unless the user asks for review/plan-only first).
