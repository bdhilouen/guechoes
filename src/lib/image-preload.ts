const preloadedUrls = new Set<string>();

/**
 * Deduplicated browser image preloader. Fetches each URL at most once per session.
 */
export function preloadImage(src: string | undefined): void {
  if (!src || preloadedUrls.has(src)) return;
  preloadedUrls.add(src);
  const img = new Image();
  img.src = src;
}
