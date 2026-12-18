export class ApiError extends Error {
  readonly code: string | undefined
  readonly status: number | undefined

  constructor(message: string, details: { code?: string; status?: number } = {}) {
    super(message)
    this.name = 'ApiError'
    this.code = details.code
    this.status = details.status
  }
}
