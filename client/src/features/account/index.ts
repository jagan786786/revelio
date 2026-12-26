/** Public API of the account feature. Other features import only from here. */
export { useAccount, type Account } from "./hooks/use-account";
export { useKeepPermissionsFresh, usePermissions, type Permissions } from "./hooks/use-permissions";
export { RequirePermission } from "./components/require-permission";
export {
  initialsOf,
  type BuyingPreferences,
  type NotificationPreferences,
} from "./lib/preferences";
