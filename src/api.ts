const base = 'https://route-posts.routemisr.com'
export const sessionKey = 'saha.session'

export type User = { _id: string; name: string; username?: string; photo?: string; email?: string; createdAt?: string }
export type Likes = { likes?: (string | { _id: string })[]; likesCount?: number }
export type Post = Likes & { _id: string; user?: User; body?: string; image?: string; createdAt?: string; commentsCount?: number; comments?: unknown[]; bookmarked?: boolean; sharedPost?: Post }
export type Comment = Likes & { _id: string; commentCreator?: User; repliesCount?: number; content?: string; image?: string; createdAt?: string }
type Result<T> = { success: boolean; message?: string; errors?: unknown; data: T; meta?: { pagination?: { nextPage?: number | null } } }
export type Page<T> = { items: T[]; next: number | null }
export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

export async function request<T>(path: string, options: { method?: string; token?: string; body?: FormData | object; signal?: AbortSignal } = {}): Promise<Result<T>> {
  const headers = new Headers({ Accept: 'application/json' })
  const { token, method, body, signal } = options
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (body && !(body instanceof FormData)) headers.set('Content-Type', 'application/json')
  const response = await fetch(`${base}${path}`, { method, headers, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined, signal })
  const json: Result<T> | null = response.status === 204 ? null : await response.json().catch(() => null)
  if (token && response.status === 401) window.dispatchEvent(new CustomEvent('saha-expired', { detail: token }))
  if ((!json && response.status !== 204) || !response.ok || json?.success === false) {
    const errors = json?.errors
    const detail = Array.isArray(errors) ? errors.filter(x => typeof x === 'string').join('; ') : typeof errors === 'string' ? errors : ''
    throw new ApiError(response.status, detail || json?.message || '')
  }
  return json ?? { success: true, data: undefined as T }
}
const id = encodeURIComponent
const query = (page: number, limit = 12) => `page=${page}&limit=${limit}`
export const postPath = (postId: string) => `/posts/${id(postId)}`
export const commentsPath = (postId: string) => `${postPath(postId)}/comments`
export const commentPath = (postId: string, commentId: string) => `${commentsPath(postId)}/${id(commentId)}`
export async function getPosts(token: string, page: number, mine: boolean, signal?: AbortSignal): Promise<Page<Post>> {
  const result = await request<{ posts: Post[] }>(mine ? `/posts/feed?only=me&${query(page)}` : `/posts?${query(page)}`, { token, signal })
  return { items: result.data.posts, next: result.meta?.pagination?.nextPage ?? null }
}
export async function getComments(token: string, postId: string, page: number, signal?: AbortSignal): Promise<Page<Comment>> {
  const result = await request<{ comments: Comment[] }>(`${commentsPath(postId)}?${query(page, 10)}`, { token, signal })
  return { items: result.data.comments, next: result.meta?.pagination?.nextPage ?? null }
}
export function messageBody(field: 'body' | 'content', text: string, image?: File) {
  const body = new FormData()
  if (text.trim()) body.set(field, text.trim())
  if (image) body.set('image', image)
  return body
}
export const httpsImage = (url?: string) => url?.startsWith('https://') ? url : undefined

export async function readPage<T>(path: string, key: string, token: string, page: number, signal?: AbortSignal): Promise<Page<T>> {
  const result = await request<Record<string, T[]>>(`${path}${path.includes('?') ? '&' : '?'}${query(page)}`, { token, signal })
  return { items: result.data[key], next: result.meta?.pagination?.nextPage ?? null }
}
