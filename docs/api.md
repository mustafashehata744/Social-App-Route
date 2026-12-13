# Route Posts API notes

Sources: [Route Posts](https://route-posts.routemisr.com/route-posts), [official Postman collection](https://documenter.getpostman.com/view/5709532/2sBXcBnNAq), [collection JSON](https://documenter.gw.postman.com/api/collections/5709532/2sBXcBnNAq), and [Route's live demo](https://route-posts.routemisr.com/demo/). Use the **route-posts** host, not the older **linked-posts** host. The endpoint base is `https://route-posts.routemisr.com`, without `/api`. On Dec 13, 2026, `GET /api/health` returned 200, `GET /posts` without credentials returned 401, and `GET /api/posts` returned 404.

| Flow | Method and path | Request / response fields used |
|---|---|---|
| Sign up | `POST /users/signup` | JSON: `name`, optional `username` (required in Nexora’s form), `email`, `dateOfBirth` (`YYYY-MM-DD`), `gender` (`male` or `female`), `password`, `rePassword`. Returns `data.token`, `data.user`. |
| Sign in | `POST /users/signin` | JSON: `email`, `password`. Returns `data.token`, `data.user`. |
| Profile | `GET /users/profile-data` | `data.user`. |
| My posts | `GET /posts/feed?only=me&page=1&limit=12` | `data.posts`, `meta.pagination`. |
| Home | `GET /posts?page=1&limit=12` | Visible public posts, newest first, `data.posts`, `meta.pagination`. |
| Post detail | `GET /posts/:postId` | `data.post`. |
| Write and edit post | `POST /posts`, `PUT /posts/:postId` | Multipart `body` and optional `image`. Browser sets the multipart boundary. |
| Delete post | `DELETE /posts/:postId` | No request body. Own post only. |
| Read comments | `GET /posts/:postId/comments?page=1&limit=10` | `data.comments`, `meta.pagination`. Use this instead of embedded comment previews. |
| Write and edit comment | `POST /posts/:postId/comments`, `PUT /posts/:postId/comments/:commentId` | Multipart `content`. Edit own comments only. |
| Delete comment | `DELETE /posts/:postId/comments/:commentId` | Comment owner or post owner. No request body. |
| Change password | `PATCH /users/change-password` | JSON: `password` (current), `newPassword`. Save rotated `data.token` before the next protected call. |

## Contracts and decisions

- Send `Authorization: Bearer <token>` only for requests to the API that require it. Nexora stores the token for the current tab session, never stores passwords, and clears the token on an authenticated request's 401. Session storage is accessible to scripts on the same origin, so don't reuse this as production authentication architecture.
- Success wraps payloads in `{ success, message, data, meta? }`. Official docs show error lists, but the real missing-token 401 returned `{ success: false, message: "token not provided", errors: "token not provided" }`. Treat non-2xx, explicit failures, and network errors separately. Server validation text is shown next to a localized explanation.
- Route's demo follows `meta.pagination.nextPage` for numbered pages. Nexora appends explicit “Load more” pages and deduplicates by `_id`. IDs are opaque strings and URL-encoded.
- React renders posts as plain text. Images must use HTTPS. Image posting is optional; threaded replies, likes, following, and notifications are listed in the additional feature table below.

## What was verified

- Live: `/api/health`, missing-token handling on `/posts` and `/users/profile-data`, signup/signin validation, and CORS preflight from the proposed Pages origin. No third-party account or shared post was created for these checks.
- Local browser contract tests: sign-up and sign-in, feed and comment pagination, post and comment CRUD, own profile, updated token after password change, reload, failed requests, and expired sessions. These verify frontend behavior against the documented contract, not actual authenticated writes or hosting.

## Additional Route features

| Feature | Routes used |
|---|---|
| Following feed | `GET /posts/feed?only=following&page=&limit=` |
| Post and comment likes | `PUT /posts/:id/like`, `GET /posts/:id/likes`, `PUT /posts/:id/comments/:commentId/like` |
| Saved posts | `PUT /posts/:id/bookmark`, `GET /users/bookmarks` |
| Repost | `POST /posts/:id/share`, JSON `body` note |
| Replies | `GET` and `POST /posts/:id/comments/:commentId/replies`, multipart `content` for writes |
| People | `GET /users/suggestions`, `GET /users/:id/profile`, `GET /users/:id/posts`, `PUT /users/:id/follow` |
| Profile photo | `PUT /users/upload-photo`, multipart `photo` |
| Notifications | `GET /notifications?unread=`, `GET /notifications/unread-count`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all` |

The documented collection and the site's demo are not identical. The table covers the additional feature routes published in the official Postman collection, not every internal call the demo makes. The feed observes a marker near the bottom to request the next numbered page; comments and other pages still have explicit paging. The extended flows are covered by browser contract tests with controlled data.
