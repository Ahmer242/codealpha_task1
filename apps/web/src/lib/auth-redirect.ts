const ALLOWED_CONFIRM_REDIRECTS = new Set(["/onboarding", "/home", "/reset-password"]);

export function sanitizeConfirmRedirect(nextParam: string | null | undefined): string {
  if (!nextParam) {
    return "/onboarding";
  }
  const trimmed = nextParam.trim();
  if (ALLOWED_CONFIRM_REDIRECTS.has(trimmed)) {
    return trimmed;
  }
  return "/onboarding";
}
