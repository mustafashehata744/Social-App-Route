import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { readPage, request } from './api'
import type { Post, User } from './api'
import { More, usePages } from './paging'
import { useSession } from './session'
import { Avatar, Empty, ErrorBox, Loading, Media } from './ui'
import type { Copy } from './words'

export function People({ w }: { w: Copy }) {
  const { token } = useSession()
  const read = useCallback((page: number, signal: AbortSignal) => readPage<User>('/users/suggestions','suggestions',token,page,signal),[token])
  const list = usePages(read)
  return <section className="profile"><h1>{w.people}</h1>{list.loading && <Loading w={w}/>}<ErrorBox w={w} error={list.error} retry={() => list.load(list.next ?? 1)}/>{!list.loading && !list.error && !list.items.length && <Empty>{w.noPeople}</Empty>}
    <div className="mini-list">{list.items.map(person => <Link key={person._id} to={`/people/${encodeURIComponent(person._id)}`}><Avatar user={person}/><bdi>{person.name}</bdi></Link>)}</div><More w={w} next={list.next} loading={list.loading} load={list.load}/></section>
}

export function Person({ w }: { w: Copy }) {
  const { id = '' } = useParams()
  const { token, user } = useSession()
  const path = `/users/${encodeURIComponent(id)}`
  const [person, setPerson] = useState<User>()
  const [following, setFollowing] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(0)
  const read = useCallback((page: number, signal: AbortSignal) => readPage<Post>(`${path}/posts`,'posts',token,page,signal),[path,token])
  const list = usePages(read)
  useEffect(() => {
    const controller = new AbortController()
    setPerson(undefined); setError(null)
    request<{ user: User; isFollowing: boolean }>(`${path}/profile`, {token,signal:controller.signal}).then(r => {
      if (!controller.signal.aborted) {setPerson(r.data.user);setFollowing(Boolean(r.data.isFollowing))}
    }).catch(e => { if (!controller.signal.aborted) setError(e) })
    return () => controller.abort()
  }, [path,token,retry])
  async function toggle() {
    setBusy(true); setError(null)
    try { await request(`${path}/follow`, { token,method:'PUT' }); setFollowing(v=>!v); await list.load() }
    catch(e) { setError(e) } finally { setBusy(false) }
  }
  return <section className="profile"><h1>{w.publicProfile}</h1><ErrorBox w={w} error={error} retry={() => setRetry(v=>v+1)}/>{!person && !error && <Loading w={w}/>}
    {person && <><div className="profile-intro"><Avatar user={person} size="large"/><div><h2><bdi>{person.name}</bdi></h2>{person.username && <p><bdi>@{person.username}</bdi></p>}</div>{person._id!==user?._id && <button className="secondary" onClick={toggle} disabled={busy}>{following ? w.unfollow : w.follow}</button>}</div>
      <h2 className="grid-title">{w.feed}</h2><ErrorBox w={w} error={list.error} retry={() => list.load(list.next ?? 1)}/>{list.loading && <Loading w={w}/>}<div className="profile-grid">{list.items.map(post => <Link key={post._id} to={`/posts/${encodeURIComponent(post._id)}`} aria-label={`${w.openPost}: ${post.body?.slice(0,50) || w.postImage}`}>{post.image ? <Media src={post.image} alt={w.postImage}/> : <span dir="auto">{post.body}</span>}</Link>)}</div>{!list.loading&&!list.error&&!list.items.length&&<Empty>{w.noFeed}</Empty>}<More w={w} next={list.next} loading={list.loading} load={list.load}/></>}
  </section>
}

type Notice = { _id: string; type?: string; isRead?: boolean; actor?: User; sender?: User; post?: { _id: string }; message?: string }
export function Notifications({ w }: { w: Copy }) {
  const {token} = useSession()
  const [unreadOnly,setUnreadOnly] = useState(false)
  const [count,setCount] = useState<number>()
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>(null)
  const read = useCallback((page: number, signal: AbortSignal) => readPage<Notice>(`/notifications?unread=${unreadOnly}`,'notifications',token,page,signal),[token,unreadOnly])
  const list = usePages(read)
  const refreshCount = useCallback(async () => {
    try {setCount((await request<{unreadCount:number}>('/notifications/unread-count',{token})).data.unreadCount)} catch(e) {setError(e)}
  },[token])
  useEffect(() => {void refreshCount()},[refreshCount])
  async function mark(id?: string) {
    setBusy(true); setError(null)
    try { await request(id ? `/notifications/${encodeURIComponent(id)}/read` : '/notifications/read-all',{token,method:'PATCH'}); await Promise.all([list.load(),refreshCount()]) }
    catch(e) {setError(e)} finally {setBusy(false)}
  }
  return <section className="feed"><h1>{w.alerts}{count ? ` (${count})` : ''}</h1><div className="feed-tabs"><button className="text-button" aria-pressed={unreadOnly} onClick={()=>setUnreadOnly(v=>!v)}>{w.unread}</button><button className="text-button" disabled={busy||!count} onClick={()=>mark()}>{w.readAll}</button></div>
    <ErrorBox w={w} error={error || list.error} retry={()=>{list.load(list.next ?? 1);refreshCount()}}/>{list.loading && <Loading w={w}/>}{!list.loading&&!list.error&&!list.items.length && <Empty>{w.noAlerts}</Empty>}
    <ul className="comment-list">{list.items.map(item => {const actor=item.actor ?? item.sender;return <li className="notification" key={item._id}><Avatar user={actor}/><div><bdi>{actor?.name}</bdi><p dir="auto">{item.message || item.type || w.alerts}</p>{item.post?._id&&<Link to={`/posts/${encodeURIComponent(item.post._id)}`}>{w.openPost}</Link>}</div>{!item.isRead&&<button className="text-button" onClick={()=>mark(item._id)} disabled={busy}>{w.markRead}</button>}</li>})}</ul><More w={w} next={list.next} loading={list.loading} load={list.load}/></section>
}

export function PhotoForm({ w }: { w: Copy }) {
  const {token, retry} = useSession()
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>(null)
  const [message,setMessage] = useState('')
  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(null); setMessage('')
    const form=e.currentTarget, data=new FormData(form), photo=data.get('photo')
    if (!(photo instanceof File) || !['image/jpeg','image/png','image/webp'].includes(photo.type)) {setMessage(w.imageType);return}
    if (photo.size>4*1024*1024) {setMessage(w.imageSize);return}
    setBusy(true)
    try{await request('/users/upload-photo',{token,method:'PUT',body:data});form.reset();retry();setMessage(w.photoUpdated)}catch(e){setError(e)}finally{setBusy(false)}
  }
  return <form className="photo-form" onSubmit={upload}><label className="field">{w.uploadPhoto}<input name="photo" type="file" required accept="image/jpeg,image/png,image/webp"/></label><button className="secondary" disabled={busy}>{busy?w.saving:w.save}</button><ErrorBox w={w} error={error}/>{message&&<p role="status">{message}</p>}</form>
}
