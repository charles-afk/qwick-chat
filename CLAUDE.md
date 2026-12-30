# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

`client/` and `server/` are separate npm packages with their own lockfiles. There is no root `package.json`.

```sh
# client/
npm run dev       # Vite dev server on :5173
npm run build     # tsc -b && vite build
npm run lint      # ESLint (TS/TSX only)
npx tsc -b        # type-check only

# server/
npm run dev       # nodemon, :5001
npm start
```

There is no test framework in either package (`server`'s `npm test` is a stub that exits 1), and the server has no lint or build step.

## Running locally

Local code is wired to production in several places:

- The server fetches all config at startup from AWS Secrets Manager (`QWICK-CHAT-SECRETS`, `us-east-1`) in `server/src/lib/secrets.js`, so it needs AWS credentials. It does not read a `.env` file. Keys used: `DB_HOST`, `DB_USER`, `DB_PASS`, `DB_NAME`, `REDIS_HOST`, `SESSION_SECRET`, `SESSION_EXPIRE`, `JWT_{ACCESS,REFRESH}_TOKEN_{SECRET,EXPIRE}`, `GOOGLE_SECRET`.
- CORS allows only `https://qwick-chat.com`, and the session cookie is `secure`.
- The client's REST calls use `VITE_SERVER_ENDPOINT`, but the Socket.IO URL is hardcoded to `https://api.qwick-chat.com` in `client/src/hooks/useInit.ts`.
- The Google OAuth client ID and redirect URLs are hardcoded in `server/src/controllers/auth.controller.js`.

Other client env vars: `VITE_S3_BUCKET_NAME`, `VITE_FACEBOOK_ID`. The upload bucket name is also hardcoded in `imageUpload`.

The database schema is `server/src/db/index.sql`, applied by hand (no migrations).

The Docker setup (`docker-compose.yaml`, both Dockerfiles) uses Node 17, which is too old for Vite 8, and the compose file has an invalid `container` key and volume entries. Do not assume it works.

## Architecture

Production (per `README.md`): the client is static files on S3 behind CloudFront; the server runs on EC2 behind an ALB, with RDS MySQL and ElastiCache Redis.

### Server (ESM, Express 5)

- `index.js` is the bootstrap: Express app, global middleware, HTTP server, Socket.IO setup (`initSocket`), Redis session store, routes, listen.
- `lib/secrets.js` loads config with a top-level `await` and exports `secrets`. Import it wherever config is needed; ES module ordering guarantees it is loaded first. Don't import `index.js` from other modules.
- `lib/socket.js` owns the Socket.IO connection handling and exports `initSocket`, `io` (assigned by `initSocket`, so use it only at request time) and `getReceiverSocketId`.
- `lib/db.js` exports a promisified `query(sql, params)` over a `mysql2` pool. There is no ORM. Bulk `VALUES ?` inserts need params nested as `[[[...]]]`.
- Auth is two layers. The Redis session holds identity (`req.session.userID`, `email`, `provider`, ...) and the refresh token. The client also sends a JWT access token as `Authorization: Bearer`, which `protectRoute` uses to re-issue expired tokens. Controllers identify the user from the session, not the JWT.
- Users are unique by `(email, provider)`, where provider is `native` or `google`.
- Real-time: `userSocketMap` (userId to socket ID) is in process memory, one socket per user. `sendMessage` saves to MySQL and then emits `newMessage` to the receiver. Presence is broadcast as `getOnlineUsers`. This only works with a single server instance.

### Client (React 19, Redux Toolkit, React Router 7)

- State lives in two slices, `store/user` (auth, theme, online users) and `store/chat` (contacts, selected user, messages). API calls are thunks that go through `FetchManager` in `lib/utils.ts` (sends cookies, throws on non-2xx with the server's `message`). Thunks attach the Bearer header themselves.
- `hooks/useInit.ts` runs the session check, creates the socket and returns `socketRef`, which `App` passes down as a prop. `ChatContainer` subscribes to `newMessage` for the selected user.
- Image upload goes browser to S3: get a presigned URL from `/auth/image-upload`, `PUT` the file, then save the S3 URL (with the message, or through `/auth/store-profile` for avatars).
- Shared types are in `src/index.d.ts`, imported as `from '../..'`.
- Styling is plain CSS in `src/index.css` (no Tailwind, despite the variable names). Themes are `[data-theme="..."]` blocks; the theme list is also in `pages/SettingsPage`.

## Known defects

Check these before building on the affected code:

- `protectRoute` never verifies the access token (`jwt.decode` only), and `req.session` always exists, so any bearer string gets through. `/auth/image-upload` therefore hands out S3 upload URLs to anonymous callers.
- Socket.IO trusts `userId` from the handshake query, so a client can receive another user's messages.
- `storeProfilePic` filters by `req.session.id` (the session ID) instead of `req.session.userID`.
- First-time Google login fails: it reads `newUser.id` (should be `insertId`), calls a nonexistent `newUser.save()`, and omits the `NOT NULL` `password` column.

## Style

2-space indentation, LF line endings, final newline (`.editorconfig`). Much of the existing code uses tabs; match the file you are editing.
