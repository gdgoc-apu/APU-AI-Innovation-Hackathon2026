/**
 * Builds the link Supabase verifies: opening it hands the browser back to the portal
 * with a PKCE code, so the session completes exactly as a dashboard-issued link does.
 */
export function confirmationUrl(input: {
  supabaseUrl: string
  tokenHash: string
  actionType: string
  redirectTo: string
  siteUrl: string
  allowedOrigins: readonly string[]
}): string {
  const query = new URLSearchParams({
    token: input.tokenHash,
    type: input.actionType,
  })
  const target = trustedRedirect(input)
  if (target) query.set('redirect_to', target)
  return `${input.supabaseUrl.replace(/\/+$/, '')}/auth/v1/verify?${query.toString()}`
}

/** Keeps the emailed link on our own site when the payload asks for another origin. */
function trustedRedirect(input: {
  redirectTo: string
  siteUrl: string
  allowedOrigins: readonly string[]
}): string | null {
  const ours = input.allowedOrigins[0]
  if (!ours) return input.siteUrl || null
  return originOf(input.redirectTo) === originOf(ours)
    ? input.redirectTo
    : `${ours.replace(/\/+$/, '')}/portal/`
}

function originOf(value: string): string | null {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    return url.origin
  } catch {
    return null
  }
}
