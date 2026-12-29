import { upload } from '@vercel/blob/client'

export type Job = {
  id: string
  name: string
  status: 'queued' | 'processing' | 'completed' | 'failed'
  progress: number
  stage: string
  error?: string
  audioUrl?: string
  subtitlesUrl?: string
  createdAt: string
}

export class RequestError extends Error {}

export async function readJson<T>(response: Response): Promise<T> {
  const text = await response.text()
  let data: unknown
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    throw new RequestError(
      response.ok
        ? 'The server returned an unexpected response. Please try again.'
        : `The server returned an unexpected response (HTTP ${response.status}). The API may not be deployed.`,
    )
  }
  if (!response.ok) {
    const message = data && typeof data === 'object' && 'error' in data && typeof data.error === 'string' ? data.error : null
    throw new RequestError(message ?? `Request failed (HTTP ${response.status}).`)
  }
  return data as T
}

async function request<T>(input: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(input, init)
  } catch {
    throw new RequestError('Could not reach the server. Check your connection and try again.')
  }
  return readJson<T>(response)
}

export const fetchJobs = () => request<Job[]>('/api/jobs')
export const fetchJob = (id: string) => request<Job>(`/api/jobs?id=${encodeURIComponent(id)}`)

const postJson = <T,>(body: unknown) =>
  request<T>('/api/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export const submitUrl = (url: string) => postJson<Job>({ url })

export async function submitFile(file: File, onProgress: (percent: number) => void): Promise<Job> {
  const safeName = file.name.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^[^A-Za-z0-9]+/, '').slice(0, 100) || 'video.mp4'
  let blob
  try {
    blob = await upload(`uploads/${safeName}`, file, {
      access: 'private',
      handleUploadUrl: '/api/upload',
      contentType: file.type,
      multipart: file.size > 8 * 1024 * 1024,
      onUploadProgress: ({ percentage }) => onProgress(Math.round(percentage)),
    })
  } catch (error) {
    throw new RequestError(error instanceof Error ? error.message.replace(/^Vercel Blob: /, '') : 'Upload failed.')
  }
  return postJson<Job>({ pathname: blob.pathname, name: file.name })
}
