import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Grid2X2, Heart, ImagePlus, MessageCircle, LockKeyhole, Plus, ArrowLeft, FileText } from 'lucide-react'
import { commentPath, commentsPath, getComments, getPosts, httpsImage, messageBody, postPath, request } from './api'
import type { Comment, Likes, Page, Post } from './api'
import { Avatar, Confirm, Empty, ErrorBox, Loading, Media, Stamp } from './ui'
import { useSession } from './session'
import type { Copy, Lang } from './words'

type Localized = { w: Copy; lang: Lang }
function usePages<T extends { _id: string }>(read: (page: number, signal: AbortSignal) => Promise<Page<T>>) {
  const [items, setItems] = useState<T[]>([])
  const [next, setNext] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const call = useRef<AbortController | null>(null)
  const load = useCallback(async (page = 1) => {
    call.current?.abort()
    const controller = new AbortController()
    call.current = controller
    setError(null); setLoading(true)
    try {
      const result = await read(page, controller.signal)
      if (controller.signal.aborted) return
      setItems(previous => page === 1 ? result.items : [...new Map([...previous, ...result.items].map(item => [item._id,item])).values()]); setNext(result.next)
    } catch (e) { if (!controller.signal.aborted) setError(e) }
    finally { if (!controller.signal.aborted) setLoading(false) }
  }, [read])
  useEffect(() => { void load(); return () => call.current?.abort() }, [load])
  return { items, next, loading, error, load }
}
function More({ w, next, loading, load }: { w: Copy; next: number | null; loading: boolean; load: (page: number) => void }) {
  return next ? <button className="secondary more" disabled={loading} onClick={() => load(next)}>{loading ? w.loading : w.loadMore}</button> : null
}
function FeedPager({ w, next, loading, load, error }: { w: Copy; next: number | null; loading: boolean; load: (page: number) => void; error: unknown }) {
  const sentinel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const marker = sentinel.current
    if (!marker || !next || loading || error || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect()
        load(next)
      }
    }, { rootMargin: '200px 0px' })
    observer.observe(marker)
    return () => observer.disconnect()
  }, [next, loading, load, error])
  if (!next) return null
  return <div ref={sentinel} className="feed-pager"><More w={w} next={next} loading={loading} load={load}/></div>
}
function Composer({ w, initial = '', editing = false, kind, save, cancel }: { w: Copy; initial?: string; editing?: boolean; kind: 'post' | 'comment'; save: (text: string, image?: File) => Promise<unknown>; cancel?: () => void }) {
  const [text,setText] = useState(initial)
  const [file,setFile] = useState<File>()
  const [fileMessage,setFileMessage] = useState('')
  const [error,setError] = useState<unknown>(null)
  const [busy,setBusy] = useState(false)
  const textField = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const isPost = kind === 'post'
  useEffect(() => { if (editing || cancel) textField.current?.focus() }, [editing, cancel])
  async function submit(e: FormEvent) {
    e.preventDefault(); setError(null); setFileMessage('')
    if (!text.trim() && !file && !editing) { setFileMessage(isPost ? w.requiredPost : w.requiredComment); return }
    if (!isPost && !text.trim()) { setFileMessage(w.requiredComment); return }
    setBusy(true)
    try { await save(text, file); if (!editing) {setText(''); setFile(undefined); if (fileInput.current) fileInput.current.value = ''} }
    catch (e) { setError(e) } finally { setBusy(false) }
  }
  return <form className={`composer ${isPost ? 'post-composer' : 'comment-composer'}`} onSubmit={submit}>
    <textarea ref={textField} aria-label={isPost ? w.postText : w.commentText} placeholder={isPost ? w.writePost : w.writeComment} dir="auto" rows={isPost ? 3 : 2} value={text} onChange={e => setText(e.target.value)} />
    {fileMessage && <p className="message problem" role="alert">{fileMessage}</p>}<ErrorBox error={error} w={w}/>
    <div className="composer-bottom">
      {isPost && <div className="attachment"><label className="file-button"><ImagePlus size={19} aria-hidden="true"/>{file ? w.changePhoto : w.addPhoto}<input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={e => {
        const pick = e.target.files?.[0]; setFileMessage(''); if (!pick) return
        if (!['image/jpeg','image/png','image/webp'].includes(pick.type)) { e.target.value=''; setFileMessage(w.imageType); return }
        if (pick.size > 4 * 1024 * 1024) { e.target.value=''; setFileMessage(w.imageSize); return }
        setFile(pick)
      }}/></label>{file && <button type="button" className="text-button" aria-label={w.removePhoto} title={w.removePhoto} onClick={() => { setFile(undefined); if (fileInput.current) fileInput.current.value='' }}><bdi>{file.name}</bdi> ×</button>}</div>}
      <div className="actions">{cancel && <button type="button" className="secondary" onClick={cancel} disabled={busy}>{w.cancel}</button>}<button className="primary" disabled={busy}>{busy ? w.saving : editing ? w.save : isPost ? w.publish : w.sendComment}</button></div>
    </div>
  </form>
}
function LikeButton({ record, path, w, lang }: Localized & { record: Likes; path: string }) {
  const { user, token } = useSession()
  const initialLiked = (record.likes ?? []).some(like => (typeof like === 'string' ? like : like._id) === user?._id)
  const initialCount = record.likesCount ?? record.likes?.length ?? 0
  const [value, setValue] = useState<{ liked: boolean; count: number }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const { liked, count } = value ?? { liked: initialLiked, count: initialCount }
  async function toggle() {
    setBusy(true); setError(null)
    try {
      const response = await request<{ liked?: boolean; likesCount?: number }>(`${path}/like`, { token, method: 'PUT' })
      const nextLiked = response.data?.liked ?? !liked
      setValue({ liked: nextLiked, count: response.data?.likesCount ?? Math.max(0, count + (nextLiked === liked ? 0 : nextLiked ? 1 : -1)) })
    } catch (e) { setError(e) } finally { setBusy(false) }
  }
  return <><button className="like-button" type="button" aria-pressed={liked} aria-label={`${w.like} ${new Intl.NumberFormat(lang).format(count)}`} title={liked ? w.unlike : w.like} disabled={busy} onClick={toggle}><Heart size={19} fill={liked ? 'currentColor' : 'none'} aria-hidden="true"/><span>{new Intl.NumberFormat(lang).format(count)}</span></button><ErrorBox error={error} w={w}/></>
}
function PostItem({ post, w, lang, detail = false, changed, deleted }: Localized & { post: Post; detail?: boolean; changed: () => void; deleted: () => void }) {
  const { token,user } = useSession()
  const [edit,setEdit] = useState(false)
  const [confirm,setConfirm] = useState(false)
  const [deleting,setDeleting] = useState(false)
  const [error,setError] = useState<unknown>(null)
  const mine = Boolean(user?._id && user._id === post.user?._id)
  async function remove() {
    setDeleting(true); setError(null)
    try { await request(postPath(post._id), { token,method:'DELETE' }); setConfirm(false); deleted() }
    catch (e) { setError(e) } finally { setDeleting(false) }
  }
  return <article className="post" aria-label={detail ? w.detail : w.openPost}>
    <header className="post-head"><Avatar user={post.user}/><div className="post-by"><strong><bdi>{post.user?.name || w.unknown}</bdi></strong><Stamp value={post.createdAt} lang={lang}/></div>
      {mine && !edit && <div className="post-tools"><button className="text-button" onClick={() => setEdit(true)}>{w.edit}</button><button className="text-button deletion" onClick={() => { setError(null); setConfirm(true) }}>{w.delete}</button></div>}
    </header>
    {edit ? <Composer w={w} initial={post.body} kind="post" editing cancel={() => setEdit(false)} save={async (text, file) => {
      if (!text.trim() && !file && !httpsImage(post.image)) throw new Error('Empty post')
      const body = messageBody('body',text,file); if (!text.trim()) body.set('body','')
      await request(postPath(post._id), { token, method:'PUT', body }); setEdit(false); changed()
    }}/> : <><Media src={post.image} alt={w.postImage}/>{post.body && <p className="post-text" dir="auto">{post.body}</p>}</>}
    <div className="post-reactions"><LikeButton record={post} path={postPath(post._id)} w={w} lang={lang}/>{!detail && <Link className="comment-link" to={`/posts/${encodeURIComponent(post._id)}`}><MessageCircle size={19} aria-hidden="true"/>{w.comments}<span>{new Intl.NumberFormat(lang).format(post.commentsCount ?? post.comments?.length ?? 0)}</span></Link>}</div>
    {confirm && <Confirm title={w.deletePost} w={w} busy={deleting} error={error} onCancel={() => setConfirm(false)} onConfirm={remove}/>}
  </article>
}
export function Feed({ w,lang }: Localized) {
  const { token } = useSession()
  const [compose,setCompose] = useState(false)
  const read = useCallback((page: number, signal: AbortSignal) => getPosts(token,page,false,signal),[token])
  const list = usePages(read)
  return <section className="feed"><h1>{w.feed}</h1><div className="feed-toolbar"><div><strong>{w.allPosts}</strong> <span>{w.feedNote}</span></div><button className="primary" type="button" onClick={() => setCompose(v => !v)} aria-expanded={compose}><Plus size={17} aria-hidden="true"/>{w.newPost}</button></div>
    {compose && <Composer w={w} kind="post" cancel={() => setCompose(false)} save={async (text,file) => { await request('/posts',{token,method:'POST',body:messageBody('body',text,file)}); setCompose(false); await list.load() }}/>}
    {list.loading && !list.items.length && <Loading w={w}/>}<ErrorBox error={list.error} w={w} retry={() => list.load(list.items.length ? list.next ?? 1 : 1)}/>
    {!list.loading && !list.error && !list.items.length && <Empty>{w.noFeed}</Empty>}
    <div className="feed-posts">{list.items.map(post => <PostItem key={post._id} post={post} w={w} lang={lang} changed={() => list.load()} deleted={() => list.load()}/>)}</div>
    <FeedPager w={w} next={list.next} loading={list.loading} load={list.load} error={list.error}/>
  </section>
}
function CommentItem({ w, lang, comment, post, changed }: Localized & { comment: Comment; post: Post; changed: () => void }) {
  const { token,user } = useSession()
  const [edit,setEdit] = useState(false)
  const [confirm,setConfirm] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>(null)
  const mine = Boolean(user?._id && user._id === comment.commentCreator?._id)
  const canDelete = mine || Boolean(user?._id && user._id === post.user?._id)
  const path = commentPath(post._id,comment._id)
  async function remove() {
    setBusy(true); setError(null)
    try { await request(path,{token,method:'DELETE'}); setConfirm(false); changed() }
    catch (e) { setError(e) } finally { setBusy(false) }
  }
  return <li className="comment"><Avatar user={comment.commentCreator}/><div className="comment-body"><div className="comment-meta"><strong><bdi>{comment.commentCreator?.name || w.unknown}</bdi></strong><Stamp value={comment.createdAt} lang={lang}/></div>
    {edit ? <Composer w={w} initial={comment.content} kind="comment" editing cancel={() => setEdit(false)} save={async text => {await request(path,{token,method:'PUT',body:messageBody('content',text)}); setEdit(false);changed()}}/> : <><p dir="auto">{comment.content}</p><Media src={comment.image} alt={w.commentImage}/></>}
    {!edit && <div className="comment-actions"><LikeButton record={comment} path={path} w={w} lang={lang}/>{canDelete && <>{mine && <button className="text-button" onClick={() => setEdit(true)}>{w.edit}</button>}<button className="text-button deletion" onClick={() => {setError(null);setConfirm(true)}}>{w.delete}</button></>}</div>}
    {confirm && <Confirm title={w.deleteComment} w={w} busy={busy} error={error} onCancel={() => setConfirm(false)} onConfirm={remove}/>}
  </div></li>
}
function PostComments({ post,w,lang }: Localized & { post: Post }) {
  const { token } = useSession()
  const read = useCallback((page: number, signal: AbortSignal) => getComments(token,post._id,page,signal),[token, post._id])
  const list = usePages(read)
  return <section className="thread"><div className="thread-title"><h2>{w.comments}</h2></div><Composer w={w} kind="comment" save={async text => {await request(commentsPath(post._id),{token,method:'POST',body:messageBody('content',text)});await list.load()}}/>
    {list.loading && !list.items.length && <Loading w={w}/>}<ErrorBox error={list.error} w={w} retry={() => list.load(list.items.length ? list.next ?? 1 : 1)}/>{!list.loading && !list.error && !list.items.length && <Empty>{w.noComments}</Empty>}
    <ul className="comment-list">{list.items.map(comment => <CommentItem key={comment._id} w={w} lang={lang} comment={comment} post={post} changed={() => list.load()}/>)}</ul><More w={w} next={list.next} loading={list.loading} load={list.load}/>
  </section>
}
export function Detail({ w,lang }: Localized) {
  const { id = '' } = useParams()
  const { token } = useSession()
  const nav = useNavigate()
  const [post,setPost] = useState<Post | null>(null)
  const [error,setError] = useState<unknown>(null)
  const [attempt,retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController(); setError(null)
    request<{post:Post}>(postPath(id),{token,signal:controller.signal}).then(result => { if (!controller.signal.aborted) setPost(result.data.post) })
      .catch(e => { if (!controller.signal.aborted) setError(e) })
    return () => controller.abort()
  },[id,token,attempt])
  const current = post?._id === id ? post : null
  return <section className="feed"><Link to="/" className="back"><ArrowLeft size={17} aria-hidden="true"/>{w.back}</Link><h1>{w.detail}</h1>
    <ErrorBox error={error} w={w} retry={() => retry(v => v + 1)}/>{!current && !error && <Loading w={w}/>}
    {current && !error && <><PostItem key={current._id} post={current} detail w={w} lang={lang} changed={() => retry(v => v+1)} deleted={() => nav('/',{replace:true})}/><PostComments key={current._id} post={current} w={w} lang={lang}/></>}
  </section>
}
export function Profile({ w }: { w: Copy }) {
  const { token,user } = useSession()
  const read = useCallback((page: number, signal: AbortSignal) => getPosts(token,page,true,signal),[token])
  const list = usePages(read)
  return <section className="profile"><h1>{w.profile}</h1><div className="profile-intro"><Avatar user={user ?? undefined} size="large"/><div><h2><bdi>{user?.name}</bdi></h2>{user?.username && <p><bdi>@{user.username}</bdi></p>}</div><Link to="/settings/password" className="secondary"><LockKeyhole size={16} aria-hidden="true"/>{w.settings}</Link></div>
    <h2 className="grid-title"><Grid2X2 size={17} aria-hidden="true"/>{w.myPosts}</h2>
    <ErrorBox error={list.error} w={w} retry={() => list.load(list.items.length ? list.next ?? 1 : 1)}/>{list.loading && !list.items.length && <Loading w={w}/>}{!list.loading && !list.error && !list.items.length && <Empty>{w.noProfile}</Empty>}
    <div className="profile-grid">{list.items.map(post => <Link key={post._id} to={`/posts/${encodeURIComponent(post._id)}`} aria-label={`${w.openPost}: ${post.body?.trim().slice(0,60) || w.postImage}`}>{httpsImage(post.image) ? <Media src={post.image} alt={w.postImage}/> : <><FileText size={17} aria-hidden="true"/><span dir="auto">{post.body}</span></>}</Link>)}</div><More w={w} next={list.next} loading={list.loading} load={list.load}/>
  </section>
}
