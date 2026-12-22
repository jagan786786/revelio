/**
 * A notification's link is followed only if it is a path inside this app ("/compare?…").
 * The API only stores such paths; this is the second lock, so nothing can send a buyer
 * to another site ("//evil.example", "javascript:…", "https://…").
 */
export function inAppPath(link: string | null): string | null {
  if (!link || !link.startsWith("/") || link.startsWith("//") || link.includes("\\")) return null;
  return /^\/[A-Za-z0-9/_?=&.-]*$/.test(link) ? link : null;
}
