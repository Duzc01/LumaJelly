<p align="center">
  <img src="./assets/images/icon.png" alt="Lumafin" width="104">
</p>

<h1 align="center">Lumafin</h1>

<p align="center">
  A modern cross-platform Jellyfin client built with Expo and React Native.<br>
  Forked from <a href="https://github.com/streamyfin/streamyfin">Streamyfin</a>, with a Hills-inspired dark UI, dedicated native video player, multi-server federation, and LAN DLNA casting.
</p>

<p align="center">
  <a href="https://github.com/Duzc01/Lumafin/releases"><img alt="Releases" src="https://img.shields.io/github/v/release/Duzc01/Lumafin?include_prereleases&style=for-the-badge&color=8B5CF6"></a>
  <a href="https://github.com/Duzc01/Lumafin/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/Duzc01/Lumafin/total?style=for-the-badge&color=A855F7"></a>
  <a href="https://github.com/Duzc01/Lumafin/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/Duzc01/Lumafin?style=for-the-badge&color=C026D3"></a>
  <a href="./LICENSE.txt"><img alt="License" src="https://img.shields.io/github/license/Duzc01/Lumafin?style=for-the-badge&color=6D28D9"></a>
</p>

<p align="center">
  <img alt="Android 8.0 or later" src="https://img.shields.io/badge/Android-8.0+-3DDC84?style=flat-square&logo=android&logoColor=white">
  <img alt="Android TV" src="https://img.shields.io/badge/Android_TV-supported-3DDC84?style=flat-square&logo=androidtv&logoColor=white">
  <img alt="iOS 16.4 or later" src="https://img.shields.io/badge/iOS-16.4+-000000?style=flat-square&logo=apple">
  <img alt="Apple TV" src="https://img.shields.io/badge/tvOS-Apple_TV-000000?style=flat-square&logo=appletv">
  <img alt="Jellyfin 10.10 or later" src="https://img.shields.io/badge/Jellyfin-10.10+-00A4DC?style=flat-square&logo=jellyfin&logoColor=white">
</p>

<p align="center">
  <a href="https://github.com/Duzc01/Lumafin/releases/tag/dev-snapshot"><img height="44" alt="Download Android APK on GitHub" src="./assets/Download_on_Github_.png"></a>
  <a href="https://apps.obtainium.imranr.dev/redirect.html?r=obtainium://add/https://github.com/Duzc01/Lumafin"><img height="44" alt="Add to Obtainium" src="./assets/Download_with_Obtainium.png"></a>
</p>

---

## ✨ Highlights & Fork Additions

Lumafin installs cleanly side-by-side with upstream Streamyfin (`com.duzc.lumafin`, `lumafin://`) with upstream Expo/Firebase/Sentry endpoints stripped, and adds the following capabilities on top of Streamyfin:

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🎬 Dedicated Native Player & Dual Engines</h3>
      Native player UI on Android (<code>NativePlayerActivity</code> + Jetpack Compose) and iOS (SwiftUI) by default on mobile, paired with the JS player for TV and fallback. Plays via <a href="https://mpv.io/">mpv</a> or ExoPlayer with instant launch, prewarmed episode switching, bundled Noto Sans for ASS subtitle spacing, and Trickplay seek previews.
    </td>
    <td width="50%" valign="top">
      <h3>🎨 Hills-Inspired Dark UI (Mobile & TV)</h3>
      Compact dark glass aesthetics, below-artwork card titles, a centered flat floating capsule bottom bar (<code>Home</code>, <code>Library</code>, <code>Watching</code>, <code>More</code>), root-stack secondary screens, Xiaomi HyperOS glass/blur support, silent haptic-free interactions, and a matching widescreen Hills layout for TV.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h3>🌐 Multi-Server Federation & Private Accounts</h3>
      Sessions are keyed by <code>(serverUrl, userId)</code> so multiple accounts on the same server coexist cleanly. Aggregate Home, Watching, Libraries, and Search across servers in parallel with automatic session switching. Mark sensitive accounts as private—hidden everywhere until unlocked with 7 taps on the Server Manager header.
    </td>
    <td valign="top">
      <h3>📺 Smart Series, Library & Episode Controls</h3>
      Quick grid episode picker on series pages, season & episode drawer inside the player, per-series audio/subtitle track memory, auto-subtitles on mute, skip intro/outro controls, reliable next-episode autoplay with countdown card, and cleaner Library views (grouped All tab, latest-episode-per-show Continue Watching, and real-path Folder browsing).
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h3>📡 LAN DLNA / UPnP & Chromecast</h3>
      Built-in zero-dependency LAN UPnP/DLNA MediaRenderer discovery and playback (<code>modules/dlna-cast</code>), merged directly into the shared Cast output picker alongside Chromecast.
    </td>
    <td valign="top">
      <h3>📥 Offline, SyncPlay, Seerr & Audio</h3>
      Offline downloads (direct or transcoded), SyncPlay watch parties, <a href="https://github.com/seerr-team/seerr">Seerr</a> media requests, background Music & Audiobook playback on phones, and <a href="./docs/custom-headers.md">custom auth headers</a> for reverse proxies / Zero Trust gateways.
    </td>
  </tr>
</table>

> [!TIP]
> Lumafin remains compatible with the [Streamyfin Jellyfin plugin](https://github.com/streamyfin/jellyfin-plugin-streamyfin) for server-side defaults (Seerr sign-in, default audio/subtitle languages, download method, search provider, and Home layout).

## 📲 Install & Updates

Lumafin connects to **Jellyfin 10.10 or later**.

| Platform | How to get it | Update Channel |
| --- | --- | --- |
| **Android Phone** (Android 8.0+) | Download `Lumafin-<version>.apk` (`arm64-v8a`) from the [`dev-snapshot`](https://github.com/Duzc01/Lumafin/releases/tag/dev-snapshot) release on GitHub. | `dev-snapshot` (in-app update checker) |
| **Android TV** | Download `Lumafin-tv-<version>.apk` from the [`dev-tv-snapshot`](https://github.com/Duzc01/Lumafin/releases/tag/dev-tv-snapshot) release and sideload it. | `dev-tv-snapshot` (in-app update checker) |
| **iOS / iPadOS** (iOS 16.4+) | Build from source with Xcode (`bun run ios` / `bun run ios:unsigned-build`). | Source build |
| **Apple TV** (tvOS) | Build from source with Xcode (`bun run ios:tv` / `bun run ios:unsigned-build:tv`). | Source build |

- Phone and TV APKs are signed release builds pushed automatically from `develop`, using `@expo/fingerprint` fast JS repacking when native code is unchanged and keeping APK size under 50 MB via native library/bundle compression and R8 shrinking.
- Phone and TV builds pin their respective update tags at build time and deduplicate developer builds by commit SHA so TV and mobile update channels never cross-contaminate.

## 🛠️ Development

### Tech Stack

- **Runtime & Package Manager**: [Bun](https://bun.sh/) (always use `bun`, never `npm`, `yarn`, or `npx`)
- **Framework**: Expo SDK 58, React 19, `react-native-tvos`, Expo Router
- **Language & Quality**: TypeScript (strict), Biome, Jest + React Native Testing Library
- **State & Storage**: Jotai, TanStack Query, `react-native-mmkv`, `@jellyfin/sdk`
- **Custom Native Modules** (`modules/`): `mpv-player`, `exoplayer-player`, `dlna-cast`, `hyperos-glass`, `background-downloader`, `hero-carousel`, `tv-recommendations`, `tv-search`, `top-shelf-cache`, and more

### Commands

```bash
# Install dependencies
bun i

# Mobile (Android / iOS)
bun run prebuild
bun run android
bun run ios

# TV (Android TV / Apple TV)
bun run prebuild:tv
bun run android:tv
bun run ios:tv

# Validation
bun run typecheck
bun run check
bun run test:unit
```

For full environment setup, TV development notes, and repository conventions, see:

- [Contributing Guide](./CONTRIBUTING.md)
- [Architecture & Project Index (`CLAUDE.md`)](./CLAUDE.md)
- [Agent Guidelines & Multi-Player Sync Rules (`AGENTS.md`)](./AGENTS.md)
- [Custom Auth Headers](./docs/custom-headers.md)

## 💜 Acknowledgements

Lumafin is a fork of [Streamyfin](https://github.com/streamyfin/streamyfin), originally created by [Fredrik Burmester](https://github.com/fredrikburmester) and the Streamyfin contributors. Lumafin is not affiliated with Jellyfin or upstream Streamyfin.

Thanks also to:

- [Jellyfin](https://jellyfin.org/) and the [Jellyfin TypeScript SDK](https://github.com/jellyfin/jellyfin-sdk-typescript).
- [mpv](https://mpv.io/) and [MPVKit](https://github.com/mpvkit/MPVKit) for powering native playback.
- [Seerr](https://github.com/seerr-team/seerr) for media request integration.

## 📄 License

Lumafin is licensed under the [Mozilla Public License 2.0](./LICENSE.txt). You can use, modify, and share it; if you distribute a modified version, publish your changes to MPL-licensed files under the same license.

<p align="center"><sub>Lumafin is a client for streaming media you own and control, and contains no media of its own.</sub></p>
