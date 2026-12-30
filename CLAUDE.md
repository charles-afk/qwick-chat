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

## Environments

`APP_ENV` selects the server settings in `server/src/lib/config.js`: `development` or `production` (the default when unset, so deployments need no change). Staging is planned but not added. Put new per-environment values in `config.js` and secrets in `lib/secrets.js`, which reads Secrets Manager (`QWICK-CHAT-SECRETS`, `us-east-1`) in production and environment variables in development. The client uses Vite mode files (`.env.development`, `.env.production`).

## Running locally

Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env.development`. Then either run everything with `docker compose up --build`, or run `docker compose up -d mysql redis` and `npm run dev` in `server/` and `client/`.

The schema in `server/src/db/index.sql` is loaded only when the MySQL volume is first created (no migrations). Image uploads are disabled in development (no local S3 yet). Google login needs `GOOGLE_CLIENT_ID` and `GOOGLE_SECRET`.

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
