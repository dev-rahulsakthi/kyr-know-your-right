export const SW_CACHE_NAME = "kyr-shell-v4";

export const SW_PRECACHE_URLS = [
  "/",
  "/offline.html",
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/icon.svg",
  "/kyr-logo.png",
] as const;

export function shouldHandleSwFetch(
  pathname: string,
  method: string,
  sameOrigin = true
): boolean {
  if (!sameOrigin) return false;
  if (method.toUpperCase() !== "GET") return false;
  if (pathname.startsWith("/api/")) return false;
  if (pathname.startsWith("/_next/webpack-hmr")) return false;
  return true;
}
