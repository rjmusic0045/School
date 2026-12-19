# SchoolConnect — QA Test Plan (manual + automation)

Last run: 2026-12-19 on an isolated in-memory DB · API suite 203/210 before fixes; D1, D2, D3, D5 fixed and verified the same day. Logout now signs the account out on all devices.

> ⚠️ `.env` points `MONGODB_URI` at the **remote** database. A dev server started from this
> folder uses it even on localhost. Never run `api-tests.mjs` against that server: it creates
> students, payments, schools and approves "Sunrise". Use a throwaway DB (see "How to run").

---

## 1. Known defects found (2026-12-19)

| # | Severity | Area | Defect | Steps | Expected | Actual |
|---|---|---|---|---|---|---|
| D1 ✅ fixed | Medium | Daily work | Impossible dates accepted | POST `/api/daily-work` with `date: "2026-02-31"` or `"2026-13-45"` | 400 "Select a date" | 200, draft saved (and can be published) |
| D2 ✅ fixed | Medium | Auth | Logout doesn't revoke the token | Log in, copy `sc_session` cookie, log out, replay cookie | 401 | 200 — token valid until it expires (12 h) |
| D3 ✅ fixed | Low | Students | Future date of birth accepted | Add student with DOB `2099-01-01` | Validation error | Saved |
| D4 | Low / clarify | Roles | Teacher (class teacher) can add students | Log in as Lakshmi → POST `/api/students` in 1st A | Docs: admin-only | 200 (fee amounts correctly zeroed) |
| D5 ✅ fixed | Low | Daily work | Bad calendar month not rejected | GET `/api/daily-work/calendar?month=2026-13` | 400 | 200 `{}` |
| D6 | Info | Fees UI | Status tab not written back to URL | Fees → click "Not paid" → refresh | Stays on "Not paid" | Resets to "All" (only `?status=` on entry is read) |
| D7 | Info | Demo data | New fee seed won't appear on remote DB | `npm run seed` on a DB with data | Fees seeded | "Database already has data; demo seed skipped" |

Verified **not** bugs: duplicate-looking SMS rows are sibling rows marked `skipped`; identical
masked numbers (`98XXXXX000`) are different parents.

---

## 2. Manual test cases

Logins: super `superadmin@schoolconnect.test / Admin@1234` · admin `admin@abcschool.test / School@1234` ·
teacher `lakshmi@abcschool.test / Teacher@1234` · pending `admin@sunrise.test / School@1234`.
Mock SMS: number ending `0000` = permanent fail, `9999` = transient fail (retries).

Test every screen at **desktop (1440px)**, **tablet (768px)** and **mobile (375px)**, in Chrome + one other browser.

### 2.1 Login / session
| ID | Scenario | Type | Expected |
|---|---|---|---|
| A1 | Each of the 3 demo logins | + | Lands on correct home (/platform or /school) |
| A2 | Email in CAPS with spaces | + | Logs in |
| A3 | Wrong password / unknown email | − | Same generic error for both |
| A4 | Empty fields, invalid email | − | Inline validation, no request crash |
| A5 | Pending school login | − | Clear "awaiting approval" message |
| A6 | 11 wrong passwords | − | "Too many attempts, try in 15 minutes" |
| A7 | Open /school while logged out | − | Redirect to /login |
| A8 | Teacher opens /platform, /school/fees, /school/teachers by URL | − | Redirect / forbidden, no data shown |
| A9 | Logout → browser Back button | − | No private data visible; actions fail |
| A10 | Change password: wrong current, weak new (`short`), valid | ± | Errors for first two; success signs out other sessions |
| A11 | New admin with temp password | + | Forced to /change-password before anything else |
| A12 | Log in in 2 tabs, log out in one, act in the other | − | Other tab bounces to login |

### 2.2 Platform (super admin)
| ID | Scenario | Type | Expected |
|---|---|---|---|
| P1 | Stats cards match the schools list | + | Counts agree |
| P2 | Search / filter schools by status | + | Correct rows |
| P3 | Approve Sunrise → create admin → copy temp password | + | Admin can log in |
| P4 | Create admin with an email already used | − | "Already exists" |
| P5 | Suspend ABC while its admin is logged in | − | Admin's next click is blocked immediately |
| P6 | Reactivate ABC | + | Access restored |
| P7 | Reset school admin password | + | Old password fails, new works |

### 2.3 Registration
| ID | Scenario | Type | Expected |
|---|---|---|---|
| R1 | Valid registration | + | "Pending approval" confirmation |
| R2 | Pincode `12`, phone `12345`, name `ab`, bad email | − | Field-level errors |
| R3 | Submit 6 times in a minute | − | Rate-limit message |
| R4 | Double-click submit | − | Only one school created |

### 2.4 Academics (classes, sections, subjects, years)
| ID | Scenario | Type | Expected |
|---|---|---|---|
| C1 | Quick setup Nursery–10th; Add common subjects | + | Created once; re-running doesn't duplicate |
| C2 | Add class/section/subject with an existing name | − | Duplicate error |
| C3 | Delete a section that has students | − | Blocked with a reason |
| C4 | Switch current academic year | + | Lists/fees follow the new year |
| C5 | Empty / 200-character names | − | Validation |

### 2.5 Teachers
| ID | Scenario | Type | Expected |
|---|---|---|---|
| T1 | Add teacher, assign 1st A all subjects + 1st B Telugu | + | Teacher sees exactly that scope |
| T2 | Duplicate email, weak password | − | Errors |
| T3 | Deactivate teacher while they're logged in | − | Their session stops working |
| T4 | Remove an assignment | + | Teacher loses that section next request |

### 2.6 Students & guardians
| ID | Scenario | Type | Expected |
|---|---|---|---|
| S1 | Add student with 1 guardian + consent | + | Appears in list, consent badge correct |
| S2 | Duplicate admission no. | − | Error |
| S3 | 0 guardians, 5 guardians | − | Errors |
| S4 | Phone `12345`, `1234567890`, `+91 98765 43211` | ± | First two rejected, third saved as +919876543211 |
| S5 | DOB in the future | − | Should be rejected (**D3**) |
| S6 | Name `<script>alert(1)</script>` | − | Shown as plain text everywhere (list, detail, SMS preview) |
| S7 | Search with `.*(+[` | − | No crash |
| S8 | Withdraw consent → publish work | + | That parent is `skipped`, not sent |
| S9 | Teacher views student | + | Phone numbers masked; fees hidden (activity names only) |
| S10 | Teacher opens a 1st C student by URL | − | Forbidden |
| S11 | Excel import: download template, upload valid file (dry run, then real) | + | Counts match |
| S12 | Import: wrong columns, bad phones, duplicate admission nos., `.exe` renamed `.xlsx`, empty file | − | Row-level errors, nothing half-imported |
| S13 | Delete student | + | Gone from list, fees, future notifications |

### 2.7 Fees (changed in this release; test hardest)
| ID | Scenario | Type | Expected |
|---|---|---|---|
| F1 | Set plan: Tuition 30000 + Dance 2000, discount 2000 | + | Total 30000, status "Not paid" |
| F2 | Discount > total; duplicate item names; 100.5; −1; blank name | − | Errors |
| F3 | Pay 10000 | + | Partly paid, pending 20000, history row |
| F4 | Pay more than pending; amount 0; future date | − | Errors |
| F5 | Lower plan below already-paid | − | "Cannot be less than amount paid" |
| F6 | Two admins record a payment at the same time | − | Never exceeds total |
| F7 | Cancel payment (reason < 3 chars, then valid); cancel again | ± | Paid drops; second cancel blocked; row shows cancelled |
| F8 | Fees page cards: click Collected / Pending; status tabs | + | Filters list; progress % = collected/total |
| F9 | Click a row (not the name link) | + | Opens student, scrolls to Fees card, card flashes |
| F10 | Refresh after choosing a tab | − | See **D6** |
| F11 | Totals with class/section filters + search | + | Summary matches visible filter |
| F12 | ₹1,00,00,000 amounts | + | Short labels (₹1.00Cr) and full ₹ formatting correct |
| F13 | Teacher opens /school/fees | − | Blocked |

### 2.8 Daily work & notifications (core flow)
| ID | Scenario | Type | Expected |
|---|---|---|---|
| W1 | Admin: 1st A+B, 2 subjects, attachment, SMS → Preview → Publish | + | Preview text = sent text; counts correct |
| W2 | Double-click Publish / publish from 2 tabs | − | Sent exactly once |
| W3 | Edit or delete after publishing | − | Blocked |
| W4 | No section / no subject / 1-char description / 1001 chars | − | Errors |
| W5 | Date 31 Feb via API | − | Should be rejected (**D1**) |
| W6 | Teacher posts Telugu to 1st B | + | Allowed |
| W7 | Teacher posts Maths to 1st B, anything to 1st C | − | Blocked |
| W8 | Delivery page: `0000` parent → failed, `9999` → retries then sent/failed | + | Statuses update live |
| W9 | Siblings sharing a number | + | One SMS, sibling row "skipped" |
| W10 | Resend failed only | + | No duplicate to already-delivered parents |
| W11 | Calendar month view, history filters, "mine" | + | Correct counts |
| W12 | Notification history: filters, export | + | File opens; numbers masked |
| W13 | Parent attachment link `/f/<token>`: valid, tampered, expired | ± | Downloads only when valid |

### 2.9 Uploads / files
| ID | Scenario | Type | Expected |
|---|---|---|---|
| U1 | PDF, PNG, JPG, DOCX under 10 MB | + | Accepted |
| U2 | 11 MB PDF, empty file, .html, .svg, .exe renamed .pdf | − | Rejected |
| U3 | Open another school's file URL | − | 403/404 |
| U4 | School logo upload + display | + | Shows in sidebar |

### 2.10 Settings, templates, backup, audit
| ID | Scenario | Type | Expected |
|---|---|---|---|
| X1 | Enable/disable SMS & WhatsApp | + | Lookups / daily-work channels follow |
| X2 | Edit template with unknown `{{placeholder}}`, too long | − | Error |
| X3 | Backup: create, verify, download, restore; recovery key | + | Data intact after restore |
| X4 | Backup email settings: bad SMTP | − | Clear error, password never shown again |
| X5 | Activity log shows fee payment, cancel, publish with actor | + | Entries present |

### 2.11 Non-functional
| ID | Check | Expected |
|---|---|---|
| N1 | Slow 3G (DevTools) on dashboard + fees | Loading states, no layout jumps |
| N2 | Server stopped mid-action | Error banner + Retry, no white screen |
| N3 | Keyboard only: Tab through login, forms, modals, Esc closes modal | Works, focus visible |
| N4 | Command palette (Ctrl/Cmd+K) | Opens, navigates |
| N5 | Browser console on every page | No red errors |
| N6 | `/api/health` | 200 `{db:"up"}` |

---

## 3. Automation

| Layer | Command | Status (2026-12-19) |
|---|---|---|
| Type check | `npm run typecheck` | ✅ clean |
| Lint | `npm run lint` | ✅ clean |
| Unit/integration | `npm test` | ✅ 18/18 (backups only) |
| API suite | `node scripts/qa/api-tests.mjs http://localhost:<port>` | 203/210 (failures = D1–D5) |

### How to run the API suite safely
1. Temporarily rename `.env` (or create `.env.local` with an explicit **local** `MONGODB_URI`), so the
   server starts the in-memory DB with demo data.
2. `npm run dev`, then `node scripts/qa/api-tests.mjs http://localhost:3000`.
3. Restart the dev server before a second run (clears login lockouts).
4. Restore `.env`.

### Next automation to add
- Playwright UI tests for the flows A1, S1, F1–F9, W1–W2 (headless, 3 viewports).
- `node --test` unit tests for `fee.service` (race + cancel) and `dailyWork` date validation once D1 is fixed.
- Run `api-tests.mjs` in CI against `mongodb-memory-server` before deploy.

---

## 4. Reusable prompt (paste into Claude Code before each release)

```
Act as a senior manual + automation QA engineer for this repo (SchoolConnect, Next.js 16 + MongoDB).
Never test against the MONGODB_URI in .env: it is the real database. Start an in-memory MongoDB
(mongodb-memory-server), seed it with scripts/seed.ts and run the app against that on a spare port.

1. Run typecheck, lint and npm test; report results.
2. Read git diff + recent commits and list what changed; test changed areas hardest.
3. Run scripts/qa/api-tests.mjs; extend it with positive AND negative cases for every changed
   endpoint (validation limits, wrong roles, other-school ids, concurrency, double submit,
   bad dates, huge/empty input, XSS/NoSQL payloads).
4. Check data integrity directly in the DB (e.g. fee paid = sum of non-cancelled payments).
5. Walk scripts/qa/TEST_PLAN.md manual cases you can verify via HTTP; list the ones needing a human.
6. For each failure, decide: real bug vs. test bug. Report real bugs as a table
   (severity, steps, expected, actual, file:line) and update TEST_PLAN.md section 1.
Do not change application code without asking me first.
```
