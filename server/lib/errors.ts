import { errorMessage, type ErrorCode, type ErrorParams } from '../../shared/errors.ts'

/** A problem caused by the request. Its message is safe to show to the user. */
export class AppError extends Error {
  readonly code: ErrorCode
  readonly params: ErrorParams
  readonly status: number

  constructor(code: ErrorCode, params: ErrorParams = {}, status = 400) {
    super(errorMessage(code, params))
    this.code = code
    this.params = params
    this.status = status
  }
}
