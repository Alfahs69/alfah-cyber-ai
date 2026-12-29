import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import { ALLOWED_VIDEO_TYPES, MAX_VIDEO_BYTES, isSameOriginRequest, jsonError, json } from './_lib/http.js'

export const UPLOAD_PATH = /^uploads\/[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/

export async function POST(request: Request): Promise<Response> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return jsonError(503, 'Video uploads are not configured: connect Vercel Blob so BLOB_READ_WRITE_TOKEN is set.', 'missing_blob_token')
  }
  let body: HandleUploadBody
  try {
    body = (await request.json()) as HandleUploadBody
  } catch {
    return jsonError(400, 'Invalid upload request.')
  }
  if (body?.type === 'blob.generate-client-token' && !isSameOriginRequest(request)) {
    return jsonError(403, 'Uploads must come from this site.', 'forbidden_origin')
  }
  try {
    const result = await handleUpload({
      request,
      body,
      onBeforeGenerateToken: async (pathname) => {
        if (!UPLOAD_PATH.test(pathname)) throw new Error('Invalid upload path.')
        return {
          allowedContentTypes: ALLOWED_VIDEO_TYPES,
          maximumSizeInBytes: MAX_VIDEO_BYTES,
          addRandomSuffix: true,
          allowOverwrite: false,
          validUntil: Date.now() + 15 * 60 * 1000,
        }
      },
      onUploadCompleted: async () => {},
    })
    return json(result)
  } catch (error) {
    return jsonError(400, error instanceof Error ? error.message : 'Upload could not be authorized.', 'upload_rejected')
  }
}
