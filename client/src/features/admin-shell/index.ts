/** What every admin screen shares: the page frame, saving, and paged lists. */
export { AdminPage } from "./components/admin-page";
export { ImportFile } from "./components/import-file";
export type { ParsedFile } from "./hooks/use-import-file";
export { ListState } from "./components/list-state";
export { VersionBadge } from "./components/version-badge";
export { useAdminMutation } from "./hooks/use-admin-mutation";
export { useConfirmedSave } from "./hooks/use-confirmed-save";
export { usePagedList, type PagedList } from "./hooks/use-paged-list";
