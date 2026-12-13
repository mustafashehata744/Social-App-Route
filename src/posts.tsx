import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Bookmark, Repeat2, Grid2X2, Heart, ChevronDown, Ellipsis, RefreshCw, ImagePlus, MessageCircle, LockKeyhole, Plus, ArrowLeft, FileText } from 'lucide-react'
import { commentPath, commentsPath, getComments, getPosts, httpsImage, messageBody, postPath, readPage, request } from './api'
import type { Comment, Likes, Post } from './api'
import { Avatar, Confirm, Empty, ErrorBox, Loading, Media, Stamp } from './ui'
import { PhotoForm } from './social'
import { More, usePages } from './paging'
import { useSession } from './session'
import type { Copy, Lang } from './words'

type Localized = { w: Copy; lang: Lang }
function FeedPager({ w, next, loading, load, error, active }: { active: boolean; w: Copy; next: number | null; loading: boolean; load: (page: number) => void; error: unknown }) {
  const sentinel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const marker = sentinel.current
    if (!active || !marker || !next || loading || error || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect()
        load(next)
      }
    }, { rootMargin: '200px 0px' })
    observer.observe(marker)
    return () => observer.disconnect()
  }, [next, loading, load, error, active])
  if (!next) return null
  return <div ref={sentinel} className="feed-pager"><More w={w} next={next} loading={loading} load={load}/></div>
}
function Composer({ w, initial = '', editing = false, kind, reply = false, save, cancel }: { w: Copy; initial?: string; editing?: boolean; kind: 'post' | 'comment'; reply?: boolean; save: (text: string, image?: File) => Promise<unknown>; cancel?: () => void }) {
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
    <textarea ref={textField} aria-label={isPost ? w.postText : reply ? w.reply : w.commentText} placeholder={isPost ? undefined : reply ? w.writeReply : w.writeComment} dir="auto" rows={isPost ? 3 : 2} value={text} onChange={e => setText(e.target.value)} />
    {fileMessage && <p className="message problem" role="alert">{fileMessage}</p>}<ErrorBox error={error} w={w}/>
    <div className="composer-bottom">
      {isPost && <div className="attachment"><label className="file-button"><ImagePlus size={19} aria-hidden="true"/>{file ? w.changePhoto : w.addPhoto}<input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={e => {
        const pick = e.target.files?.[0]; setFileMessage(''); if (!pick) return
        if (!['image/jpeg','image/png','image/webp'].includes(pick.type)) { e.target.value=''; setFileMessage(w.imageType); return }
        if (pick.size > 4 * 1024 * 1024) { e.target.value=''; setFileMessage(w.imageSize); return }
        setFile(pick)
      }}/></label>{file && <button type="button" className="text-button" aria-label={w.removePhoto} title={w.removePhoto} onClick={() => { setFile(undefined); if (fileInput.current) fileInput.current.value='' }}><bdi>{file.name}</bdi> ×</button>}</div>}
      <div className="actions">{cancel && <button type="button" className="secondary" onClick={cancel} disabled={busy}>{w.cancel}</button>}<button className="primary" disabled={busy}>{busy ? w.saving : editing ? w.save : isPost ? w.publish : reply ? w.reply : w.sendComment}</button></div>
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
function PostItem({ post, w, lang, detail = false, changed, deleted, onHide }: Localized & { post: Post; detail?: boolean; changed: (post: Post) => void; deleted: () => void; onHide: () => void }) {
  const { token,user } = useSession()
  const [edit,setEdit] = useState(false)
  const [saved,setSaved] = useState<boolean>()
  const [share,setShare] = useState(false)
  const [shared,setShared] = useState(false)
  const [busy,setBusy] = useState(false)
  const [actionError,setActionError] = useState<unknown>(null)
  const options = useRef<HTMLDetailsElement>(null)
  const path = postPath(post._id)
  async function savePost() {
    options.current?.removeAttribute('open');setBusy(true);setActionError(null)
    try { const r=await request<{bookmarked?:boolean}>(`${path}/bookmark`,{token,method:'PUT'});setSaved(r.data?.bookmarked ?? !(saved ?? post.bookmarked)) }
    catch(e){setActionError(e)}finally{setBusy(false)}
  }
  async function repost(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();setBusy(true);setActionError(null)
    try { await request(`${path}/share`,{token,method:'POST',body:{body:String(new FormData(e.currentTarget).get('body') ?? '').trim()}});setShare(false);setShared(true) }
    catch(e){setActionError(e)}finally{setBusy(false)}
  }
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
    <header className="post-head"><Avatar user={post.user}/><div className="post-by"><strong>{post.user?._id ? <Link className="author-link" to={mine ? "/profile" : `/people/${encodeURIComponent(post.user._id)}`}><bdi>{post.user.name}</bdi></Link> : w.unknown}</strong><Stamp value={post.createdAt} lang={lang}/></div>
      <details className="post-tools dropdown" ref={options} onKeyDown={dismissMenu}><summary className="icon-button" aria-label={w.postMenu} title={w.postMenu}><Ellipsis size={20} aria-hidden="true"/></summary><div className="dropdown-items">
        {mine ? <><button type="button" onClick={()=>{options.current?.removeAttribute('open');setEdit(true)}}>{w.edit}</button><button type="button" className="deletion" onClick={()=>{options.current?.removeAttribute('open');setError(null);setConfirm(true)}}>{w.delete}</button></> : <button type="button" onClick={()=>{options.current?.removeAttribute('open');onHide()}}>{w.hidePost}</button>}
        <button type="button" disabled={busy} onClick={savePost}>{w.savePost}</button>
      </div></details>
    </header>
    {edit ? <Composer w={w} initial={post.body} kind="post" editing cancel={() => setEdit(false)} save={async (text, file) => {
      if (!text.trim() && !file && !httpsImage(post.image)) throw new Error('Empty post')
      const body = messageBody('body',text,file); if (!text.trim()) body.set('body','')
      const result=await request<{post?:Post}>(path,{token,method:'PUT',body});setEdit(false);changed(result.data?.post?._id?result.data.post:{...post,body:text.trim()})
    }}/> : <><Media src={post.image} alt={w.postImage}/>{post.body && <p className="post-text" dir="auto">{post.body}</p>}</>}
    <div className="post-reactions"><LikeButton record={post} path={path} w={w} lang={lang}/>{!detail ? <Link className="comment-link" aria-label={`${w.comments} ${new Intl.NumberFormat(lang).format(post.commentsCount ?? post.comments?.length ?? 0)}`} to={`/posts/${encodeURIComponent(post._id)}`}><MessageCircle size={19} aria-hidden="true"/><span>{new Intl.NumberFormat(lang).format(post.commentsCount ?? post.comments?.length ?? 0)}</span></Link> : <a className="comment-link" href="#comments" aria-label={w.comments} onClick={e=>{e.preventDefault();document.getElementById('comments')?.scrollIntoView()}}><MessageCircle size={19} aria-hidden="true"/></a>}
      <button className="like-button" type="button" onClick={savePost} disabled={busy} aria-pressed={Boolean(saved ?? post.bookmarked)} aria-label={w.savePost} title={w.savePost}><Bookmark size={18} fill={(saved ?? post.bookmarked) ? 'currentColor' : 'none'} aria-hidden="true"/></button>
      <button type="button" className="like-button" title={w.sharePost} aria-label={w.sharePost} aria-expanded={share} onClick={()=>setShare(v=>!v)}><Repeat2 size={20} aria-hidden="true"/></button>
    </div>
    {post.sharedPost?._id && <Link className="back" to={`/posts/${encodeURIComponent(post.sharedPost._id)}`}>{w.sharedPost}</Link>}
    {share&&<form className="composer" onSubmit={repost}><textarea name="body" aria-label={w.shareHint} placeholder={w.shareHint} rows={2}/><button className="primary" disabled={busy}>{w.sharePost}</button></form>}
    {shared&&<p className="message success" role="status">{w.shared}</p>}<ErrorBox w={w} error={actionError}/>
    {confirm && <Confirm title={w.deletePost} w={w} busy={deleting} error={error} onCancel={() => setConfirm(false)} onConfirm={remove}/>}
  </article>
}
function dismissMenu(e: React.KeyboardEvent<HTMLDetailsElement>) {
  if (e.key !== 'Escape') return
  e.currentTarget.removeAttribute('open')
  e.currentTarget.querySelector('summary')?.focus()
}
const eventName = 'nexora-feed-patch'
function hiddenKey(id?: string) { return `nexora.hidden.${id || 'guest'}` }
function hiddenPosts(id?: string): string[] {
  try { return JSON.parse(localStorage.getItem(hiddenKey(id)) || '[]') }
  catch { return [] }
}
function hidePost(postId: string, userId?: string) {
  localStorage.setItem(hiddenKey(userId),JSON.stringify([...new Set([...hiddenPosts(userId),postId])]))
  window.dispatchEvent(new CustomEvent(eventName,{detail:{remove:postId}}))
}
export function Feed({ w,lang,active }: Localized & {active:boolean}) {
  const { token,user } = useSession()
  const [compose,setCompose] = useState(false)
  const [tab, setTab] = useState<'all'|'following'|'saved'>('all')
  const [filtered,setFiltered] = useState(()=>hiddenPosts(user?._id))
  const [pulled,setPulled] = useState(false)
  const start = useRef<number | null>(null)
  const filter = useRef<HTMLDetailsElement>(null)
  const read = useCallback((page: number, signal: AbortSignal) => tab==='saved' ? readPage<Post>('/users/bookmarks','bookmarks',token,page,signal) : tab==='following' ? readPage<Post>('/posts/feed?only=following','posts',token,page,signal) : getPosts(token,page,false,signal),[token,tab])
  const list = usePages(read)
  const {setItems} = list
  useEffect(()=>{
    const patch = (e: Event) => {
      const {remove,post}=(e as CustomEvent<{remove?:string;post?:Post}>).detail
      if(remove){setFiltered(hiddenPosts(user?._id));setItems(prev=>prev.filter(p=>p._id!==remove))}
      if(post)setItems(prev=>prev.map(p=>p._id===post._id?{...p,...post}:p))
    }
    window.addEventListener(eventName,patch);return()=>window.removeEventListener(eventName,patch)
  },[setItems,user?._id])
  const tabs = [['all',w.allPosts],['following',w.following],['saved',w.saved]] as const
  return <section className="feed" aria-label={w.feed} onTouchStart={e=>{start.current=window.scrollY<=0?e.touches[0]?.clientY ?? null:null}}
    onTouchMove={e=>{if(start.current!==null && e.touches[0] && e.touches[0].clientY-start.current>55 && window.scrollY<=0)setPulled(true)}}
    onTouchCancel={()=>{start.current=null;setPulled(false)}}
    onTouchEnd={e=>{const y=start.current;start.current=null;setPulled(false);if(y!==null && e.changedTouches[0]?.clientY-y>75 && window.scrollY<=0&&!list.loading)void list.load()}}>
    <div className="feed-toolbar"><div className="feed-compose-title"><h1>{w.think}</h1><button className="primary" type="button" onClick={() => setCompose(v => !v)} aria-expanded={compose}><Plus size={17} aria-hidden="true"/>{w.newPost}</button></div>
      <div className="feed-tools"><details className="dropdown feed-filter" ref={filter} onKeyDown={dismissMenu}><summary className="secondary">{tabs.find(([key])=>key===tab)?.[1]}<ChevronDown size={15} aria-hidden="true"/></summary><div className="dropdown-items">{tabs.map(([key,label])=><button type="button" key={key} aria-pressed={tab===key} onClick={()=>{setTab(key);filter.current?.removeAttribute('open')}}>{label}</button>)}</div></details><button className="icon-button refresh-feed" title={w.feedRefresh} aria-label={w.feedRefresh} onClick={()=>list.load()} disabled={list.loading}><RefreshCw size={16} aria-hidden="true"/></button></div></div>
    {pulled&&<p className="message muted" role="status">{w.pullRefresh}</p>}
    {compose && <Composer w={w} kind="post" cancel={() => setCompose(false)} save={async (text,file) => { await request('/posts',{token,method:'POST',body:messageBody('body',text,file)}); setCompose(false); await list.load() }}/>}
    {list.loading && !list.items.length && <Loading w={w}/>}<ErrorBox error={list.error} w={w} retry={() => list.load(list.items.length ? list.next ?? 1 : 1)}/>
    {!list.loading && !list.error && !list.items.filter(p=>!filtered.includes(p._id)).length && <Empty>{tab==='saved' ? w.noSaved : tab==='following' ? w.noFollowing : w.noFeed}</Empty>}
    <div className="feed-posts">{list.items.filter(post=>!filtered.includes(post._id)).map(post => <PostItem key={post._id} post={post} w={w} lang={lang} onHide={()=>hidePost(post._id,user?._id)} changed={newPost=>setItems(items=>items.map(p=>p._id===newPost._id?{...p,...newPost}:p))} deleted={()=>setItems(items=>items.filter(p=>p._id!==post._id))}/>)}</div>
    <FeedPager w={w} next={list.next} loading={list.loading} load={list.load} error={list.error} active={active}/>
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
  const [showReplies,setShowReplies] = useState(false)
  async function remove() {
    setBusy(true); setError(null)
    try { await request(path,{token,method:'DELETE'}); setConfirm(false); changed() }
    catch (e) { setError(e) } finally { setBusy(false) }
  }
  return <li className="comment"><Avatar user={comment.commentCreator}/><div className="comment-body"><div className="comment-meta"><strong><bdi>{comment.commentCreator?.name || w.unknown}</bdi></strong><Stamp value={comment.createdAt} lang={lang}/></div>
    {edit ? <Composer w={w} initial={comment.content} kind="comment" editing cancel={() => setEdit(false)} save={async text => {await request(path,{token,method:'PUT',body:messageBody('content',text)}); setEdit(false);changed()}}/> : <><p dir="auto">{comment.content}</p><Media src={comment.image} alt={w.commentImage}/></>}
    {!edit && <div className="comment-actions"><LikeButton record={comment} path={path} w={w} lang={lang}/>{canDelete && <>{mine && <button className="text-button" onClick={() => setEdit(true)}>{w.edit}</button>}<button className="text-button deletion" onClick={() => {setError(null);setConfirm(true)}}>{w.delete}</button></>}</div>}
    <button className="text-button" onClick={() => setShowReplies(v=>!v)} aria-expanded={showReplies}>{w.replies}{comment.repliesCount ? ` (${comment.repliesCount})` : ""}</button>
    {showReplies && <Replies w={w} path={path} lang={lang} post={post}/>}
    {confirm && <Confirm title={w.deleteComment} w={w} busy={busy} error={error} onCancel={() => setConfirm(false)} onConfirm={remove}/>}
  </div></li>
}
function Replies({ w, lang, path, post }: Localized & { path: string; post: Post }) {
  const {token,user}=useSession()
  const read=useCallback((page:number,signal:AbortSignal)=>readPage<Comment>(`${path}/replies`,'replies',token,page,signal),[path,token])
  const list=usePages(read)
  return <section className="mini-list" aria-label={w.replies}>
    <Composer w={w} kind="comment" reply save={async text=>{await request(`${path}/replies`,{token,method:'POST',body:messageBody('content',text)});await list.load()}}/>
    <ErrorBox w={w} error={list.error} retry={()=>list.load(list.next ?? 1)}/>{list.loading&&<Loading w={w}/>}
    <ul className="comment-list">{list.items.map(item=><li className="comment" key={item._id}><Avatar user={item.commentCreator}/><div className="comment-body"><strong><bdi>{item.commentCreator?.name || w.unknown}</bdi></strong><p dir="auto">{item.content}</p><Media src={item.image} alt={w.commentImage}/><div className="comment-actions"><LikeButton w={w} lang={lang} path={commentPath(post._id,item._id)} record={item}/>{item.commentCreator?._id===user?._id&&<ReplyEdit w={w} path={commentPath(post._id,item._id)} item={item} reload={()=>list.load()}/>}</div></div></li>)}</ul>
    <More w={w} next={list.next} loading={list.loading} load={list.load}/>
  </section>
}
function ReplyEdit({w,path,item,reload}:{w:Copy;path:string;item:Comment;reload:()=>void}) {
  const {token}=useSession()
  const [editing,setEditing]=useState(false),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState<unknown>(null)
  return <>{editing ? <Composer w={w} kind="comment" reply initial={item.content} editing cancel={()=>setEditing(false)} save={async text=>{await request(path,{token,method:'PUT',body:messageBody('content',text)});setEditing(false);reload()}}/> : <><button className="text-button" onClick={()=>setEditing(true)}>{w.edit}</button><button className="text-button deletion" onClick={()=>setConfirm(true)}>{w.delete}</button></>}
    {confirm&&<Confirm w={w} title={w.deleteComment} busy={busy} error={error} onCancel={()=>{setError(null);setConfirm(false)}} onConfirm={async()=>{setBusy(true);try{await request(path,{token,method:'DELETE'});setConfirm(false);reload()}catch(e){setError(e)}finally{setBusy(false)}}}/>}
  </>
}
function PostComments({ post,w,lang }: Localized & { post: Post }) {
  const { token } = useSession()
  const read = useCallback((page: number, signal: AbortSignal) => getComments(token,post._id,page,signal),[token, post._id])
  const list = usePages(read)
  return <section className="thread" id="comments"><div className="thread-title"><h2>{w.comments}</h2></div><Composer w={w} kind="comment" save={async text => {await request(commentsPath(post._id),{token,method:'POST',body:messageBody('content',text)});await list.load()}}/>
    {list.loading && !list.items.length && <Loading w={w}/>}<ErrorBox error={list.error} w={w} retry={() => list.load(list.items.length ? list.next ?? 1 : 1)}/>{!list.loading && !list.error && !list.items.length && <Empty>{w.noComments}</Empty>}
    <ul className="comment-list">{list.items.map(comment => <CommentItem key={comment._id} w={w} lang={lang} comment={comment} post={post} changed={() => list.load()}/>)}</ul><More w={w} next={list.next} loading={list.loading} load={list.load}/>
  </section>
}
export function Detail({ w,lang }: Localized) {
  const { id = '' } = useParams()
  const { token,user } = useSession()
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
    {current && !error && <><PostItem key={current._id} post={current} detail w={w} lang={lang} onHide={()=>{hidePost(current._id,user?._id);nav("/")}} changed={post=>{setPost(post);window.dispatchEvent(new CustomEvent(eventName,{detail:{post}}));retry(v=>v+1)}} deleted={()=>{window.dispatchEvent(new CustomEvent(eventName,{detail:{remove:current._id}}));nav("/",{replace:true})}}/><PostComments key={current._id} post={current} w={w} lang={lang}/></>}
  </section>
}
export function Profile({ w }: { w: Copy }) {
  const { token,user } = useSession()
  const read = useCallback((page: number, signal: AbortSignal) => getPosts(token,page,true,signal),[token])
  const list = usePages(read)
  return <section className="profile"><h1>{w.profile}</h1><div className="profile-intro"><Avatar user={user ?? undefined} size="large"/><div><h2><bdi>{user?.name}</bdi></h2>{user?.username && <p><bdi>@{user.username}</bdi></p>}</div><Link to="/settings/password" className="secondary"><LockKeyhole size={16} aria-hidden="true"/>{w.settings}</Link></div>
    <PhotoForm w={w}/>
    <h2 className="grid-title"><Grid2X2 size={17} aria-hidden="true"/>{w.myPosts}</h2>
    <ErrorBox error={list.error} w={w} retry={() => list.load(list.items.length ? list.next ?? 1 : 1)}/>{list.loading && !list.items.length && <Loading w={w}/>}{!list.loading && !list.error && !list.items.length && <Empty>{w.noProfile}</Empty>}
    <div className="profile-grid">{list.items.map(post => <Link key={post._id} to={`/posts/${encodeURIComponent(post._id)}`} aria-label={`${w.openPost}: ${post.body?.trim().slice(0,60) || w.postImage}`}>{httpsImage(post.image) ? <Media src={post.image} alt={w.postImage}/> : <><FileText size={17} aria-hidden="true"/><span dir="auto">{post.body}</span></>}</Link>)}</div><More w={w} next={list.next} loading={list.loading} load={list.load}/>
  </section>
}
