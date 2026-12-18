import type { Api } from "@jellyfin/sdk";
import type { LibraryApiGetItemsRequest } from "@jellyfin/sdk/lib/generated-client/api/library-api";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { getLibraryApi } from "@jellyfin/sdk/lib/utils/api";

const filePath = (item: BaseItemDto) =>
  item.Path?.replaceAll("\\", "/").replace(/\/+$/, "");

export function isDirectory(item: BaseItemDto) {
  return (
    item.Type === "Series" ||
    item.Type === "Season" ||
    item.Type === "Folder" ||
    item.IsFolder === true
  );
}

// Jellyfin can insert a season between a show directory and loose files
// even when there is no corresponding subdirectory on disk.
function isVirtualSeason(item: BaseItemDto, parent: BaseItemDto) {
  if (item.Type !== "Season") return false;
  const parentPath = filePath(parent);
  return (
    item.LocationType === "Virtual" ||
    (!!parentPath &&
      (filePath(item) === parentPath || (!item.Path && !item.LocationType)))
  );
}

export async function fetchFolderPage(
  api: Api,
  userId: string,
  folder: BaseItemDto,
  startIndex: number,
  limit: number,
) {
  const library = getLibraryApi(api);
  const query: LibraryApiGetItemsRequest = {
    userId,
    parentId: folder.Id,
    recursive: false,
    collapseBoxSetItems: false,
    isMissing: false,
    sortBy: ["IsFolder", "SortName"],
    sortOrder: ["Ascending"],
    enableImageTypes: ["Primary", "Backdrop", "Thumb"],
    imageTypeLimit: 1,
    fields: ["Path", "PrimaryImageAspectRatio"],
  };
  const { data } = await library.getItems({ ...query, startIndex, limit });
  const children = data.Items ?? [];
  const entries: BaseItemDto[] = [];
  for (const child of children) {
    if (!child.Id) continue;
    if (isVirtualSeason(child, folder)) {
      const result = await library.getItems({ ...query, parentId: child.Id });
      entries.push(...(result.data.Items ?? []));
    } else {
      entries.push(child);
    }
  }
  // Pagination follows the original rows, including any virtual seasons.
  const next = startIndex + children.length;
  return {
    entries,
    next:
      children.length && next < (data.TotalRecordCount ?? 0) ? next : undefined,
  };
}

/** A multi-episode file can have several metadata records, but only one path. */
export function folderEntries(
  items: BaseItemDto[],
  parent: BaseItemDto,
): BaseItemDto[] {
  // A library root can span several disks. Only a physical subfolder has
  // a meaningful path boundary, even if Jellyfin has merged two shows.
  const directory =
    parent.Type === "Series" ||
    parent.Type === "Season" ||
    parent.Type === "Folder"
      ? filePath(parent)
      : undefined;
  const seen = new Set<string>();
  const entries: BaseItemDto[] = [];
  for (const item of items) {
    if (!item.Id || item.IsPlaceHolder || item.LocationType === "Virtual") {
      continue;
    }
    const path = filePath(item);
    if (directory && path && !path.startsWith(`${directory}/`)) continue;
    const key = path || item.Id;
    if (seen.has(key)) continue;
    seen.add(key);
    const name = path?.split("/").pop();
    entries.push(name ? { ...item, Name: name } : item);
  }
  return entries;
}
