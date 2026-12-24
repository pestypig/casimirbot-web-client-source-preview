import { DOC_MODULES } from "@/lib/docs/docModules";
import {buildDocManifest,buildProductionDocModules,compareDocCatalogEntries,ensureLeadingSlash,
  searchDocManifest,type DocManifestEntry} from "./docCatalog";
export {buildProductionDocModules,compareDocCatalogEntries,docCatalogTimestamp,type DocManifestEntry} from "./docCatalog";

const docModules: Record<string, () => Promise<string>> = import.meta.env.DEV
  ? DOC_MODULES
  : buildProductionDocModules();

const manifest=buildDocManifest(docModules);
export const DOC_MANIFEST = manifest.sort(compareDocCatalogEntries);

const ROUTE_INDEX = new Map(DOC_MANIFEST.map((entry) => [entry.route, entry]));

export function findDocEntry(path?: string | null) {
  if (!path) return null;
  const normalized = ensureLeadingSlash(path);
  return ROUTE_INDEX.get(normalized) ?? null;
}

export function filterDocManifestEntries(query:string,entries:DocManifestEntry[]=DOC_MANIFEST):DocManifestEntry[] {
  return searchDocManifest(query,entries);
}
