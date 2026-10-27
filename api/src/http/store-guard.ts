import { HttpException, ServiceUnavailableException } from '@nestjs/common'

/** Turns a store failure into the answer its kind deserves; anything else is rethrown untouched. */
export function guardStore<F extends Error>(
  isFailure: (error: unknown) => error is F,
  toHttp: (failure: F) => HttpException,
): <T>(run: () => Promise<T>) => Promise<T> {
  return async (run) => {
    try {
      return await run()
    } catch (error) {
      if (!isFailure(error)) throw error
      throw toHttp(error)
    }
  }
}

export function unavailable(message: string): HttpException {
  return new ServiceUnavailableException({ code: 'unavailable', message })
}
