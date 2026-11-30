Cohort 10 — MERN (NodeJS+ReactJS) assignment for Abubakar Bin Hassan
# Notes App

A dark-themed notes dashboard with create, edit, delete, pin, tag, and search. React frontend (`frontend/`) and Express/MongoDB API (`backend/`).

> Local use only. Authentication is not implemented yet, so don't expose this API to the internet or store private notes.

## Requirements

- Node.js 20.19+ or 22.12+
- MongoDB (local or Atlas)

## Run the backend

```powershell
cd backend
npm install
Copy-Item .env.example .env  
npm run dev
```

API runs at `http://localhost:4000` (health check: `/api/health`).

## Run the frontend

In a second terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Open `http://localhost:5173`.