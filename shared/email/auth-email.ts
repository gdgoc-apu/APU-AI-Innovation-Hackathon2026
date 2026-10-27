/** Values the branded sign-in template substitutes; it is the only place these placeholders are known. */
export type AuthEmailValues = {
  confirmationUrl: string
  email: string
  siteUrl: string
}

const SIGN_IN_SUBJECT = 'Sign in to APU Cloud Innovation Hackathon 2026'
const SIGNUP_SUBJECT =
  'Welcome to APU Cloud Innovation Hackathon 2026 · Confirm your account'

/** Subjects for the action types that carry authored copy. */
export const authEmailSubjects: Readonly<Record<string, string>> = {
  magiclink: SIGN_IN_SUBJECT,
  signup: SIGNUP_SUBJECT,
}

export const genericAuthEmailSubject =
  'Your APU Cloud Innovation Hackathon 2026 sign-in link'

/** The subject to send for an action type, falling back so an unforeseen type still arrives. */
export function authEmailSubject(actionType: string): string {
  return authEmailSubjects[actionType] ?? genericAuthEmailSubject
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

const PLACEHOLDER = /{{\s*\.(Email|SiteURL|ConfirmationURL)\s*}}/g

/** Fills the template's three placeholders, escaping every substituted value. */
export function renderAuthEmail(
  template: string,
  values: AuthEmailValues,
): string {
  const replacements: Readonly<Record<string, string>> = {
    Email: values.email,
    SiteURL: values.siteUrl,
    ConfirmationURL: values.confirmationUrl,
  }
  return template.replace(PLACEHOLDER, (_match, key: string) =>
    escapeHtml(replacements[key] ?? ''),
  )
}
