# SpeechScribe — Complete Step-by-Step Guide
### Procucev AI Tech Hiring Assignment — Real-time Speech to Text

---

## Table of Contents
1. [Project Overview](#1-project-overview)
2. [Tech Stack](#2-tech-stack)
3. [Project Structure](#3-project-structure)
4. [Prerequisites](#4-prerequisites)
5. [PostgreSQL Setup](#5-postgresql-setup)
6. [Database Schema](#6-database-schema)
7. [Backend Setup](#7-backend-setup)
8. [Environment Variables](#8-environment-variables)
9. [Running the Application](#9-running-the-application)
10. [API Reference](#10-api-reference)
11. [Frontend Features](#11-frontend-features)
12. [Gemini AI Integration](#12-gemini-ai-integration)
13. [All SQL Queries Used](#13-all-sql-queries-used)
14. [Deployment Guide](#14-deployment-guide)
15. [Troubleshooting](#15-troubleshooting)

---

## 1. Project Overview

SpeechScribe is a web application that:
- Records your voice in **real-time** via the browser microphone
- Transcribes speech instantly, supporting **multilingual input** (Hindi + English / Hinglish)
- Stores every transcription in a **PostgreSQL database**
- Displays a **History dashboard** with full **CRUD** (Create, Read, Update, Delete) operations
- Optionally uses **Gemini 1.5 Flash API** for AI-powered transcription accuracy

---

## 2. Tech Stack

| Layer       | Technology                          |
|-------------|-------------------------------------|
| Backend     | Node.js + Express.js                |
| Database    | PostgreSQL                          |
| DB Driver   | node-postgres (`pg`)                |
| Frontend    | Vanilla HTML + CSS + JavaScript     |
| Speech API  | Web Speech API (browser-native)     |
| AI Option   | Google Gemini 1.5 Flash (free tier) |
| Dev tools   | nodemon, dotenv                     |

---

## 3. Project Structure

```
speech-to-text/
├── server.js                  ← Express app entry point
├── package.json               ← Dependencies
├── .env                       ← Your secrets (do not commit)
├── .env.example               ← Template for .env
├── .gitignore
├── GUIDE.md                   ← This file
│
├── config/
│   └── db.js                  ← PostgreSQL connection pool
│
├── routes/
│   └── transcriptions.js      ← All CRUD API endpoints
│
├── database/
│   └── schema.sql             ← Run once to set up DB tables
│
└── public/
    ├── index.html             ← Single-page app HTML
    ├── style.css              ← Dark-theme stylesheet
    └── app.js                 ← Frontend logic (speech + API calls)
```

---

## 4. Prerequisites

You need these installed on your computer before starting:

### A. Node.js
Download from https://nodejs.org (LTS version recommended — 18.x or 20.x)

Verify installation:
```bash
node -v
npm -v
```

### B. PostgreSQL
Download from https://www.postgresql.org/download/

During installation:
- Remember the **password** you set for the `postgres` user
- Default port is `5432` (keep it as-is)

Verify installation:
```bash
psql --version
```

### C. Git (for GitHub submission)
Download from https://git-scm.com

---

## 5. PostgreSQL Setup

### Step 1 — Open PostgreSQL terminal
Open **pgAdmin** (GUI) or **psql** (command line).

Using psql:
```bash
psql -U postgres
```
Enter your password when prompted.

### Step 2 — Create the database
```sql
CREATE DATABASE speechtodb;
```

### Step 3 — Connect to it
```sql
\c speechtodb
```

### Step 4 — Run the schema file
You can either:

**Option A** — Copy-paste contents of `database/schema.sql` into psql

**Option B** — Run from terminal:
```bash
psql -U postgres -d speechtodb -f database/schema.sql
```

This creates the `transcriptions` table, indexes, and trigger automatically.

---

## 6. Database Schema

### Table: `transcriptions`

```sql
CREATE TABLE IF NOT EXISTS transcriptions (
    id          SERIAL PRIMARY KEY,
    title       VARCHAR(255) NOT NULL DEFAULT 'Untitled',
    content     TEXT NOT NULL,
    language    VARCHAR(50)  NOT NULL DEFAULT 'en-IN',
    duration_ms INTEGER,
    word_count  INTEGER GENERATED ALWAYS AS (
                    array_length(string_to_array(trim(content), ' '), 1)
                ) STORED,
    created_at  TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at  TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

**Column descriptions:**

| Column       | Type        | Description                                      |
|--------------|-------------|--------------------------------------------------|
| `id`         | SERIAL      | Auto-incrementing primary key                    |
| `title`      | VARCHAR(255)| Session title given by user                      |
| `content`    | TEXT        | The full transcribed text                        |
| `language`   | VARCHAR(50) | BCP-47 language tag e.g. `hi-IN`, `en-US`        |
| `duration_ms`| INTEGER     | Recording length in milliseconds                 |
| `word_count` | INTEGER     | Auto-computed from content (generated column)    |
| `created_at` | TIMESTAMPTZ | Row creation time (auto)                         |
| `updated_at` | TIMESTAMPTZ | Last update time (auto-updated via trigger)      |

### Indexes

```sql
-- Speed up ORDER BY created_at DESC on the history page
CREATE INDEX idx_transcriptions_created_at ON transcriptions (created_at DESC);

-- Enable full-text search on content
CREATE INDEX idx_transcriptions_content_fts
    ON transcriptions USING gin(to_tsvector('english', content));
```

### Auto-update trigger

```sql
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_updated_at
    BEFORE UPDATE ON transcriptions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
```

---

## 7. Backend Setup

### Step 1 — Go into the project folder
```bash
cd speech-to-text
```

### Step 2 — Install Node.js dependencies
```bash
npm install
```

This installs:
- `express` — web server framework
- `pg` — PostgreSQL driver
- `cors` — cross-origin headers
- `dotenv` — load `.env` file
- `uuid` — unique IDs (available, used if needed)
- `nodemon` — auto-restart on file changes (dev only)

---

## 8. Environment Variables

### Step 1 — Copy the example file
```bash
# Windows PowerShell
Copy-Item .env.example .env

# Mac/Linux
cp .env.example .env
```

### Step 2 — Edit `.env` with your values
```env
PORT=3000
NODE_ENV=development

DB_HOST=localhost
DB_PORT=5432
DB_NAME=speechtodb
DB_USER=postgres
DB_PASSWORD=your_actual_postgres_password

# Optional — get free key at https://aistudio.google.com/app/apikey
GEMINI_API_KEY=your_gemini_api_key_here
```

> **Important:** Never commit `.env` to GitHub. It is already in `.gitignore`.

---

## 9. Running the Application

### Development mode (auto-restart on changes)
```bash
npm run dev
```

### Production mode
```bash
npm start
```

You should see:
```
✅ Connected to PostgreSQL database

🎙️  Speech-to-Text App running at http://localhost:3000
📋  API base: http://localhost:3000/api/transcriptions
```

Open your browser and go to: **http://localhost:3000**

> **Use Google Chrome or Microsoft Edge** — the Web Speech API is not supported in Firefox.

---

## 10. API Reference

Base URL: `http://localhost:3000/api`

### GET `/transcriptions`
Fetch all transcriptions, newest first.

**Optional query:** `?search=keyword` — filters by title or content.

**Response:**
```json
{
  "success": true,
  "count": 3,
  "data": [
    {
      "id": 1,
      "title": "Meeting Notes",
      "content": "Aaj humne project ke baare mein discuss kiya...",
      "language": "hi-IN",
      "duration_ms": 12000,
      "word_count": 9,
      "created_at": "2024-01-15T10:30:00.000Z",
      "updated_at": "2024-01-15T10:30:00.000Z"
    }
  ]
}
```

---

### GET `/transcriptions/:id`
Fetch one transcription by ID.

```
GET /api/transcriptions/1
```

---

### POST `/transcriptions`
Save a new transcription.

**Request body:**
```json
{
  "title": "My Recording",
  "content": "Hello, this is a test",
  "language": "en-IN",
  "duration_ms": 5000
}
```

**Response:** `201 Created` with the saved row.

---

### PUT `/transcriptions/:id`
Update title or content.

**Request body** (all fields optional):
```json
{
  "title": "Updated Title",
  "content": "Updated content text"
}
```

---

### DELETE `/transcriptions/:id`
Delete a transcription.

```
DELETE /api/transcriptions/1
```

**Response:**
```json
{ "success": true, "message": "Transcription 1 deleted" }
```

---

### GET `/transcriptions/stats/summary`
Dashboard statistics.

**Response:**
```json
{
  "success": true,
  "data": {
    "total": 10,
    "today": 3,
    "total_words": 420,
    "by_language": [
      { "language": "hi-IN", "count": "7" },
      { "language": "en-US", "count": "3" }
    ]
  }
}
```

---

### POST `/gemini/transcribe`
Server-side proxy to Gemini API (keeps API key safe).

**Request body:**
```json
{
  "audioBase64": "<base64 encoded audio>",
  "mimeType": "audio/webm",
  "language": "hi-IN"
}
```

---

## 11. Frontend Features

### Live Transcribe Tab
| Feature | Description |
|---------|-------------|
| Language selector | Choose from 8 Indian + international languages |
| Session title | Label your recording before saving |
| Start / Stop | Controls the microphone recording |
| Real-time display | Words appear on screen as you speak |
| Interim text | Shows the "in-progress" partial word in grey |
| Save button | Saves the transcription to PostgreSQL |
| Clear button | Resets the transcript area |
| Timer | Shows recording duration (MM:SS) |
| Gemini mode toggle | Switch to Gemini AI transcription |

### History Tab
| Feature | Description |
|---------|-------------|
| List view | Shows all saved transcriptions, newest first |
| Search | Filter by title or content text |
| Edit | Opens a modal to update title/content |
| Delete | Removes with confirmation prompt |
| Metadata | Shows language, word count, date, duration |

### Dashboard Tab
| Feature | Description |
|---------|-------------|
| Total count | All-time transcription count |
| Today's count | Transcriptions made today |
| Total words | Sum of all word counts |
| Language bar chart | Visual breakdown by language |

---

## 12. Gemini AI Integration

The app supports **Google Gemini 1.5 Flash** as an optional transcription engine, which is especially good for Hinglish (Hindi+English mixed speech).

### How to get a free Gemini API key
1. Go to https://aistudio.google.com/app/apikey
2. Sign in with your Google account
3. Click **"Create API key"**
4. Copy the key and paste it into your `.env` file as `GEMINI_API_KEY`

### How it works
1. User enables the **"Use Gemini AI"** toggle
2. Browser records audio using `MediaRecorder` API
3. When stopped, the audio blob is converted to Base64
4. Sent to your Node.js server at `/api/gemini/transcribe`
5. Server forwards to Gemini API (key stays on server)
6. Transcribed text is returned and shown in the box

### Prompt used
```
Transcribe this audio accurately. The audio may contain Hindi, English,
or a mix of both (Hinglish). Return only the transcribed text, nothing else.
```

---

## 13. All SQL Queries Used

Here are every SQL query used in the application:

### INSERT — Save new transcription
```sql
INSERT INTO transcriptions (title, content, language, duration_ms)
VALUES ($1, $2, $3, $4)
RETURNING *;
```

### SELECT ALL — History page
```sql
SELECT id, title, content, language, duration_ms, word_count, created_at, updated_at
FROM transcriptions
ORDER BY created_at DESC;
```

### SELECT with SEARCH — History search
```sql
SELECT id, title, content, language, duration_ms, word_count, created_at, updated_at
FROM transcriptions
WHERE content ILIKE $1 OR title ILIKE $1
ORDER BY created_at DESC;
-- $1 = '%keyword%'
```

### SELECT ONE — Get single record
```sql
SELECT * FROM transcriptions WHERE id = $1;
```

### UPDATE — Edit transcription
```sql
UPDATE transcriptions
SET title    = COALESCE($1, title),
    content  = COALESCE($2, content),
    language = COALESCE($3, language)
WHERE id = $4
RETURNING *;
```

### DELETE — Remove transcription
```sql
DELETE FROM transcriptions WHERE id = $1 RETURNING id;
```

### STATS — Dashboard summary
```sql
-- Total and today's count
SELECT
    (SELECT COUNT(*)  FROM transcriptions)                                       AS total,
    (SELECT COUNT(*)  FROM transcriptions WHERE created_at::date = CURRENT_DATE) AS today,
    (SELECT SUM(word_count) FROM transcriptions)                                 AS total_words;

-- Language breakdown
SELECT language, COUNT(*) AS count
FROM transcriptions
GROUP BY language
ORDER BY count DESC;
```

---

## 14. Deployment Guide

### Option A — Deploy on Render (Free)

1. Push your code to GitHub (remove `.env`, it is in `.gitignore`)
2. Go to https://render.com and create an account
3. Click **New → Web Service** → connect your GitHub repo
4. Set:
   - **Build command:** `npm install`
   - **Start command:** `npm start`
5. Click **New → PostgreSQL** to create a free managed database
6. Copy the **Internal Database URL** from Render PostgreSQL dashboard
7. In your Web Service → Environment Variables, add:
   - `DATABASE_URL` = (paste the URL)
   - `PORT` = `3000`
   - `GEMINI_API_KEY` = your key (optional)

> Update `config/db.js` to also accept `DATABASE_URL`:
```js
const pool = process.env.DATABASE_URL
    ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
    : new Pool({ host: ..., port: ..., ... });
```

### Option B — Deploy on Railway (Free tier)

1. Go to https://railway.app
2. New Project → Deploy from GitHub repo
3. Add a **PostgreSQL** plugin
4. Set environment variables in the dashboard
5. Railway auto-detects Node.js and runs `npm start`

### Run Schema on Production
After deploying, run the schema once using the production DB credentials:
```bash
psql -h <host> -U <user> -d <dbname> -f database/schema.sql
```

---

## 15. Troubleshooting

### "Speech recognition not working"
- Use **Google Chrome** or **Microsoft Edge** (Firefox does not support Web Speech API)
- Make sure you are on `http://localhost` or an HTTPS domain (mic access requires secure context)
- Allow microphone permission when the browser asks

### "Database connection failed"
- Make sure PostgreSQL is running: open pgAdmin or run `psql -U postgres`
- Check your `.env` has the correct password
- Make sure the database `speechtodb` exists: `\l` in psql to list databases

### "npm install fails"
- Make sure Node.js is installed: `node -v`
- Try deleting `node_modules` and running `npm install` again

### "Port 3000 already in use"
Change the port in `.env`:
```env
PORT=3001
```

### Hindi speech not recognized well
- Select **"Hindi + English (hi-IN)"** from the language dropdown
- Speak clearly and at moderate pace
- Enable **Gemini AI mode** for better Hinglish accuracy

---

## Quick Start Checklist

```
[ ] 1. Install Node.js
[ ] 2. Install PostgreSQL
[ ] 3. Run: psql -U postgres → CREATE DATABASE speechtodb;
[ ] 4. Run: psql -U postgres -d speechtodb -f database/schema.sql
[ ] 5. cd speech-to-text
[ ] 6. Copy-Item .env.example .env  (then fill in DB password)
[ ] 7. npm install
[ ] 8. npm run dev
[ ] 9. Open http://localhost:3000 in Chrome
[ ] 10. Click "Start Recording", speak, click "Save"
```

---

*Built for Procucev AI Tech Hiring Assignment | Stack: Node.js + Express + PostgreSQL*
