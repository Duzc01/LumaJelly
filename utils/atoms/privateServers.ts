import { atom } from "jotai";

/**
 * In-memory-only set of private server session keys (`normalizedUrl::userId`
 * or `normalizedUrl::`) that have been temporarily revealed as public for the
 * current app run. Never persisted to MMKV/SecureStore, so restarting the app
 * automatically hides all private servers again.
 */
export const temporarilyRevealedServerKeysAtom = atom<readonly string[]>([]);
