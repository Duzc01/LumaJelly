import type { Api } from "@jellyfin/sdk";
import type { LibraryApiGetItemsRequest } from "@jellyfin/sdk/lib/generated-client/api/library-api";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { getLibraryApi } from "@jellyfin/sdk/lib/utils/api";

/**
 * Folder browser entry. Real Jellyfin directories drill via `fetchFolderPage`;
 * directories synthesized from nested file paths (e.g. single-movie folders or
 * subdirectories flattened inside a virtual season) drill in-memory via
 * `virtualChildren`.
 */
export interface FolderEntry extends BaseItemDto {
  virtualChildren?: BaseItemDto[];
}

const VIRTUAL_FOLDER_ID_PREFIX = "folder:";

const filePath = (item: BaseItemDto) =>
  item.Path?.replaceAll("\\", "/").replace(/\/+$/, "");

const parentDirectory = (normalizedPath: string): string | undefined => {
  const slash = normalizedPath.lastIndexOf("/");
  if (slash <= 0) return undefined;
  const parent = normalizedPath.slice(0, slash);
  // Avoid treating bare drive prefixes like "Z:" as a folder boundary.
  if (/^[a-zA-Z]:$/.test(parent)) return undefined;
  return parent;
};

const pathBasename = (normalizedPath: string): string | undefined => {
  const slash = normalizedPath.lastIndexOf("/");
  const name = slash >= 0 ? normalizedPath.slice(slash + 1) : normalizedPath;
  return name || undefined;
};

const relativeSegments = (
  normalizedPath: string,
  baseDir: string,
): string[] | null => {
  const prefix = `${baseDir}/`;
  if (!normalizedPath.startsWith(prefix)) return null;
  return normalizedPath.slice(prefix.length).split("/").filter(Boolean);
};

export function isVirtualFolder(item: BaseItemDto): item is FolderEntry {
  return (
    Array.isArray((item as FolderEntry).virtualChildren) ||
    Boolean(item.Id?.startsWith(VIRTUAL_FOLDER_ID_PREFIX))
  );
}

export function isDirectory(item: BaseItemDto) {
  return (
    item.Type === "Series" ||
    item.Type === "Season" ||
    item.Type === "Folder" ||
    item.IsFolder === true ||
    isVirtualFolder(item)
  );
}

// Jellyfin can insert a season between a show directory and loose files
// even when there is no corresponding subdirectory on disk.
function isVirtualSeason(item: BaseItemDto, parent: BaseItemDto) {
  if (item.Type !== "Season") return false;
  if (item.LocationType === "Virtual") return true;
  const parentPath = filePath(parent);
  if (!parentPath) return false;
  const seasonPath = filePath(item);
  return !seasonPath || seasonPath === parentPath;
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

const inferLibraryRootDirs = (
  items: BaseItemDto[],
  parent: BaseItemDto,
): string[] => {
  const roots = new Set<string>();

  const parentPath = filePath(parent);
  if (parentPath) {
    const prefix = `${parentPath}/`;
    if (items.some((item) => filePath(item)?.startsWith(prefix))) {
      roots.add(parentPath);
    }
  }

  // Direct folder items sit directly under their library root directory.
  for (const item of items) {
    if (!isDirectory(item)) continue;
    const normalized = filePath(item);
    const dir = normalized ? parentDirectory(normalized) : undefined;
    if (dir) roots.add(dir);
  }

  // Movie libraries often collapse every `<root>/<MovieDir>/<file.mkv>` into a
  // non-folder `Movie`. When two or more distinct movie subdirectories share a
  // grandparent directory (or a flat file sits directly inside that directory),
  // that directory is a real library root.
  const nonFolderParentDirs = new Set<string>();
  for (const item of items) {
    if (isDirectory(item)) continue;
    const normalized = filePath(item);
    const dir = normalized ? parentDirectory(normalized) : undefined;
    if (dir) nonFolderParentDirs.add(dir);
  }

  const subdirsByGrandparent = new Map<string, Set<string>>();
  for (const dir of nonFolderParentDirs) {
    const grandparent = parentDirectory(dir);
    if (!grandparent) continue;
    const set = subdirsByGrandparent.get(grandparent) ?? new Set<string>();
    set.add(dir);
    subdirsByGrandparent.set(grandparent, set);
  }

  for (const [grandparent, subdirs] of subdirsByGrandparent) {
    if (subdirs.size >= 2 || nonFolderParentDirs.has(grandparent)) {
      roots.add(grandparent);
    }
  }

  // Prefer the most specific matching root when paths are nested.
  return [...roots].sort((left, right) => right.length - left.length);
};

const normalizeDirectoryEntry = (
  item: BaseItemDto,
  name: string,
  normalizedPath?: string,
): FolderEntry => ({
  ...item,
  Name: name,
  Type: "Folder",
  IsFolder: true,
  ...(normalizedPath ? { Path: normalizedPath } : {}),
  SeriesId: undefined,
  SeriesName: undefined,
  SeasonId: undefined,
  SeasonName: undefined,
  ProductionYear: undefined,
  UserData: undefined,
});

const normalizeFileEntry = (item: BaseItemDto, name: string): FolderEntry => ({
  ...item,
  Name: name,
  Type:
    item.Type === "Audio" || item.Type === "AudioBook" ? item.Type : "Video",
  IsFolder: false,
  SeriesId: undefined,
  SeriesName: undefined,
  SeasonId: undefined,
  SeasonName: undefined,
  SeriesPrimaryImageTag: undefined,
  SeriesThumbImageTag: undefined,
  ParentPrimaryImageItemId: undefined,
  ParentPrimaryImageTag: undefined,
  ParentThumbItemId: undefined,
  ParentThumbImageTag: undefined,
  ParentBackdropItemId: undefined,
  ParentBackdropImageTags: undefined,
  ProductionYear: undefined,
});

/**
 * Projects raw Jellyfin items in a folder view strictly onto disk directories
 * and files:
 * - Normalizes directory items (`Series`, `Season`, `Folder`) to `Folder` with
 *   their real directory name so cards never inherit show badges/aspect ratios.
 * - Synthesizes real intermediate directories when Jellyfin collapses a
 *   single-movie folder (`<root>/<MovieDir>/<file.mkv>`) or flattens physical
 *   subdirectories (`Disc 1/01.mkv`) through a virtual season.
 * - Normalizes video/episode/movie files to `Video` with their real filename
 *   and own artwork, deduplicating multi-episode records sharing one path.
 */
export function folderEntries(
  items: BaseItemDto[],
  parent: BaseItemDto,
): FolderEntry[] {
  // A library root can span several disks. Only a physical subfolder has
  // a meaningful path boundary, even if Jellyfin has merged two shows.
  const directory =
    parent.Type === "Series" ||
    parent.Type === "Season" ||
    parent.Type === "Folder" ||
    isVirtualFolder(parent)
      ? filePath(parent)
      : undefined;

  const libraryRoots = directory ? [] : inferLibraryRootDirs(items, parent);

  // If Jellyfin already returned a real folder item for a path, let that real
  // folder handle drill-down instead of synthesizing a partial wrapper.
  const realDirPaths = new Set<string>();
  for (const item of items) {
    if (!isDirectory(item)) continue;
    const normalized = filePath(item);
    if (normalized) realDirPaths.add(normalized);
  }

  const seenFiles = new Set<string>();
  const seen = new Set<string>();
  const synthesizedDirs = new Map<string, FolderEntry>();
  const entries: FolderEntry[] = [];

  const addSynthesizedChild = (
    dirPath: string,
    dirName: string,
    child: BaseItemDto,
  ) => {
    if (realDirPaths.has(dirPath)) return;
    const existing = synthesizedDirs.get(dirPath);
    if (existing) {
      existing.virtualChildren?.push(child);
      return;
    }
    if (seen.has(dirPath)) return;
    seen.add(dirPath);
    const synthetic: FolderEntry = {
      Id: `${VIRTUAL_FOLDER_ID_PREFIX}${dirPath}`,
      Name: dirName,
      Type: "Folder",
      IsFolder: true,
      Path: dirPath,
      virtualChildren: [child],
    };
    synthesizedDirs.set(dirPath, synthetic);
    entries.push(synthetic);
  };

  for (const item of items) {
    if (!item.Id || item.IsPlaceHolder || item.LocationType === "Virtual") {
      continue;
    }

    const path = filePath(item);
    if (directory && path && !path.startsWith(`${directory}/`)) continue;

    if (path && !isDirectory(item)) {
      if (seenFiles.has(path)) continue;
      seenFiles.add(path);

      const baseDir =
        directory ?? libraryRoots.find((root) => path.startsWith(`${root}/`));
      const segments = baseDir ? relativeSegments(path, baseDir) : null;
      if (baseDir && segments && segments.length > 1) {
        const dirName = segments[0];
        addSynthesizedChild(`${baseDir}/${dirName}`, dirName, item);
        continue;
      }
    }

    const key = path || item.Id;
    if (seen.has(key)) continue;
    seen.add(key);

    const name = (path ? pathBasename(path) : undefined) ?? item.Name ?? "";
    if (isDirectory(item)) {
      entries.push(normalizeDirectoryEntry(item, name, path));
    } else {
      entries.push(normalizeFileEntry(item, name));
    }
  }
  return entries;
}
