# SchoolConnect — Architecture & API

## 1. Architecture

```
Browser (Next.js client pages, Tailwind)
   │  fetch /api/*  (httpOnly JWT cookie, same-origin)
   ▼
src/proxy.ts ─ page guard: /platform → super_admin, /school → school roles
   ▼
src/app/api/**/route.ts        thin REST controllers
   │  api()/schoolApi() wrapper: rate limit · CSRF origin check · JWT · live account/school
   │  status check · role check · Zod validation · uniform errors
   ▼
src/server/services/*.service.ts   business logic, always scoped by auth.schoolOid
   ▼
src/server/models/*  (Mongoose) + tenantPlugin  ──►  MongoDB
   ▲
src/server/notifications/
   dispatcher.ts   publish → one Notification row per (student, parent number, channel)
   worker.ts       background queue processor (started in src/instrumentation.ts)
   providers/      mock · HTTP DLT SMS · WhatsApp Cloud API  (independent per channel)
   receipts.ts     delivery receipts from /api/webhooks/{sms,whatsapp}
src/server/storage/  local disk or Azure Blob, tenant-prefixed keys, magic-byte validation
```

| Folder | Contents |
|---|---|
| `src/app/(pages)` | `/`, `/login`, `/register`, `/platform/*` (super admin), `/school/*` (admin & teacher) |
| `src/components/ui` | Design-system primitives (Button, Field, Table, Modal, StatusBadge, Tabs, Toast…) |
| `src/components/layout` | App shell (collapsible sidebar, mobile drawer), session context |
| `src/components/school` | Feature components: DailyWorkForm, WorkCalendar, DeliveryTrend, GuardianFields… |
| `src/server/http` | Route wrapper, error types |
| `src/server/services` | auth, platform, school, academic, teacher, student, studentImport, dailyWork, notification, dashboard, audit |

### Tenant isolation (defence in depth)
1. **Session:** `schoolId` comes only from the signed JWT, never from the request body or query.
2. **Services:** every query filters by `auth.schoolOid`; by-id lookups use `{ _id, schoolId }`, so another school's id returns 404.
3. **`tenantPlugin`:** on every school-scoped model, any find/update/delete/aggregate *without* a `schoolId` filter throws `TenantIsolationError`. Legitimate cross-tenant jobs (worker, platform stats, login by email) must opt out explicitly with `{ crossTenant: true }`.
4. **Files:** storage keys are `<schoolId>/<uuid>.<ext>`; downloads verify the prefix; references in daily work are checked against the caller's school.
5. **Live status:** each API call re-checks that the user is active and the school is `active`, so suspension takes effect immediately.

## 2. Data model (MongoDB)

All school-owned collections carry `schoolId` (indexed, first in every compound index).

| Model | Key fields | Indexes / notes |
|---|---|---|
| **PlatformAdmin** | name, email (unique), passwordHash, isActive | |
| **School** | name, code (unique slug), email, phone, address, logoKey, status `pending/active/suspended/deactivated`, currentAcademicYearId, settings `{ messageSignature, sms{enabled,senderId,dltEntityId}, whatsapp{enabled} }` | status |
| **SchoolUser** | schoolId, name, email (globally unique login), passwordHash, role `school_admin/teacher`, isActive | (schoolId, role) |
| **AcademicYear** | schoolId, name `2026-2027`, start/endDate, isCurrent | unique (schoolId, name) |
| **Class** | schoolId, name, displayOrder, isActive | unique (schoolId, name) |
| **Section** | schoolId, classId, name, classTeacherId | unique (schoolId, classId, name) |
| **Subject** | schoolId, name, code, isActive | unique (schoolId, name) |
| **Teacher** | schoolId, userId→SchoolUser, name, employeeId, phone, qualification | unique (schoolId, userId) |
| **TeacherAssignment** | schoolId, academicYearId, teacherId, classId, sectionId, subjectId (`null` = all subjects) | unique (school, year, teacher, section, subject) |
| **Student** | schoolId, academicYearId, classId, sectionId, name, admissionNo, rollNo, dateOfBirth, gender, address, status | unique (schoolId, admissionNo); (school, year, class, section, status) |
| **StudentFee** | schoolId, studentId, academicYearId, items[] `{ kind school/activity, name, amount }`, discount, total, paid, payments[] `{ amount, date, method, reference, note, recordedBy, cancelledAt, cancelReason }` | unique (school, student, year); whole rupees; payments embedded so recording one is a single atomic update, and are cancelled rather than deleted |
| **Guardian** | schoolId, studentId, name, relation, phone (E.164), alternatePhone, email, isPrimary | (schoolId, studentId), (schoolId, phone) |
| **NotificationPreference** | schoolId, guardianId, studentId, consentStatus `pending/granted/withdrawn`, consentSource, consentAt, consentRecordedBy, withdrawnAt, channels `{sms, whatsapp}`, includeAlternatePhone | unique (schoolId, guardianId) |
| **DailyAssignment** | schoolId, academicYearId, date `YYYY-MM-DD`, classId, sectionIds[], subjects[**AssignmentSubject**], attachments[], channels[], status `draft/published`, createdBy, publishedBy/At | (school, date, class), (school, sectionIds, date), (school, status, date) |
| **AssignmentSubject** *(embedded)* | subjectId, subjectName, workType `homework/classwork`, description, attachments[] | embedded so publish is one atomic update |
| **Notification** | schoolId, dailyAssignmentId, studentId, guardianId, snapshots (studentName, className, sectionName, workDate), channel, recipient, body, params[], status `pending/processing/sent/delivered/read/failed/skipped`, skipReason, failureReason, attempts, maxAttempts, nextAttemptAt, provider, providerMessageId, sent/delivered/readAt, **dedupeKey** | **unique partial (dedupeKey)**; (status, nextAttemptAt) queue; (school, assignment, status); (school, workDate, status); providerMessageId |
| **NotificationTemplate** | schoolId (`null` = platform default), channel, body with `{{placeholders}}`, dltTemplateId, whatsappTemplateName/Language, paramOrder[], isDefault | |
| **AuditLog** | schoolId, actorId/Role/Name, action, entityType/Id, metadata, ip, createdAt | (schoolId, createdAt) |

Phone numbers are normalised to E.164 (`+91XXXXXXXXXX`; 10 digits starting 6–9) in the service layer and validated again by the schema.

## 3. Roles & permissions

| Capability | Super admin | School admin | Teacher |
|---|:-:|:-:|:-:|
| Approve / activate / suspend / deactivate schools, platform stats | ✅ | | |
| School profile, logo, SMS/WhatsApp settings, templates | | ✅ | |
| Academic years, classes, sections, subjects | | ✅ | read |
| Teachers & class/subject assignments | | ✅ | |
| Students, guardians, consent, Excel import | | ✅ | read-only, own sections, masked phones |
| Fees, payments and payment history | | ✅ | activity names only |
| Create / edit / delete **draft** daily work | | ✅ any | ✅ own, only assigned section+subject |
| Publish & send | | ✅ | ✅ (same scope check) |
| View daily work & per-student delivery | | ✅ all | ✅ own + published for own sections |
| Notification history, export, resend failed | | ✅ | |
| Activity log | | ✅ | |

## 4. Key workflows

**School onboarding:** `/register` → school `pending` + admin user → super admin approves on `/platform` → admin signs in → Classes & Subjects (add 2026-2027, *Quick setup* Nursery–10th with sections, *Add common subjects*) → Teachers (add + assign) → Students (form or Excel import, with consent) → Settings (enable SMS/WhatsApp, DLT IDs, templates).

**Daily work → parents (core flow):**
1. Teacher/admin opens *Add daily work*, picks date, class, one or more sections, adds a row per subject (homework/classwork, description, optional attachments), selects channels.
2. *Preview & publish* renders the exact SMS/WhatsApp text, recipient and consent counts, and SMS segment count.
3. *Publish & Send Notifications*: `draft → published` is one conditional update (double-clicks or concurrent publishers cannot publish twice).
4. The dispatcher loads active students of the selected sections, their guardians and preferences, and inserts one Notification per (student, number, channel):
   - `pending` if consent is granted, the channel is enabled for both school and parent, and a provider is available;
   - `skipped` with a reason otherwise (no consent, opted out, channel off, no contact, same number already notified for a sibling).
5. The worker claims `pending` rows atomically, sends, and records `sent/delivered` or retries with backoff (1 min, 5 min, 15 min, 1 h; max 4 attempts) on transient errors, then `failed`.
6. Delivery receipts (webhooks) move rows to `delivered` / `read` / `failed`. The detail page refreshes live while rows are pending.
7. Admins can resend failed rows (same row and dedupe key, so nobody who already received the message gets a duplicate).

**Duplicate prevention:** unique `dedupeKey = assignmentId:channel:number`, plus the atomic publish transition and atomic worker claims.

## 5. REST API

All responses are `{ data }` or `{ error: { code, message, details? } }`. Lists are paginated with `?page=&limit=` and return `{ items, total, page, limit, pages }`.

| Method & path | Role | Purpose |
|---|---|---|
| `GET /api/health` | public | Health probe: 200 when MongoDB responds, otherwise 503 |
| `POST /api/auth/login` | public | `{ email, password }` → sets session cookie |
| `POST /api/auth/logout` | any | Clear session |
| `GET /api/auth/me` | any | Current user + school |
| `POST /api/auth/password` | any | Change password; signs out all other sessions |
| `POST /api/auth/register-school` | public | Self-service school registration (pending) |
| `GET /api/platform/stats` | super | Platform totals |
| `GET /api/platform/schools?q&status` | super | List schools |
| `GET/PATCH /api/platform/schools/:id` | super | Details / `{ status, reason }` |
| `GET/PATCH /api/school` | admin (GET: teacher) | Profile + messaging settings |
| `GET/POST /api/school/logo` | admin | Logo |
| `GET /api/lookups` | admin, teacher | Current year, classes+sections, subjects, channels, teacher scope |
| `GET/POST /api/academic-years`, `PATCH/DELETE /:id` | admin | Years (`isCurrent: true` to switch) |
| `GET/POST /api/classes`, `PATCH/DELETE /:id`, `POST /api/classes/defaults` | admin | Classes (+ sections on create) |
| `POST /api/sections`, `PATCH/DELETE /:id` | admin | Sections |
| `GET/POST /api/subjects`, `PATCH/DELETE /:id`, `POST /api/subjects/defaults` | admin | Subjects |
| `GET/POST /api/teachers`, `PATCH /:id` | admin | Teachers (PATCH also resets password / deactivates) |
| `POST /api/teacher-assignments`, `DELETE /:id` | admin | `{ teacherId, classId, sectionIds[], subjectIds[] }` (empty = all subjects) |
| `GET /api/students?q&classId&sectionId&status&consent` | admin, teacher | List |
| `POST /api/students` | admin | Student + `guardians[]` with `preference`, optional `fees` |
| `GET/PATCH/DELETE /api/students/:id` | admin (GET: teacher) | Detail incl. guardians, consent, recent messages |
| `GET /api/fees?q&classId&sectionId&status` | admin | Fee position per student + totals |
| `GET/PUT /api/students/:id/fees` | admin | Fees, activities, discount, payment history |
| `POST /api/students/:id/fees/payments` | admin | Record a payment (never more than the pending fee) |
| `POST /api/students/:id/fees/payments/:paymentId/cancel` | admin | `{ reason }` → cancel a wrong payment |
| `POST /api/students/:id/guardians` | admin | Add guardian |
| `PATCH/DELETE /api/guardians/:id` | admin | Edit / remove guardian |
| `PUT /api/guardians/:id/preference` | admin | Consent & channel preferences |
| `GET /api/students/import` | admin | Excel template download |
| `POST /api/students/import` | admin | multipart `file`, `dryRun` → `{ totalRows, created, errors[] }` |
| `GET /api/daily-work?date&from&to&classId&sectionId&subjectId&status&mine` | admin, teacher | History |
| `POST /api/daily-work` | admin, teacher | Create draft; `publish: true` to create & send |
| `GET/PUT/DELETE /api/daily-work/:id` | admin, teacher | Detail / edit draft / delete draft |
| `POST /api/daily-work/:id/publish` | admin, teacher | **Publish & send notifications** |
| `GET /api/daily-work/:id/notifications?status` | admin, teacher | Per-student delivery status |
| `POST /api/daily-work/preview` | admin, teacher | Rendered messages + recipient counts |
| `GET /api/daily-work/calendar?month=YYYY-MM` | admin, teacher | Per-day counts |
| `POST /api/uploads` | admin, teacher | Attachment upload (PDF, images, Word; 10 MB) |
| `GET /api/files/:key` | admin, teacher | Authenticated download (own school only) |
| `GET /f/:token` | public | Signed, expiring attachment link sent to parents |
| `GET /api/dashboard?date&classId&sectionId&subjectId` | admin, teacher | Dashboard numbers + 7-day trend |
| `GET /api/notifications?q&from&to&classId&sectionId&channel&status&assignmentId` | admin | History (masked numbers) |
| `GET /api/notifications/export?…` | admin | CSV export (UTF-8 BOM, formula-injection safe) |
| `POST /api/notifications/resend` | admin | `{ assignmentId }` or `{ notificationIds[] }`; failed only |
| `GET/POST /api/templates`, `PUT/DELETE /:id` | admin | Message templates |
| `GET /api/audit-logs?action` | admin | Activity log |
| `GET /api/backups` · `POST /api/backups` | admin | Backup overview + saved backups · create a backup `{ kind: "full" | "data" }` |
| `GET /api/backups/:id/download` · `POST /:id/verify` · `POST /:id/restore` · `DELETE /:id` | admin | Download, verify (checksum + decrypt + contents), restore (`{ confirm: "RESTORE" }`), delete |
| `POST /api/backups/restore` | admin | Upload & restore (multipart: `file`, optional `keyFile`, `confirm=RESTORE`) |
| `GET /api/backups/recovery-key` | admin | Download the school's backup recovery key (.key) |
| `PATCH /api/backups/settings` | admin | Automatic backup, Drive auto-upload, email (SMTP) settings |
| `POST /api/backups/email` | admin | `{ action: "test" | "send" }` |
| `GET/POST/DELETE /api/backups/google`, `GET /google/connect`, `GET /google/callback` | admin / Google | List, upload, disconnect; OAuth sign-in and callback |
| `GET/POST /api/webhooks/whatsapp` | Meta | Verify handshake / signed delivery receipts |
| `POST /api/webhooks/sms?token=` | SMS gateway | Delivery reports |

## 6. Security

- bcrypt (12 rounds) passwords; timing-equalised login; per-IP and per-account login rate limits.
- JWT HS256 in an `httpOnly`, `SameSite=Lax` (and `Secure` in production) cookie; `JWT_SECRET` ≥ 32 characters is enforced in production.
- Tokens carry the account's `sessionVersion`; changing or resetting a password bumps it, which ends existing sessions.
- Client IPs are read from the right of `X-Forwarded-For`. Set `TRUSTED_PROXY_HOPS` to the number of proxies in front of the app (default 1, Azure App Service alone; 2 with Front Door or another proxy ahead of it).
- Mutating requests with a foreign `Origin` are rejected (CSRF).
- Zod validation on every input; regex search input is escaped; ObjectIds are validated.
- Uploads: extension allow-list plus magic-byte check, size limit, random file names, private storage, `nosniff`.
- Security headers (`X-Frame-Options: DENY`, `nosniff`, Referrer-Policy, Permissions-Policy).
- Parent numbers are masked in history, exports and teacher views; audit log entries for logins, CRUD, consent changes, publish, resend and export.
- The rate limiter is in-memory, which suits a single instance. For multiple instances, back it with Redis (same function signature).

## 7. SMS & WhatsApp integration

Sending happens **only** when all of these hold: `NOTIFICATIONS_MODE=live` · provider credentials are set · the school enabled the channel · the parent's consent is `granted` and the channel is on for that parent. Otherwise rows are recorded as `skipped` with the reason.

### SMS (India, TRAI DLT)
What the school/platform needs before going live:
1. **DLT registration** of the Principal Entity (school or platform) on an operator portal (Jio, Airtel, Vi, BSNL…) → **Entity ID**.
2. An approved **Sender ID / header** (6 characters, e.g. `ABCSCH`).
3. Approved **content templates** (category: service-implicit / transactional). Variables are `{#var#}`; the fixed text must match exactly → **DLT Template ID** per template.
4. An SMS gateway account (MSG91, Gupshup, Kaleyra, Route Mobile, Textlocal…) linked to that DLT registration.

In the app: Settings → SMS & WhatsApp (Sender ID, Entity ID); Settings → Message templates (text identical to the DLT template, DLT Template ID, variable order). `src/server/notifications/providers/smsHttp.ts` posts a neutral JSON payload. Copy it and map the fields to your gateway's documented API, then register it in `providers/index.ts`.

Note: Telugu/Hindi text is sent as Unicode SMS, 70 characters per part (67 for multi-part). The preview shows the number of parts, because long homework lists cost several SMS. Gateways and operators may also cap the length of each DLT variable, so check this with your provider.

### WhatsApp (official WhatsApp Business Platform, Cloud API)
1. Meta Business Manager account (business verification recommended) and a WhatsApp Business Account with a registered phone number → **Phone Number ID** and a **permanent System User access token**.
2. An approved **message template** (category *Utility*), e.g. `daily_work_update`, with body params in the order of `paramOrder` (default: workLabel, className, sectionName, date, workListInline, schoolName). Template params cannot contain line breaks, so the inline work list is used.
3. Parent **opt-in** to WhatsApp messages (recorded as consent in the app).
4. Webhook: callback URL `https://<host>/api/webhooks/whatsapp`, verify token = `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, subscribe to `messages`. Set `WHATSAPP_APP_SECRET` so receipts are signature-verified.

### Attachments for parents
Messages include signed links (`/f/<token>`, valid `ATTACHMENT_LINK_DAYS`) to each attachment, so parents can open them without an account.

## 8. Backup & Restore

School admins manage backups under **Manage › Backup & Restore** (`/school/backup`). Code: `src/server/backup/*` and `src/server/services/backup.service.ts`.

- **What a backup holds:** every school-scoped collection (users, years, classes, sections, subjects, teachers, students, guardians, consents, fees, daily work, parent messages, templates, activity log) plus the school profile, as canonical Extended JSON inside a ZIP. A *full* backup also holds the uploaded files (logo, attachments); a *data* backup does not. `manifest.json` records the SHA-256 of every entry.
- **Encryption:** the ZIP is encrypted with AES-256-GCM using a random per-school key (`.zip.enc`). That key is stored sealed with the server master key (`BACKUP_MASTER_KEY`, falling back to one derived from `JWT_SECRET`). The **recovery key file** (.key) is that per-school key: it opens the school's backups on another server or after the database is lost. Backups live in storage under `backups/<schoolId>/`, outside the `<schoolId>/` prefix that `/api/files` serves.
- **Automatic backup:** the scheduler (started in `instrumentation.ts`) runs about 1 minute after start and every `BACKUP_CHECK_INTERVAL_MINUTES` (30). Each active school gets one full backup per 24 h; the claim is atomic, so several instances never duplicate it. The newest *N* automatic backups are kept (per school, default 7). When configured, the backup is also uploaded to Google Drive and/or emailed.
- **Restore:** only known tables are accepted and every record must belong to the backup's school (otherwise rejected, nothing changed). A full **safety backup** of the current data is made first; if that fails, nothing is restored. Data is replaced in one MongoDB transaction; without transaction support, the safety backup is put back on failure. Files are only added, never overwritten. The activity log is merged, never shrunk. Queued parent messages from the backup are marked failed so they are never re-sent. Status, code and approval of the school are not taken from a backup. A backup from another server is moved onto the current school (ids and file paths remapped); its recovery key file is required. On the same server it is refused if its logins already exist in another school.
- **Google Drive:** OAuth web client with scope `drive.file` (the app sees only files it created). Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and add the redirect URI `<APP_URL>/api/backups/google/callback`. Uses resumable uploads (any size).
- **Email:** SMTP per school (Gmail App Password, Outlook…), password sealed at rest. Only public host names on ports 25/465/587/2525 are allowed. If a full backup is larger than `BACKUP_EMAIL_MAX_MB` (18), a data-only backup is emailed instead.

| Variable | Default | Purpose |
|---|---|---|
| `BACKUP_MASTER_KEY` | derived from `JWT_SECRET` | Seals backup keys and stored secrets. **Set it in production** and keep it stable. |
| `BACKUP_SCHEDULER` | `true` | Run the automatic daily backup in this instance |
| `BACKUP_CHECK_INTERVAL_MINUTES` | `30` | How often the scheduler checks |
| `BACKUP_EMAIL_MAX_MB` | `18` | Largest backup sent by email |
| `BACKUP_MAX_RESTORE_MB` | `500` | Largest file accepted by Upload & Restore |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | — | Enables Google Drive backup |

## 9. Scaling & production checklist

- [ ] `MONGODB_URI` (Atlas, replica set), strong `JWT_SECRET`, `APP_URL`, HTTPS.
- [ ] Azure Health check enabled with path `/api/health`.
- [ ] Startup only creates missing indexes. `npm run seed` runs `syncIndexes()`, which also drops indexes not defined in the schemas.
- [ ] `STORAGE_DRIVER=azure` + connection string (local disk is not shared between instances).
- [ ] Create the super admin with `npm run seed` using `PLATFORM_ADMIN_EMAIL/PASSWORD`. Don't load demo data in production.
- [ ] Rate limiter backed by Redis when running more than one instance.
- [ ] The worker runs inside every app instance. That's safe (atomic claims), but at high volume set `NOTIFICATION_WORKER=false` on web instances and run dedicated worker instances, or move the queue to Azure Service Bus or BullMQ; only `worker.ts` changes.
- [ ] Provider credentials, DLT templates, Meta template approved; then `NOTIFICATIONS_MODE=live`.
- [ ] Set a stable `BACKUP_MASTER_KEY`; ask each school admin to download their backup recovery key once. Optionally configure Google OAuth for Drive backups.
- [ ] Back up MongoDB itself too (Atlas backups), and set retention for `notifications` / `auditlogs` per school policy.
