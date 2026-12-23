import type { ErrorRequestHandler } from 'express'
import { errorMessage } from '../../shared/errors.ts'
import { AppError } from '../lib/errors.ts'

export const handleErrors: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error)
  const missing = error.code === 'ENOENT'
  const status: number = error instanceof AppError ? error.status : missing ? 404 : (error.status ?? 500)
  if (status >= 500) console.error(error)
  if (error instanceof AppError) {
    res.status(status).json({ error: error.message, code: error.code, params: error.params })
    return
  }
  const code = missing ? 'notFound' : status >= 500 ? 'internal' : undefined
  res.status(status).json({ error: code ? errorMessage(code) : error.message, code })
}
