import type { Api } from "@jellyfin/sdk";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";

const PENDING_ITEM_TTL_MS = 2 * 60_000;
const PENDING_ITEM_LIMIT = 4;

interface PendingItem {
  item: BaseItemDto;
  storedAt: number;
}

const pending = new Map<string, PendingItem>();

const itemKey = (apiBasePath: string, userId: string, itemId: string) =>
  `${apiBasePath}\n${userId}\n${itemId}`;

const prune = (now: number) => {
  for (const [key, entry] of pending) {
    if (now - entry.storedAt > PENDING_ITEM_TTL_MS) pending.delete(key);
  }
};

export const stashDirectPlayerItem = (
  api: Api | null | undefined,
  userId: string | undefined,
  item: BaseItemDto | null | undefined,
): void => {
  if (!api?.basePath || !userId || !item?.Id || !item.Type) return;
  const now = Date.now();
  prune(now);
  const key = itemKey(api.basePath, userId, item.Id);
  pending.delete(key);
  pending.set(key, { item, storedAt: now });
  while (pending.size > PENDING_ITEM_LIMIT) {
    const oldest = pending.keys().next().value;
    if (oldest === undefined) break;
    pending.delete(oldest);
  }
};

export const takeDirectPlayerItem = (
  api: Api | null | undefined,
  userId: string | undefined,
  itemId: string | undefined,
): BaseItemDto | null => {
  if (!api?.basePath || !userId || !itemId) return null;
  const now = Date.now();
  prune(now);
  const key = itemKey(api.basePath, userId, itemId);
  const entry = pending.get(key);
  pending.delete(key);
  return entry?.item ?? null;
};
