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

Run `npm test` from `backend/` for the API authentication, ownership, and rich-content sanitization tests, and from `frontend/` for form validation and note-content tests. Run `npm run check` from `backend/` to validate backend JavaScript.