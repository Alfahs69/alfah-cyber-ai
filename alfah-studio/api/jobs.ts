import { del, get } from '@vercel/blob'
import { ApiError, createProject, getJob, listJobs } from './_lib/elevenlabs.js'
import { ALLOWED_VIDEO_TYPES, MAX_VIDEO_BYTES, errorResponse, isSameOriginRequest, json, jsonError, readJsonBody } from './_lib/http.js'

const PROJECT_ID = /^[A-Za-z0-9_-]{1,100}$/
const STORED_UPLOAD = /^uploads\/[A-Za-z0-9][A-Za-z0-9._-]{0,159}$/

export async function GET(request: Request): Promise<Response> {
  const id = new URL(request.url).searchParams.get('id')
  try {
    if (id === null) return json(await listJobs())
    if (!PROJECT_ID.test(id)) return jsonError(400, 'Invalid project id.')
    return json(await getJob(id))
  } catch (error) {
    return errorResponse(error, 'Could not load dubbing projects.')
  }
}

function parseVideoUrl(value: unknown): URL | null {
  if (typeof value !== 'string' || value.length > 2048) return null
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null
  } catch {
    return null
  }
}

async function fromUpload(pathname: string, name: string) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new ApiError(503, 'Video uploads are not configured: connect Vercel Blob so BLOB_READ_WRITE_TOKEN is set.', 'missing_blob_token')
  }
  const stored = await get(pathname, { access: 'private', useCache: false })
  if (!stored || stored.statusCode !== 200) throw new ApiError(404, 'Uploaded video was not found. Upload it again.', 'upload_missing')
  try {
    if (stored.blob.size > MAX_VIDEO_BYTES) throw new ApiError(413, 'Video exceeds 100 MB.', 'too_large')
    if (!ALLOWED_VIDEO_TYPES.includes(stored.blob.contentType)) throw new ApiError(415, 'Upload an MP4, MOV, WebM or MKV video.', 'unsupported_type')
    const file = await new Response(stored.stream).blob()
    return await createProject({ file: new Blob([file], { type: stored.blob.contentType }), filename: pathname.slice('uploads/'.length) }, name)
  } finally {
    // The upload is only a transfer buffer; ElevenLabs keeps its own copy once the project exists.
    await del(pathname).catch((error) => console.error('Could not delete uploaded blob', error))
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request)) return jsonError(403, 'Requests must come from this site.', 'forbidden_origin')
  if (!request.headers.get('content-type')?.includes('application/json')) {
    return jsonError(415, 'Send JSON with either "url" or an uploaded video "pathname".')
  }
  const body = await readJsonBody(request)
  if (!body) return jsonError(400, 'Request body must be valid JSON.')
  try {
    if (body.pathname !== undefined) {
      if (typeof body.pathname !== 'string' || !STORED_UPLOAD.test(body.pathname)) return jsonError(400, 'Invalid upload reference.')
      const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 200) : 'Uploaded video'
      return json(await fromUpload(body.pathname, name), 202)
    }
    const url = parseVideoUrl(body.url)
    if (!url) return jsonError(400, 'Enter a valid http(s) video URL.')
    return json(await createProject({ url: url.href }, url.pathname.split('/').filter(Boolean).pop() || url.hostname), 202)
  } catch (error) {
    return errorResponse(error, 'Could not start the dubbing project.')
  }
}
