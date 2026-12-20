Cohort 10 — MERN (NodeJS+ReactJS) assignment for Abubakar Bin Hassan
# Notes App

A dark-themed notes dashboard with signup, login, and per-user create, edit, delete, pin, tag, and search. Note content supports rich-text formatting (bold, italic, underline, headings, lists, links, and alignment) and is sanitized by the API before storage. React frontend (`frontend/`) and Express/MongoDB API (`backend/`).

## Requirements

- Node.js 20.19+ or 22.12+
- MongoDB (local or Atlas)

## Run the backend

```powershell
cd backend
npm install
Copy-Item .env.example .env
# Set JWT_SECRET in .env to a random value of at least 32 characters.
# Example: node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
npm run dev
```

The API binds to `127.0.0.1:4000` (health check: `/api/health`). Authentication uses an HttpOnly, SameSite=Lax cookie. Set `CLIENT_URL` to the frontend origin(s) and use HTTPS in production.

Set `LOG_LEVEL` to `fatal`, `error`, `warn`, `info`, `debug`, `trace`, or `silent` to configure JSON logging (default: `info`). The Pino logger writes structured logs to stdout; in production, collect and rotate them with the process manager or hosting platform rather than writing unrotated log files in the repository. Request logs include a generated request ID, method, path, status, and duration. Cookies, credentials, note content, and request bodies are not logged.

API errors use a consistent response envelope: `{ "error": { "code": "...", "message": "...", "requestId": "..." } }`. The backend normalizes request parsing, validation, authentication, missing resources, MongoDB conflicts/cast/connection errors, and unexpected failures. Internal error details are never returned to the client; use the request ID when correlating a failure with server logs.

## Run the frontend

In a second terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev -- --host 127.0.0.1
```

Open `http://127.0.0.1:5173` so the frontend and API use the same site for the authentication cookie.

Sign up from the landing page to create an account. Notes are private to the account that created them. Authentication endpoints are `/api/auth/signup`, `/api/auth/login`, `/api/auth/logout`, and `/api/auth/me`.

Notes created before authentication was added have no owner and are intentionally excluded from account queries.

## User profile

The authenticated **Profile** section shows the account name, email, and creation date. `GET /api/profile` retrieves the current user's profile; `PATCH /api/profile` accepts only `{ "name": "..." }`. Email and account identifiers are not editable. Password changes use `PATCH /api/profile/password` with `currentPassword` and `newPassword`; the current password must be verified, and the new password must be at least 8 characters and no more than 72 UTF-8 bytes. Profile responses never include password hashes.

## Activity history

The **Activity** section in the dashboard shows persistent sign-up, sign-in, sign-out, and note create/update/delete/pin/tag events. The authenticated endpoint is `GET /api/activity?page=1&limit=20&category=all`; `category` accepts `all`, `auth`, or `notes`, `limit` is capped at 50, and responses include pagination metadata. Activity queries always use the authenticated account ID; clients cannot choose another user. Each entry contains only a fixed action description, event type, timestamp, and optional resource ID—not note titles, tags, contents, passwords, or tokens.

Run `npm test` from `backend/` for authentication, profile and password management, note ownership and sanitization, activity authorization/pagination, error responses, event recording, and logging/redaction tests. Run `npm run check` from `backend/` to validate backend JavaScript. Run `npm test` and `npm run build` from `frontend/` to test API error handling, profile/password validation, recovery UI, and build the client.
