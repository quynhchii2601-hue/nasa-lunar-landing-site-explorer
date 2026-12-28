/** Resolve an asset shipped from frontend/public under Vite's configured base path. */
export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;
}
