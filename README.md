# Nexora

A small React front end for the Route Posts course assignment. Sign up, log in, scroll through posts, then open one to read or add a comment. Your profile shows your own posts in a three-column grid. Use a test account: the feed is shared with other Route students and any public post can show in their projects, too.

## Run it

Use Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Vite prints the local address. `npm run build` type-checks and builds `dist/`. If deploying to GitHub Pages, set **Settings → Pages → Source** to **GitHub Actions**. The included workflow runs the tests and deploys the build from `main`. No `.env` file or API key is needed.

## What works

- Sign-up, login, logout, your profile, and changing your password.
- Posts with text or an image. Open a post to see its comments. **Load more** works on both the feed and comments.
- Edit or delete your posts and comments. Route also allows the post owner to delete comments on that post.
- The language switch remembers Arabic or English. On a phone, navigation moves to the bottom.

The app calls the real [Route Posts API](https://route-posts.routemisr.com/). The feed loads the next page as you scroll, with a button as a fallback. Extra features include post and comment likes, saved posts, reposts, threaded replies, following, people suggestions, notifications, and profile photo uploads. Direct messages are not included. The account session lasts for the current tab; this is a course project, not a production service.

## Where to change things

`src/brand.ts` sets the name. `src/styles.css` starts with the colors. `--accent` and `--accent-dark` control the green. I kept the lines between posts instead of putting a heavy card around each one. The profile grid shows a short text preview when a post doesn't have a photo. `src/words.ts` holds Arabic and English labels. `src/api.ts` is the one place that talks to the backend. See the [endpoint notes](docs/api.md) for the paths and shapes.

Two things to look at in the code: the feed response includes a comment preview, so the post page asks for the full comments separately. Also, when changing a password, Route gives you a new token and the next request needs to use it.

## Screens

These screenshots use sample posts from the browser tests, not real student accounts or messages. The production build doesn't include the sample data.

| Screen | Arabic at 360px | English at 1280px |
| --- | --- | --- |
| Login | [Open](docs/screenshots/login-ar-mobile.png) | [Open](docs/screenshots/login-en-desktop.png) |
| Sign-up | [Open](docs/screenshots/signup-ar-mobile.png) | [Open](docs/screenshots/signup-en-desktop.png) |
| Feed | [Open](docs/screenshots/feed-ar-mobile.png) | [Open](docs/screenshots/feed-en-desktop.png) |
| Post and comments | [Open](docs/screenshots/post-ar-mobile.png) | [Open](docs/screenshots/post-en-desktop.png) |
| Profile | [Open](docs/screenshots/profile-ar-mobile.png) | [Open](docs/screenshots/profile-en-desktop.png) |
| Change password | [Open](docs/screenshots/password-ar-mobile.png) | [Open](docs/screenshots/password-en-desktop.png) |

Photo in the test screens: [Omar Elsharawy, Unsplash](https://images.unsplash.com/photo-1572252009286-268acec5ca0a) ([license](https://unsplash.com/license)).

## Run the browser checks

```sh
npx playwright install chromium
npm test
```

The app uses the live API when you run it normally. The tests intercept API calls with sample data so they can cover CRUD and password rotation without touching the shared feed. The API notes distinguish checks run against Route from behavior covered by the tests.
