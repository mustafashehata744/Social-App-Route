import { expect, test } from '@playwright/test'
import type { Page, Route } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { resolve } from 'node:path'
import { readFile } from 'node:fs/promises'

const API = 'https://route-posts.routemisr.com'
const fixtureUser = { _id:'me', name:'أحمد محمد', username:'ahmed_mohamed', email:'ahmed@example.com' }
const other = { _id:'other', name:'نورا حسن', username:'noura' }
const timestamp = '2026-12-11T11:12:00.000Z'
const image = 'https://images.example.com/courtyard.jpg'
const testPassword = 'Fixture!2026' // Contract test only; no account uses this value.
const newTestPassword = 'NewFixture!2026'
const screenshotPath = (name: string) => resolve('docs/screenshots',`${name}.png`)

type Post = { _id: string; user: typeof fixtureUser | typeof other; body: string; image?: string; commentsCount: number; bookmarked?: boolean; createdAt: string }
type Comment = { _id: string; content: string; commentCreator: typeof fixtureUser | typeof other; createdAt: string }
const fields = (route: Route, key: string) => {
  const body = route.request().postData() || ''
  return body.match(new RegExp(`name="${key}"\\r\\n\\r\\n([^\\r]*)`))?.[1] ?? ''
}
async function fixture(page: Page) {
  let token = 'fixture-token'
  let password = testPassword
  let createdPostId = 0
  let createdCommentId = 0
  let failFeed = false
  let liked = false
  let following = false
  let notices = [{_id:"notice1", type:"Follow", actor:other, isRead:false}]
  const replies: Comment[] = []
  const posts: Post[] = [
    {_id:'courtyard',user:other,body:'من وسط البلد النهارده. النور نازل على السلم بشكل حلو.',image,commentsCount:11,createdAt:timestamp},
    {_id:'notes',user:fixtureUser,body:'بقالي فترة بجرّب أصوّر الشارع الصبح. الشارع بيبقى هادي أوي قبل ما المحلات تفتح.',commentsCount:0,createdAt:timestamp},
    {_id:'wall',user:fixtureUser,body:'فاصل صغير من تصوير الجمعة.',image,commentsCount:0,createdAt:timestamp},
    {_id:'city',user:fixtureUser,body:'حكاية المبنى ده بدأت بسؤال بواب العمارة.',commentsCount:0,createdAt:timestamp},
  ]
  const comments = new Map<string,Comment[]>([['courtyard',Array.from({length:11}, (_,i) => ({_id:`c-${i}`,content:i===0?'الصورة دي من فين؟':i===1?'حلوة طريقة دخول النور هنا.':`تعليق ${i+1}`,commentCreator: i===0?fixtureUser:other,createdAt:timestamp}))]])
  const imageBody = await readFile(resolve('tests/courtyard.jpg'))
  await page.route(image, route => route.fulfill({body:imageBody,contentType:'image/jpeg'}))
  await page.route(`${API}/**`, async route => {
    const req = route.request(), url = new URL(req.url()), method = req.method()
    const path = url.pathname
    const ok = (data: object = {}, nextPage?: number | null) => route.fulfill({ json: { success:true, message:'success', data, ...(nextPage === undefined ? {} : { meta:{ pagination:{nextPage} } }) } })
    const err = (status: number, message: string) => route.fulfill({status,json:{success:false,message,errors:message}})
    if (path === '/users/signup' || path === '/users/signin') {
      expect(method).toBe('POST'); expect(req.headers().authorization).toBeUndefined()
      const body = req.postDataJSON()
      if (path.endsWith('signup')) {
        expect(body).toEqual({name:'Ahmed Mohamed',username:'ahmed_mohamed',email:'ahmed@example.com',dateOfBirth:'2000-01-01',gender:'male',password:testPassword,rePassword:testPassword})
        return ok({token,user:fixtureUser})
      }
      expect(body.login).toBe('ahmed@example.com')
      return body.password === password ? ok({token,user:fixtureUser}) : err(401,'incorrect email or password')
    }
    if (req.headers().authorization !== `Bearer ${token}`) return err(401,'token not provided')
    if (path === '/users/profile-data') return ok({user:fixtureUser})
    if (path === '/users/change-password') {
      expect(method).toBe('PATCH')
      expect(req.postDataJSON()).toEqual({password:testPassword,newPassword:newTestPassword})
      password = newTestPassword; token = 'rotated-fixture-token'; return ok({token})
    }
    if (path === '/users/bookmarks') return ok({bookmarks:posts.filter(p=>p.bookmarked)},null)
    if (path === '/users/suggestions') return ok({suggestions:[other]},null)
    if (path === '/users/other/profile') return ok({user:other,isFollowing:following})
    if (path === '/users/other/posts') return ok({posts:posts.filter(p=>p.user._id===other._id)},null)
    if (path === '/users/other/follow' && method==='PUT') {following=!following;return ok({isFollowing:following})}
    if (path === '/users/upload-photo' && method==='PUT') {expect(req.postData()).toContain('name="photo"');return ok()}
    if (path === '/notifications') return ok({notifications:url.searchParams.get('unread')==='true' ? notices.filter(n=>!n.isRead) : notices},null)
    if (path === '/notifications/unread-count') return ok({unreadCount:notices.filter(n=>!n.isRead).length})
    if (path.startsWith('/notifications/') && method==='PATCH') {notices=notices.map(n=>({...n,isRead:true}));return ok()}
    const pageNum = Number(url.searchParams.get('page') || 1)
    if ((path === '/posts' || path === '/posts/feed') && method === 'GET') {
      if (failFeed) { failFeed=false; return err(503,'unavailable') }
      if (path.endsWith('feed')) expect(url.searchParams.get('only')).toBe('me')
      const data = path === '/posts' ? posts : posts.filter(p => p.user._id === 'me')
      return ok({posts:data.slice((pageNum-1)*3,pageNum*3)},data.length>pageNum*3?pageNum+1:null)
    }
    if (path === '/posts' && method === 'POST') {
      const post = {_id:`p-${++createdPostId}`,user:fixtureUser,body:fields(route,'body'),commentsCount:0,createdAt:timestamp}
      posts.unshift(post);return ok({post})
    }
    const parts = path.split('/')
    const post = posts.find(p => p._id === parts[2]); if (!post) return err(404,'not found')
    if (parts.length === 3) {
      if (method === 'GET') return ok({post})
      expect(post.user._id).toBe('me')
      if (method === 'PUT') {post.body=fields(route,'body');return ok({post})}
      if (method === 'DELETE') {posts.splice(posts.indexOf(post),1);return ok()}
    }
    if (parts[3] === 'bookmark' && method === 'PUT') {post.bookmarked=!post.bookmarked;return ok({bookmarked:post.bookmarked})}
    if (parts[3] === 'share' && method === 'POST') {expect(req.postDataJSON().body).toBe('A short note');return ok()}
    if (parts[3] === 'likes' && method === 'GET') return ok({likes:liked?[fixtureUser]:[]},null)
    if (parts[3] === 'like' && method === 'PUT') { liked = !liked; return ok({liked,likesCount: liked ? 1 : 0}) }
    if (parts[3] !== 'comments') return err(404,'not found')
    const thread = comments.get(post._id) ?? []
    if (parts.length === 4 && method === 'GET') return ok({comments:thread.slice((pageNum-1)*10,pageNum*10)},thread.length>pageNum*10?pageNum+1:null)
    if (parts.length === 4 && method === 'POST') {
      const comment = {_id:`new-${++createdCommentId}`,content:fields(route,'content'),commentCreator:fixtureUser,createdAt:timestamp}
      thread.unshift(comment); comments.set(post._id,thread); post.commentsCount=thread.length; return ok({comment})
    }
    if (parts[5] === 'replies' && method === 'GET') return ok({replies},null)
    if (parts[5] === 'replies' && method === 'POST') {replies.push({_id:'reply1',content:fields(route,'content'),commentCreator:fixtureUser,createdAt:timestamp});return ok({reply:replies[0]})}
    if (parts[5] === 'like' && method === 'PUT') {liked=!liked;return ok({liked,likesCount:liked?1:0})}
    const comment = thread.find(c => c._id === parts[4]); if (!comment) return err(404,'not found')
    if (method === 'PUT') { expect(comment.commentCreator._id).toBe('me');comment.content=fields(route,'content');return ok({comment}) }
    if (method === 'DELETE') { thread.splice(thread.indexOf(comment),1); post.commentsCount=thread.length;return ok() }
    return err(405,'not allowed')
  })
  return { failFeed: () => {failFeed = true}, expire: () => {token='expired-in-fixture'} }
}
async function english(page: Page) { await page.addInitScript(() => localStorage.setItem('saha.language','en')) }
async function login(page: Page, password = testPassword) {
  await page.getByLabel('Email or phone number',{exact:true}).fill('ahmed@example.com')
  await page.getByLabel('Password',{exact:true}).fill(password)
  await page.getByRole('button',{name:'Log in',exact:true}).click()
}
async function noOverflow(page: Page) { expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width) }
async function accessible(page: Page) {
  const result = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()
  expect(result.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([])
}

test('signup, feed paging, post/comment CRUD, profile and password rotation', async ({page}) => {
  const exceptions: Error[] = []; page.on('pageerror',e=>exceptions.push(e))
  await fixture(page); await english(page); await page.goto('/#/signup')
  await page.getByLabel('Full name').fill('Ahmed Mohamed'); await page.getByLabel('Username').fill('ahmed_mohamed')
  await page.getByLabel('Email').fill('ahmed@example.com'); await page.getByLabel('Date of birth').fill('2000-01-01'); await page.getByLabel('Gender').selectOption('male')
  await page.getByLabel('Password',{exact:true}).fill(testPassword); await page.getByLabel('Confirm password').fill(testPassword)
  await page.getByRole('button',{name:'Create account'}).click(); await expect(page.getByRole('heading',{name:'What’s on your mind?',exact:true})).toBeVisible()
  await expect(page.locator('.feed-posts article').nth(2)).toBeVisible()
  await expect(async () => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(page.getByText('حكاية المبنى ده بدأت بسؤال بواب العمارة.')).toBeVisible({timeout:300})
  }).toPass({timeout:8000})
  await page.getByRole('button',{name:'New post'}).click(); await page.getByLabel('Post text').fill('Post from the browser test'); await page.getByRole('button',{name:'Publish'}).click()
  const owns = page.getByRole('article').filter({hasText:'Post from the browser test'}); await expect(owns).toBeVisible(); await owns.getByLabel('Post options').click(); await owns.getByRole('button',{name:'Edit'}).click()
  await page.getByLabel('Post text').fill('Updated in the browser test'); await page.getByRole('button',{name:'Save changes'}).click()
  await expect(page.getByText('Updated in the browser test')).toBeVisible(); await page.getByRole('article').filter({hasText:'Updated in the browser test'}).getByRole('link',{name:/Comments/}).click()
  await expect(page.getByText('No comments yet. Start the discussion.')).toBeVisible()
  await page.getByLabel('Comment text').fill('A browser test comment'); await page.getByRole('button',{name:'Comment',exact:true}).click()
  const row=page.getByRole('listitem').filter({hasText:'A browser test comment'}); await row.getByRole('button',{name:'Edit'}).click()
  await row.getByLabel('Comment text').fill('Updated browser test comment'); await page.getByRole('button',{name:'Save changes'}).click()
  await page.getByRole('listitem').filter({hasText:'Updated browser test comment'}).getByRole('button',{name:'Delete'}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Delete'}).click(); await expect(page.getByText('No comments yet. Start the discussion.')).toBeVisible()
  await page.getByRole('article').getByLabel('Post options').click(); await page.getByRole('article').getByRole('button',{name:'Delete'}).click(); await page.getByRole('dialog').getByRole('button',{name:'Delete'}).click()
  await expect(page.getByRole('heading',{name:'What’s on your mind?',exact:true})).toBeVisible(); await expect(page.getByText('Updated in the browser test')).toHaveCount(0)
  const foreign = page.getByRole('article').filter({hasText:'من وسط البلد النهارده.'}); await expect(foreign.getByRole('button',{name:'Edit'})).toHaveCount(0)
  const like = foreign.getByRole('button',{name:/^Like \d/}); await like.click(); await expect(like).toHaveAttribute('aria-pressed','true'); await like.click(); await expect(like).toHaveAttribute('aria-pressed','false')
  await foreign.getByRole('link',{name:/Comments/}).click(); await page.getByRole('button',{name:'Load more'}).click(); await expect(page.getByText('تعليق 11')).toBeVisible()
  await page.getByRole('navigation').getByRole('link',{name:'Your profile'}).click(); await expect(page.getByRole('heading',{name:'أحمد محمد'})).toBeVisible()
  await page.getByRole('link',{name:'Change password'}).click(); await page.getByLabel('Current password').fill(testPassword)
  await page.getByLabel('New password',{exact:true}).fill(newTestPassword); await page.getByLabel('Confirm new password').fill(newTestPassword)
  await page.getByRole('button',{name:'Save changes'}).click(); await expect(page.getByText('Password changed.')).toBeVisible()
  await page.reload(); await expect(page.getByRole('heading',{name:'Change password'})).toBeVisible()
  await page.getByRole('button',{name:'Log out'}).filter({visible:true}).click(); await login(page,newTestPassword); await expect(page.getByRole('heading',{name:'Change password',exact:true})).toBeVisible()
  expect(exceptions).toEqual([])
})

test('login errors, signed-out guard, retry and token expiry', async ({page}) => {
  const controls = await fixture(page); await english(page); await page.goto('/#/profile')
  await login(page,'Wrong!0987'); await expect(page.getByRole('alert')).toContainText('Check your email and password')
  await login(page); await expect(page.getByRole('heading',{name:'Your profile'})).toBeVisible()
  controls.failFeed(); await page.getByRole('navigation').getByRole('link',{name:'Posts',exact:true}).click(); await expect(page.getByRole('alert')).toContainText('Try again.')
  await page.getByRole('button',{name:'Try again'}).click(); await expect(page.getByText('من وسط البلد النهارده.',{exact:false})).toBeVisible()
  controls.expire(); await page.getByRole('navigation').getByRole('link',{name:'Your profile'}).click(); await expect(page.getByText('Your session ended. Log in again.')).toBeVisible()
})

for (const lang of ['ar','en'] as const) test(`all screens fit 360px and pass automated accessibility checks: ${lang}`,async ({page}) => {
  await fixture(page); if(lang==='en') await english(page)
  await page.setViewportSize({width:360,height:820}); await page.goto('/#/login'); await noOverflow(page); await accessible(page)
  if (lang==='ar' && process.env.SCREENSHOTS) await page.screenshot({path:screenshotPath('login-ar-mobile')})
  await page.goto('/#/signup'); await noOverflow(page); await accessible(page)
  if (lang==='ar' && process.env.SCREENSHOTS) await page.screenshot({path:screenshotPath('signup-ar-mobile')})
  await page.evaluate(()=>sessionStorage.setItem('saha.session','fixture-token'))
  for (const [path,title] of [['/','feed'],['/posts/courtyard','post'],['/profile','profile'],['/settings/password','password']]) {
    await page.goto(`/#${path}`); await page.reload(); await expect(page.locator('h1:visible')).toBeVisible()
    if (title==='feed' || title==='post') {
      await expect(page.locator('.post-image').first()).toBeVisible()
      await expect.poll(() => page.locator('.post-image').first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    }
    if (title==='post') await expect(page.getByText('الصورة دي من فين؟')).toBeVisible()
    if (title==='profile') {
      await expect(page.locator('.profile-grid a').first()).toBeVisible()
      await expect.poll(() => page.locator('.profile-grid img').first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    }
    await noOverflow(page); await accessible(page)
    if (lang==='ar' && process.env.SCREENSHOTS) {
      if (title==='post') await page.evaluate(() => window.scrollBy(0, 300))
      await page.screenshot({path:screenshotPath(`${title}-ar-mobile`)})
    }
  }
})

test('language switches persist through route changes and reload; desktop screens',async ({page}) => {
  await fixture(page); await page.setViewportSize({width:1280,height:850}); await page.goto('/#/login')
  await page.getByRole('button',{name:'English'}).click(); await expect(page.locator('html')).toHaveAttribute('dir','ltr')
  if (process.env.SCREENSHOTS) await page.screenshot({path:screenshotPath('login-en-desktop')})
  await page.getByRole('link',{name:'Create your account now'}).click(); await page.reload(); await expect(page.getByRole('heading',{name:'Create account'})).toBeVisible()
  if (process.env.SCREENSHOTS) await page.screenshot({path:screenshotPath('signup-en-desktop')})
  await page.evaluate(()=>sessionStorage.setItem('saha.session','fixture-token'))
  for (const [path,title] of [['/','feed'],['/posts/courtyard','post'],['/profile','profile'],['/settings/password','password']]) {
    await page.goto(`/#${path}`); await page.reload(); await expect(page.locator('h1:visible')).toBeVisible()
    if (title==='feed' || title==='post') {
      await expect(page.locator('.post-image').first()).toBeVisible()
      await expect.poll(() => page.locator('.post-image').first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    }
    if (title==='post') await expect(page.getByText('الصورة دي من فين؟')).toBeVisible()
    if (title==='profile') {
      await expect(page.locator('.profile-grid a').first()).toBeVisible()
      await expect.poll(() => page.locator('.profile-grid img').first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    }
    await noOverflow(page)
    if (process.env.SCREENSHOTS) {
      if (title==='post') await page.evaluate(() => window.scrollBy(0, 265))
      await page.screenshot({path:screenshotPath(`${title}-en-desktop`)})
    }
  }
})


test('saved posts, repost, likes list, replies, people, notices and profile image', async ({page}) => {
  await fixture(page); await english(page); await page.goto('/#/login'); await login(page)
  const post=page.getByRole('article').filter({hasText:'من وسط البلد النهارده.'})
  const save=post.getByRole('button',{name:'Save post'}); await save.click(); await expect(save).toHaveAttribute('aria-pressed','true')
  await page.locator('.feed-filter summary').click(); await page.getByRole('button',{name:'Saved',exact:true}).click(); await expect(post).toBeVisible()
  await post.getByRole('button',{name:'Repost',exact:true}).click(); await post.getByRole('textbox',{name:'Add a note (optional)'}).fill('A short note')
  await post.locator('form').getByRole('button',{name:'Repost'}).click(); await expect(post.getByText('Reposted')).toBeVisible()
  await post.getByRole('button',{name:/^Like /}).click(); await expect(post.getByRole('button',{name:'See likes'})).toHaveCount(0)
  await post.getByRole('link',{name:/Comments/}).click(); const comment=page.getByRole('listitem').filter({hasText:'الصورة دي من فين؟'})
  await comment.getByRole('button',{name:'Replies'}).click(); await comment.getByRole('textbox',{name:'Reply'}).fill('A reply from the test')
  await comment.getByRole('button',{name:'Reply',exact:true}).click(); await expect(page.getByText('A reply from the test')).toBeVisible()
  await page.getByRole('link',{name:'People you may know',exact:true}).click(); await page.getByRole('link',{name:'نورا حسن'}).click()
  await page.getByRole('button',{name:'Follow',exact:true}).click(); await expect(page.getByRole('button',{name:'Unfollow'})).toBeVisible()
  await page.getByRole('navigation').getByRole('link',{name:'Notifications'}).click(); await expect(page.getByRole('heading',{name:'Notifications (1)'})).toBeVisible()
  await page.getByRole('button',{name:'Mark all as read'}).click(); await expect(page.getByRole('heading',{name:'Notifications',exact:true})).toBeVisible()
  await page.getByRole('navigation').getByRole('link',{name:'Your profile'}).click(); await page.getByLabel('Change profile photo').setInputFiles(resolve('tests/courtyard.jpg'))
  await page.getByRole('button',{name:'Save changes'}).click(); await expect(page.getByText('Profile photo updated.')).toBeVisible()
})


test('feed return keeps position; menu, pull refresh and theme work at 360px',async ({page})=>{
  await fixture(page); await english(page);await page.emulateMedia({colorScheme:'dark'});await page.setViewportSize({width:360,height:820});await page.goto('/#/login')
  await expect(page.locator('html')).toHaveAttribute('data-theme','auto');expect(await page.locator('html').evaluate(e=>getComputedStyle(e).colorScheme)).toBe('dark')
  await page.getByLabel('Theme',{exact:true}).click();await page.getByRole('button',{name:'Light',exact:true}).click();await page.reload();await expect(page.locator('html')).toHaveAttribute('data-theme','light')
  await login(page);const post=page.getByRole('article').filter({hasText:'من وسط البلد النهارده.'});await expect(post).toBeVisible()
  await expect(page.getByRole('button',{name:'Saved',exact:true})).not.toBeVisible()
  const rows=await post.locator('.post-reactions').evaluate(row=>Array.from(row.children).map(e=>e.getBoundingClientRect().y));expect(new Set(rows).size).toBe(1)
  const comments=post.getByRole('link',{name:/^Comments/});await comments.scrollIntoViewIfNeeded();const before=await page.evaluate(()=>scrollY)
  let firstPageReads=0;page.on('request',r=>{if(r.url().startsWith(`${API}/posts?page=1&`))firstPageReads++})
  await comments.click();await expect(page.getByRole('heading',{name:'Post',exact:true})).toBeVisible();await page.getByRole('link',{name:'Back to posts'}).click()
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(before);expect(firstPageReads).toBe(0)
  await page.evaluate(()=>{window.scrollTo(0,0);const feed=document.querySelector('.feed')!;for(const [type,y] of [['touchstart',10],['touchmove',110],['touchend',120]] as const){const t=new Touch({identifier:1,target:feed,clientX:10,clientY:y});feed.dispatchEvent(new TouchEvent(type,{bubbles:true,touches:type==='touchend'?[]:[t],changedTouches:[t]}))}})
  await expect.poll(()=>firstPageReads).toBe(1)
  await post.getByLabel('Post options').click();await post.getByRole('button',{name:'Hide post'}).click();await expect(post).toHaveCount(0)
  await page.getByLabel('Theme',{exact:true}).click();await page.getByRole('button',{name:'Dark',exact:true}).click();await accessible(page)
})


test('Arabic login uses تسجيل while the request is pending', async ({page}) => {
  let unblock = () => {}
  const pending = new Promise<void>(resolve => { unblock = resolve })
  await page.route(`${API}/users/signin`, async route => {
    await pending
    await route.fulfill({status:401, json:{success:false, message:'invalid test login'}})
  })
  try {
    await page.goto('/#/login')
    await page.getByLabel('البريد الإلكتروني أو رقم الهاتف').fill('ahmed@example.com')
    await page.getByLabel('كلمة السر', {exact:true}).fill(testPassword)
    await page.getByRole('button',{name:'تسجيل الدخول',exact:true}).click()
    await expect(page.getByRole('button',{name:'تسجيل',exact:true})).toBeDisabled()
  } finally { unblock() }
  await expect(page.getByRole('button',{name:'تسجيل الدخول',exact:true})).toBeEnabled()
})
