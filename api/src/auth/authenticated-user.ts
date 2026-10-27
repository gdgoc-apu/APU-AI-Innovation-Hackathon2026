import type { Request } from 'express'

export type AuthenticatedUser = {
  id: string
  email: string | null
}

export type AuthenticatedRequest = Request & {
  user?: AuthenticatedUser
  accessToken?: string
}
