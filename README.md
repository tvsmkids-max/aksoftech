<div align="center">

<img src="frontend/public/ak-logo-full.webp" alt="AKSOFTECH Software Solutions" width="180" />

# School Management Software

**The all-in-one cloud platform for modern schools.**
Attendance, exams and result cards, student records, notices and reports, in one place for the school office and every class teacher.

*A product of AKSOFTECH – Software Solutions*

</div>

---

## What it is:

School Management Software is a cloud application that replaces registers, loose spreadsheets and hand-made report cards. The school office gets a single dashboard for students, classes, teachers, attendance, examinations and reports. Each class teacher gets a simple, phone-friendly view of only their own class.

It is built to host **many schools on one platform**. Every school signs in with its own **school code**, sees only its own data, and is managed by the platform owner from a separate owner panel.

## Who uses it

| Role | What they do |
| --- | --- |
| **Platform owner** (AKSOFTECH) | Creates and manages schools and their first admin, switches API access and management links on or off per school, sets platform branding, keeps an audit trail. |
| **School admin** (principal / office) | Runs the whole school: sessions, classes, teachers, students, attendance, exams, reports, notices, backups and integrations. |
| **Class teacher** | Marks attendance, enters exam marks and prepares report cards for their own class. Sees notices from the admin. |
| **Management** (trustees, principal) | Views the attendance dashboard through a private link, with no sign-in. |

## Features

### Students and classes
- Student records with admission details, parent details, photos and a status for each student.
- Classes and sections, class teachers, and academic sessions.
- Bulk import from Excel, bulk actions, and a student detail page.
- **Year-end promotion** with preview before anything changes, and **shifting** students between classes or sections.
- Sensitive identifiers (Aadhaar, PEN, Samagra ID, APAAR ID) are **encrypted at rest** and shown masked everywhere. Authorised staff can reveal them one student at a time, and every reveal is logged.

### Attendance
- Daily attendance marking for each class, built for phones.
- Holidays and school calendar.
- Reports: daily, monthly, class register, defaulters (low attendance) and **unmarked attendance**.
- Teacher calendar view and class-wise summaries on the dashboard.

### Examinations and result cards
- Exam creation per session, with subjects, maximum marks, grade-only subjects and a day-by-day **timetable**.
- **Admit cards**, marks entry by class teachers, a marks monitor for the admin, and submit / lock / reopen controls.
- Result calculation, validation and publishing, class by class, with withdraw and close options.
- **Report cards** with remarks and PDF output. Top-10 ranks apply to the Annual exam only and appear only after the admin approves them.
- Half-yearly analytics, and exam dates stay editable while an exam is running.
- Printing is designed to look right in black and white.

### Notices and communication
- The admin publishes circulars and notices. Teachers see them on their dashboard and can dismiss them for the session.

### Reports and analytics
- Dashboard with attendance percentage, absentees, pending classes and new admissions.
- Excel exports and PDF reports.
- Activity log of important actions (who changed what, and when).

### Integrations (per school)
- **API Access:** read-only keys that let another website show attendance and published exam results. For each key the admin chooses which data it may read, whether student and parent names are hidden, which classes it covers, how many past days it may see, and a requests-per-minute limit.
- **Management Links:** private links that open a read-only attendance dashboard for trustees or the principal.
- **Usage logs** for both: requests per day, blocked attempts, filters and CSV download. Logs are deleted after 90 days.

### Platform (owner panel)
- Create, edit, archive and restore schools, and create each school's first admin.
- Manage a school's users, and switch API access and management links on or off per school.
- Custom platform logo and name, owner accounts and an audit log.

### Everyday comforts
- Installable web app (PWA), light and dark themes, and a layout that works on phones, tablets and desktops.
- Automatic sign-out after inactivity, with a warning first.
- Weekly backup reminders and one-click full backup and restore.

## Security and privacy

- **School separation:** every record belongs to a school and every query is limited to the signed-in school. A request cannot choose or change a record's school.
- **Passwords** are hashed with bcrypt. Sign-in uses short-lived access tokens with refresh tokens, and repeated failed logins lock the account for a while.
- **Student identifiers** use AES-256-GCM field encryption with a key you control (`DATA_ENCRYPTION_KEY`), with support for key rotation.
- **Hardening:** Helmet headers, CORS allow-list, rate limiting, request sanitising against NoSQL injection and XSS, and strict input validation.
- **API keys and management links** are stored only as hashes. A key or link is shown once, when it is created.
- **Audit trail** for sensitive actions and owner operations.

This describes how the software is built. It is not a legal or compliance certification. Each school remains responsible for its own privacy obligations, access control and data-retention policy.

## Technology

| Layer | Stack |
| --- | --- |
| Frontend | React 19, Vite, Material UI, TanStack Query, PWA |
| Backend | Node.js, Express 4, Mongoose 9 |
| Database | MongoDB (local or MongoDB Atlas) |
| Files and reports | ExcelJS, jsPDF |
| Typical hosting | Vercel (frontend), Render (backend), MongoDB Atlas (database) |

The frontend and backend are separate applications. The frontend calls the backend's REST API under `/api/v1`.

## Get started (development)

**You need:** Node.js 20.19 or newer, npm, Git, and a MongoDB database (local server or Atlas).

```sh
git clone https://github.com/tvsmkids-max/aksoftech.git
cd aksoftech
```

### 1. Backend

```sh
cd backend
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
```

Edit `backend/.env` and set at least:

| Variable | Meaning |
| --- | --- |
| `MONGODB_URI` | Database connection string |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | Two different long random secrets |
| `ALLOWED_ORIGINS` | Allowed frontend origins, e.g. `http://localhost:5173` |
| `DATA_ENCRYPTION_KEY` | 32-byte key (base64 or hex) for student identifiers. Keep a safe copy: **lost key = unreadable identifiers** |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First school admin |
| `DEFAULT_SCHOOL_NAME` | Name shown when settings are first created |
| `NODE_ENV` | `development` locally, `production` when deployed |

Generate a secret or key with:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Then install, create the first admin and start the API:

```sh
npm install
npm run create-admin
npm run dev
```

The API listens on port `5000`. Health check: `http://localhost:5000/api/v1/health`.

### 2. Frontend

In a second terminal:

```sh
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. If your backend is elsewhere, create `frontend/.env.local`:

```dotenv
VITE_API_BASE_URL=http://localhost:5000/api/v1
```

### 3. First-time setup in the app

1. Check the school settings.
2. Create and activate an academic session.
3. Add classes and teachers (each class teacher gets their own login).
4. Add students one by one or import them from Excel.
5. Start marking attendance, then set up exams when needed.

## Running several schools (platform owner)

1. Create the owner account (once):
   ```sh
   OWNER_USERNAME=you OWNER_PASSWORD='a-strong-password' OWNER_NAME='Your Name' node scripts/createOwner.js
   ```
2. Set `TENANCY_ENABLED=true` on the backend and restart.
3. Sign in to the owner panel, create a school (code, name and its first admin), and share the school code with that school.
4. Each school's users sign in with the **school code**, their account and their password.

If you already have a single-school database, follow the step-by-step rollout in [`backend/TENANCY.md`](backend/TENANCY.md) (backup, dry run, apply, then switch on). Nothing is deleted or rewritten except one new `school` tag on existing records.

## Deployment

1. **Database:** MongoDB Atlas (or any MongoDB) with network access for the backend host.
2. **Backend:** deploy `backend/` (for example on Render, using `npm install` and `npm start`). Set the environment variables above, with `NODE_ENV=production`, strong unique secrets and the exact production frontend origin(s) in `ALLOWED_ORIGINS`.
3. **Frontend:** deploy `frontend/` (for example on Vercel). Set `VITE_API_BASE_URL` to `https://<your-backend>/api/v1` and build with `npm run build`. `frontend/vercel.json` already contains the single-page-app rewrites and cache headers.
4. **After changing your domain:** update `ALLOWED_ORIGINS` and `VITE_API_BASE_URL`, then redeploy both parts.
5. **Back up before real use** and confirm you can restore from the backup.

### Turning on student-identifier encryption for existing data

```sh
cd backend
node scripts/encryptStudentIds.js            # dry run: shows what would change
node scripts/encryptStudentIds.js --apply    # encrypts existing identifiers
node scripts/encryptStudentIds.js --rotate   # re-encrypts after changing the key
```

To rotate, put the old key in `DATA_ENCRYPTION_KEY_PREVIOUS`, set the new key in `DATA_ENCRYPTION_KEY`, then run `--rotate`.

## Commands

| Folder | Command | What it does |
| --- | --- | --- |
| `backend` | `npm run dev` | Start the API with auto-restart |
| `backend` | `npm start` | Start the API |
| `backend` | `npm test` | Run the backend tests (no database needed) |
| `backend` | `npm run create-admin` | Create the first school admin |
| `backend` | `npm run diagnose` | Check the database and setup for common problems |
| `frontend` | `npm run dev` | Start the web app in development |
| `frontend` | `npm run build` | Build the web app for deployment |
| `frontend` | `npm run lint` | Check the code style |
| `frontend` | `npm test` | Run the frontend tests |

> **Warning:** `npm run seed` wipes users, teachers, classes, students, sessions, settings, attendance and more before creating sample data. Never run it on a database you want to keep.

## Troubleshooting

- **"School code not recognised":** the school must exist in the owner panel, and `TENANCY_ENABLED=true` must be set on the backend. Restart after changing it.
- **Network or CORS error in the browser:** the frontend's exact origin must be in `ALLOWED_ORIGINS`, and `VITE_API_BASE_URL` must point to the live backend.
- **Backend exits at start-up:** check that `MONGODB_URI`, `JWT_SECRET` and `JWT_REFRESH_SECRET` are set.
- **Cannot sign in:** `create-admin` never overwrites an existing account. Use `npm run recover-admin-password` if the admin password is lost.
- **First request is slow on a free host:** the backend may be waking up. It speeds up after the first request.
- **Student identifiers show as unreadable:** `DATA_ENCRYPTION_KEY` is missing or different from the key used to encrypt them.

## Project layout

```text
backend/     Express API: models, services, routes, scripts, tests
frontend/    React web app (PWA)
docs/        Integration guides
backend/TENANCY.md   Multi-school rollout guide
```

## Support

**AKSOFTECH – Software Solutions**
Email: 01abhishekwani@gmail.com · Phone: +91 88275 87252

© AKSOFTECH. All rights reserved.
