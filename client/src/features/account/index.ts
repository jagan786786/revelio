/** Public API of the account feature. Other features import only from here. */
export { useAccount, type Account } from "./hooks/use-account";
export {
  initialsOf,
  type BuyingPreferences,
  type NotificationPreferences,
} from "./lib/preferences";
