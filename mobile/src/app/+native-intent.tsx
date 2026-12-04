export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string | null {
  if (path.includes("oauthredirect")) {
    return initial ? "/" : null;
  }
  return path;
}
