import type { ErrorCode, ErrorParams } from '../../shared/errors.ts'
import type { State } from '../../shared/types.ts'

/** Runs an action on the server. Resolves to undefined when it fails. */
export type Act = <T = null>(action: string, args?: object) => Promise<T | undefined>

/** A failed request. `message` is the English text, used when there is no code. */
export interface ApiError {
  code?: ErrorCode
  params?: ErrorParams
  message?: string
}

export interface PageProps {
  state: State
  act: Act
  revision: number
}
