const API_BASE = 'https://api.elevenlabs.io/v1/dubbing/project'
const APP_TAG = 'alfah-studio'
export const TARGET_LANGUAGE = 'ha'

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message)
  }
}

type ProviderFailure = { code?: string; message?: string } | null

type Project = {
  project_id: string
  status: 'queued' | 'preparing' | 'processing' | 'ready' | 'failed' | 'rejected'
  reference: string | null
  language_ids?: string[]
  error?: ProviderFailure
  created_at: string
}

type LanguageTarget = {
  language_id: string
  target_language: string
  status: 'queued' | 'processing' | 'completed' | 'stale' | 'failed'
  outputs?: { lossless_audio?: string | null; subtitles?: string | null } | null
  error?: ProviderFailure
}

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

function apiKey(): string {
  const key = process.env.ELEVENLABS_API_KEY?.trim()
  if (!key) {
    throw new ApiError(503, 'Dubbing is not configured: ELEVENLABS_API_KEY is missing on the server.', 'missing_api_key')
  }
  return key
}

function providerMessage(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null
  const record = data as Record<string, unknown>
  const detail = record.detail
  if (typeof detail === 'string') return detail
  if (detail && typeof detail === 'object' && !Array.isArray(detail) && typeof (detail as Record<string, unknown>).message === 'string') {
    return (detail as Record<string, string>).message
  }
  if (Array.isArray(detail) && detail[0] && typeof detail[0].msg === 'string') return detail[0].msg
  const error = record.error as Record<string, unknown> | undefined
  if (error && typeof error.message === 'string') return error.message
  return typeof record.message === 'string' ? record.message : null
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(API_BASE + path, { ...init, headers: { 'xi-api-key': apiKey(), ...init.headers } })
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(502, 'Could not reach the ElevenLabs API.', 'provider_unreachable')
  }
  const text = await response.text()
  let data: unknown = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = null
  }
  if (!response.ok) {
    const message = providerMessage(data)
    if (response.status === 401 || response.status === 403) {
      throw new ApiError(502, message ? `ElevenLabs rejected the API key: ${message}` : 'ElevenLabs rejected the API key. Check ELEVENLABS_API_KEY and its dubbing permission.', 'provider_auth')
    }
    if (response.status === 404) throw new ApiError(404, 'Project not found.', 'not_found')
    if (response.status === 429) throw new ApiError(429, message ?? 'ElevenLabs rate limit or quota reached. Try again shortly.', 'provider_rate_limited')
    if (response.status === 400 || response.status === 422) throw new ApiError(400, message ?? 'ElevenLabs rejected this video.', 'provider_rejected')
    throw new ApiError(502, message ?? `ElevenLabs returned HTTP ${response.status}.`, 'provider_error')
  }
  if (data === null) throw new ApiError(502, 'ElevenLabs returned an unexpected non-JSON response.', 'provider_bad_response')
  return data as T
}

function nameFromReference(reference: string | null): string | null {
  if (!reference) return null
  try {
    const parsed = JSON.parse(reference) as { app?: string; name?: string }
    return parsed.app === APP_TAG && typeof parsed.name === 'string' ? parsed.name : null
  } catch {
    return null
  }
}

function toJob(project: Project, name: string, language?: LanguageTarget): Job {
  const base = { id: project.project_id, name, createdAt: project.created_at }
  if (project.status === 'failed' || project.status === 'rejected') {
    return { ...base, status: 'failed', progress: 0, stage: project.status, error: project.error?.message ?? 'ElevenLabs could not process this video.' }
  }
  if (project.status === 'queued') return { ...base, status: 'queued', progress: 5, stage: 'Waiting in queue' }
  if (project.status !== 'ready' || !language) return { ...base, status: 'processing', progress: 25, stage: 'Transcribing source audio' }
  if (language.status === 'failed') {
    return { ...base, status: 'failed', progress: 0, stage: 'failed', error: language.error?.message ?? 'Hausa dubbing failed.' }
  }
  if ((language.status === 'completed' || language.status === 'stale') && language.outputs?.lossless_audio) {
    return {
      ...base,
      status: 'completed',
      progress: 100,
      stage: 'Completed',
      audioUrl: language.outputs.lossless_audio,
      subtitlesUrl: language.outputs.subtitles ?? undefined,
    }
  }
  return language.status === 'processing'
    ? { ...base, status: 'processing', progress: 75, stage: 'Dubbing into Hausa' }
    : { ...base, status: 'processing', progress: 50, stage: 'Waiting to dub' }
}

async function hausaTarget(projectId: string): Promise<LanguageTarget | undefined> {
  const { languages } = await request<{ languages: LanguageTarget[] }>(`/${encodeURIComponent(projectId)}/language`)
  return languages.find((language) => language.target_language.toLowerCase().startsWith(TARGET_LANGUAGE))
}

export async function createProject(source: { file: Blob; filename: string } | { url: string }, name: string): Promise<Job> {
  const form = new FormData()
  if ('url' in source) form.append('source_url', source.url)
  else form.append('file', source.file, source.filename)
  form.append('target_language', TARGET_LANGUAGE)
  form.append('reference', JSON.stringify({ app: APP_TAG, name: name.slice(0, 200) }))
  const project = await request<Project>('', { method: 'POST', body: form })
  return toJob(project, name)
}

export async function getJob(id: string): Promise<Job> {
  const project = await request<Project>(`/${encodeURIComponent(id)}`)
  const name = nameFromReference(project.reference)
  if (!name) throw new ApiError(404, 'Project not found.', 'not_found')
  const language = project.status === 'ready' ? await hausaTarget(id) : undefined
  return toJob(project, name, language)
}

export async function listJobs(): Promise<Job[]> {
  const { projects } = await request<{ projects: Project[] }>('?page_size=30&sort_direction=desc')
  const ours = projects.flatMap((project) => {
    const name = nameFromReference(project.reference)
    return name ? [{ project, name }] : []
  })
  return Promise.all(
    ours.map(async ({ project, name }) => toJob(project, name, project.status === 'ready' ? await hausaTarget(project.project_id) : undefined)),
  )
}
