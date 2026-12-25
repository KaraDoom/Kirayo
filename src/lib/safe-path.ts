const HERE = "http://kirayo.invalid";

/** Only paths on this site, so a sign-in link can't send people elsewhere. */
export function safePath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || !URL.canParse(value, HERE)) return "/";
  const url = new URL(value, HERE);
  return url.origin === HERE && !url.pathname.startsWith("//") ? url.pathname + url.search : "/";
}
