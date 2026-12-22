# 💾 NOTES.EXE

<p align="center">
  <img src="https://i.pinimg.com/originals/3f/87/fb/3f87fbdd44be02953a4fda9ec5c13db1.gif" width="420">
</p>

<p align="center">
  <b>🖥️ Windows 95 × 💿 Y2K × 💗 Gen Z</b>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/STATUS-ONLINE-ff69b4?style=for-the-badge">
  <img src="https://img.shields.io/badge/Y2K-CORE-00d9ff?style=for-the-badge">
  <img src="https://img.shields.io/badge/VANILLA-JS-ffd43b?style=for-the-badge&logo=javascript&logoColor=111">
  <img src="https://img.shields.io/badge/SUPABASE-BACKEND-3ecf8e?style=for-the-badge&logo=supabase&logoColor=111">
  <img src="https://img.shields.io/badge/MIT-LICENSE-8a5cff?style=for-the-badge">
</p>

> **“A computer from 1998 that somehow became a student productivity app in 2026.”** 💾

**NOTES.EXE** is a nostalgic student notes platform styled like a chaotic mix of **Windows 95, Y2K internet culture, and modern Gen Z aesthetics.**

No frontend framework. No build step. Just ✨retro web chaos✨ — now with a real cloud backend: anyone can upload, browse, preview and download notes, **no account needed**.

---

## 🪩 FEATURES

```text
🖥️  Retro Windows Desktop
📁  Semester & Subject Explorer
🔍  Live Note Search
📚  Filters & Sorting
💾  Save / Unsave Notes (bookmarks, per device)
📤  Upload Notes — PDF, DOC(X), PPT(X), images — no login
📥  In-browser PDF / image preview + real downloads
🛡️  Rate limiting, honeypot, optional captcha, file-signature checks
👤  Student Profiles
🔔  Retro Notifications
🕒  Live System Clock
📱  Responsive Mobile UI
```

### 💿 Note Types

`NOTES` · `CHEAT SHEETS` · `IMPORTANT QUESTIONS` · `PYQs` · `FORMULAS` · `SUMMARIES`

---

## 🖥️ THE EXPERIENCE

<p align="center">
 <img width="959" height="475" alt="Screenshot 2026-09-25 180032" src="https://github.com/user-attachments/assets/7906ce89-6182-4916-8c7b-67b23adfb794" />

</p>

```text
╔════════════════════════════════════════════╗
║  💾 NOTES.EXE                              ║
║────────────────────────────────────────────║
║  📁 Semester 01                            ║
║  📁 Semester 02                            ║
║  📁 Semester 03                            ║
║  📁 Semester 04                            ║
║  📁 Semester 05                            ║
║  📁 Semester 06                            ║
║                                             ║
║  [ 🔍 SEARCH NOTES... ]                    ║
╚════════════════════════════════════════════╝
```

### ✦ Retro UI

Windows-style **title bars, bevels, buttons, desktop icons, taskbar, Start Menu, pixel cursor, boot screen** and more.

---

## ☁️ HOW IT WORKS

```text
browser ──► /api/*  (Vercel functions) ──► Supabase Postgres  (notes, RLS)
   │                                   └─► Supabase Storage   (private bucket)
   └── file bytes go straight to Storage via a one-shot signed URL
```

- **Notes + files live in Supabase**, so they persist across devices and sessions.
- **localStorage keeps only per-device extras:** bookmarks ("Saved"), profile, boot flag.
- The browser never sees a Supabase key. Reads use the anon key *server-side* (RLS only exposes approved + public notes); writes use the service-role key *server-side*.

### 🔒 Security model

| Concern | How it's handled |
|---|---|
| Public DB writes | None. No insert/update/delete RLS policies exist; write privileges revoked from `anon`/`authenticated`. |
| Public reads | RLS policy: `moderation_status = 'approved' and visibility = 'public'` only. |
| Anonymous deletes | Impossible — there is no delete endpoint and no policy. |
| File types | Extension allow-list + declared-MIME check + **magic-byte check on the real bytes** (re-read from storage before publishing). DOCX/PPTX must contain `word/` / `ppt/`. SVG/HTML are not allowed. |
| File size | `MAX_FILE_MB` checked on declared size and again on actual size; bucket has a hard 20 MB backstop. |
| Storage names | Random UUID paths (`YYYY/MM/<uuid>.<ext>`); the user's filename is metadata only. Bucket is private; files are only reachable via 60 s / 5 min signed URLs. |
| Duplicates | SHA-256 of every file; a unique index rejects a second copy. |
| Spam / abuse | Per-IP rate limit (`UPLOADS_PER_HOUR`, IP stored only as a salted hash), hidden honeypot field, optional Cloudflare Turnstile. |
| Failed / invalid uploads | Row and file are deleted; invisible `pending` rows are never readable by the public. |
| Download counts | Incremented atomically in Postgres (`bump_download`) once per download request; previews don't count. |

### 🛠️ Moderation (no admin UI yet)

Every note has `moderation_status` (`pending` / `approved` / `rejected`) and `visibility` (`public` / `private`). Until an admin screen exists, use **Supabase → SQL Editor**:

```sql
-- hide a note instantly
update notes set moderation_status = 'rejected' where id = '<uuid>';
-- approve (when AUTO_APPROVE=false)
update notes set moderation_status = 'approved' where id = '<uuid>' and moderation_status = 'pending';
-- review the queue
select id, title, uploader_alias, file_name, upload_date from notes where moderation_status = 'pending' order by upload_date;
```

To remove the file too, delete the object in **Supabase → Storage → notes** (path is in `notes.storage_path`), then `delete from notes where id = '<uuid>'`.
Set `AUTO_APPROVE=false` to review every upload before it goes public.

---

## ⚡ TECH STACK

<p align="center">

`HTML5` · `CSS3` · `Vanilla JavaScript` · `Vercel Functions (Node)` · `Supabase Postgres + Storage`

</p>

The only npm dependency is `@supabase/supabase-js` (used by the API functions, not shipped to the browser).

---

## 📂 PROJECT STRUCTURE

```text
NOTES.EXE/
│
├── index.html
├── package.json
├── .env.example
│
├── api/                      # Vercel functions
│   ├── config.js             #   public settings (limits, captcha site key)
│   ├── notes.js              #   list / search / filter / sort / paginate / stats
│   ├── upload-init.js        #   step 1: validate, rate-limit, signed upload URL
│   ├── upload-done.js        #   step 2: verify real bytes, dedupe, publish
│   └── download.js           #   signed download (+count) / preview URL
│
├── lib/
│   ├── server.js             # Supabase clients, error wrapper, captcha
│   └── validate.js           # file + metadata validation
│
├── supabase/migrations/
│   └── 0001_notes.sql        # tables, indexes, RLS, functions, storage bucket
│
├── test/backend.test.mjs     # offline checks (npm test)
├── assets/  css/
└── js/
    ├── api.js                # frontend client for /api
    ├── app.js  boot.js  data.js  filters.js  modal.js
    ├── notes.js  notifications.js  storage.js  ui.js  upload.js
```

---

## 🚀 SETUP

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. **SQL Editor → New query** → paste all of [`supabase/migrations/0001_notes.sql`](supabase/migrations/0001_notes.sql) → **Run**.
   This creates the `notes` table, indexes, RLS policies, helper functions and the private **`notes`** storage bucket (20 MB limit, allowed MIME types). Nothing else to click.
3. **Project Settings → API** — copy the **Project URL**, the **anon / publishable** key and the **service_role / secret** key.
4. *(Optional but recommended)* [Cloudflare Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile) → add a widget for your domain → copy the site key and secret.

Check **Storage → notes**: the bucket should show as **Private**. Do not add public policies to it.

### 2. Run locally

```bash
git clone https://github.com/Marin-Codes/NOTES.EXE.git
cd NOTES.EXE
npm install
cp .env.example .env.local     # fill in the values
npx vercel dev                 # serves the site AND /api on http://localhost:3000
```

Opening `index.html` directly or `python -m http.server` still shows the UI, but there is no `/api`, so the library will show a retry screen. Use `vercel dev`.

### 3. Deploy to Vercel

1. Push the repo to GitHub → **Vercel → Add New → Project → Import**.
2. Framework preset: **Other** (no build command, no output directory).
3. **Settings → Environment Variables** — add:

| Variable | Required | Notes |
|---|---|---|
| `SUPABASE_URL` | ✅ | Project URL |
| `SUPABASE_ANON_KEY` | ✅ | anon / publishable key (server-side only) |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | service_role / secret key — **never** expose to the browser |
| `MAX_FILE_MB` | – | default `20` (bucket hard limit is 20; raise both together) |
| `UPLOADS_PER_HOUR` | – | default `10` per IP |
| `AUTO_APPROVE` | – | `false` to hold uploads for review |
| `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | – | set both to require a captcha |

4. **Deploy.** Upload a test note on the live site and confirm it appears in **Browse**.

> GitHub Pages can't run the `/api` functions, so the old Pages setup no longer works for this version — use Vercel.

### 4. Tests

```bash
npm test
```

Offline checks for file/metadata validation and the API guard rails. They do **not** talk to Supabase.

### Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Library shows **CONNECTION ERROR – Backend not configured: X is missing** | Vercel env var `X` isn't set for *this deployment*. Add it under **Settings → Environment Variables** with the right environment ticked (Production **and** Preview), then **Redeploy** — env changes never reach an existing deployment. Open the new deployment, not an old hash URL. |
| Same screen, different message (`Server error`) | Env vars are set but wrong (typo'd URL / key) or the SQL migration wasn't run. Check **Vercel → Logs**. |
| Notes exist in Supabase but the library is empty | Public reads only return `moderation_status = 'approved'` **and** `visibility = 'public'`. Rows added by hand in the Table Editor default to `pending`, so they are hidden by design. See below. |

Rows inserted by hand also need a real file in the `notes` bucket matching `storage_path`, or preview/download will 404. Prefer uploading through the site. To publish rows you inserted yourself:

```sql
select id, title, moderation_status, visibility from notes order by upload_date desc;
update notes set moderation_status = 'approved', visibility = 'public' where id = '<uuid>';
```

### Known limits

- Single-file upload per submit (matches the existing form).
- Orphaned files (upload started, tab closed before finishing) stay in the private bucket and as an invisible `pending` row; clear them occasionally with
  `delete from notes where moderation_status = 'pending' and upload_date < now() - interval '1 day'` and remove stray objects from **Storage**.
- Download counts are per request (no per-visitor dedupe).
- Doc/PPT files get a download fallback instead of an in-browser preview.

---

## 🌸 Y2K MODE: ON

<p align="center">
  <img src="https://i.pinimg.com/originals/e6/6a/45/e66a452d025a67d20fa9c9df65c759fe.gif" width="240">
  <img src="https://i.pinimg.com/originals/1b/77/44/1b7744f441df24734e0f9b8de44e6d19.gif" width="240">
</p>

```text
╭──────────────────────────────────────╮
│ 💾 SYSTEM STATUS : ONLINE            │
│ 🖥️  OS            : NOTES.EXE       │
│ 💿 ERA            : 2000s            │
│ 💗 MOOD           : STUDY.exe        │
│ ✨ AESTHETIC      : MAXIMUM          │
╰──────────────────────────────────────╯
```

**Windows 95 🖥️ + Y2K 💿 + Web 2.0 ✨ + Gen Z 💗 + Student Chaos 📚**

---

<p align="center">

<img src="https://i.pinimg.com/originals/6c/77/89/6c7789652aba54e6a779dd518d1227b3.gif" width="280">

### 💗 MADE FOR STUDENTS WHO MISS THE INTERNET OF 2004 💗

`💾` `🖥️` `💿` `🫧` `📚` `✨`

<sub>open notes.exe • ignore your assignments • romanticize studying</sub>

</p>

---

## 📜 LICENSE

MIT License © NOTES.EXE
