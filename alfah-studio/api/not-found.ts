import { jsonError } from './_lib/http.js'

const notFound = () => jsonError(404, 'API route not found.', 'not_found')

export const GET = notFound
export const POST = notFound
export const PUT = notFound
export const PATCH = notFound
export const DELETE = notFound
