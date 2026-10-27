import { readFile } from 'node:fs/promises'
import { API_CONFIG, type ApiConfig } from '../config'

export const AUTH_EMAIL_TEMPLATE = Symbol('AUTH_EMAIL_TEMPLATE')

/** Reads the branded template once at startup, so a missing file fails the boot rather than the first sign-in. */
export const authEmailTemplateProvider = {
  provide: AUTH_EMAIL_TEMPLATE,
  inject: [API_CONFIG],
  useFactory: (config: ApiConfig): Promise<string> =>
    readAuthEmailTemplate(config),
}

export async function readAuthEmailTemplate(
  config: ApiConfig,
): Promise<string> {
  try {
    return await readFile(config.email.templatePath, 'utf8')
  } catch {
    throw new Error(
      `The branded sign-in template could not be read from ${config.email.templatePath}.`,
    )
  }
}
