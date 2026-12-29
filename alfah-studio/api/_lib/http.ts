export const MAX_VIDEO_BYTES = 100 * 1024 * 1024
export const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska']

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
}

export function jsonError(status: number, error: string, code?: string): Response {
  return json(code ? { error, code } : { error }, status)
}

export async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json()
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null
  } catch {
    return null
  }
}

// Browser mutations must come from this site; blocks cross-site form/fetch abuse of paid endpoints.
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return false
  let originHost: string
  try {
    originHost = new URL(origin).host
  } catch {
    return false
  }
  const hosts = [request.headers.get('x-forwarded-host'), request.headers.get('host')]
    .flatMap((value) => (value ? value.split(',').map((part) => part.trim()) : []))
  return hosts.includes(originHost)
}

export function errorResponse(error: unknown, fallback: string): Response {
  if (error && typeof error === 'object' && 'status' in error && 'message' in error) {
    const { status, message, code } = error as { status: number; message: string; code?: string }
    return jsonError(status, message, code)
  }
  console.error(fallback, error)
  return jsonError(500, fallback)
}
