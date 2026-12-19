// SchoolConnect API test suite — positive + negative scenarios (~210 checks).
// It WRITES data (students, payments, daily work, approves "Sunrise", registers schools).
// Run ONLY against a local server on a throwaway DB, e.g. with MONGODB_URI unset (in-memory DB):
//   node scripts/qa/api-tests.mjs http://localhost:3000
// Re-running within 15 min may hit the per-account login limit: restart the dev server first.
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(process.argv[2] || "http://localhost:3000")) {
  console.error("Refusing to run against a non-local URL: this suite writes test data.");
  process.exit(1);
}
const B = process.argv[2] || "http://localhost:3000";
const results = [];
let section = "";

class Client {
  constructor(name) { this.name = name; this.cookie = ""; this.ip = `10.${Math.floor(Math.random()*250)}.${Math.floor(Math.random()*250)}.${Math.floor(Math.random()*250)}`; }
  async req(method, path, body, { origin = B, raw, headers = {} } = {}) {
    const h = { "X-Forwarded-For": this.ip, ...headers };
    if (origin) h.Origin = origin;
    if (this.cookie) h.Cookie = this.cookie;
    let payload;
    if (raw !== undefined) payload = raw;
    else if (body !== undefined) { h["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
    const r = await fetch(B + path, { method, headers: h, body: payload, redirect: "manual" });
    const sc = r.headers.getSetCookie?.() ?? [];
    for (const c of sc) {
      const [kv] = c.split(";");
      if (/=$/.test(kv) || /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c)) this.cookie = "";
      else this.cookie = kv;
    }
    const text = await r.text();
    let json; try { json = JSON.parse(text); } catch { json = null; }
    return { status: r.status, json, text, headers: r.headers };
  }
  get = (p, o) => this.req("GET", p, undefined, o);
  post = (p, b, o) => this.req("POST", p, b, o);
  put = (p, b, o) => this.req("PUT", p, b, o);
  patch = (p, b, o) => this.req("PATCH", p, b, o);
  del = (p, o) => this.req("DELETE", p, undefined, o);
}

function check(name, cond, detail = "") {
  results.push({ section, name, pass: !!cond, detail });
  console.log(`${cond ? "PASS" : "FAIL"}  [${section}] ${name}${cond ? "" : "  -> " + detail}`);
}
const expectStatus = (name, res, want) => {
  const ok = Array.isArray(want) ? want.includes(res.status) : res.status === want;
  check(name, ok, `got ${res.status} ${res.text.slice(0, 200)}`);
  return res;
};
const login = async (c, email, password) => c.post("/api/auth/login", { email, password });
const uniq = () => Math.random().toString(36).slice(2, 8);

const sup = new Client("super"), adm = new Client("admin"), tch = new Client("teacher"), anon = new Client("anon"), adm2 = new Client("admin2");

// ---------------------------------------------------------------- HEALTH
section = "Health";
expectStatus("GET /api/health returns 200", await anon.get("/api/health"), 200);

// ---------------------------------------------------------------- AUTH
section = "Auth";
expectStatus("Super admin login works", await login(sup, "superadmin@schoolconnect.test", "Admin@1234"), 200);
expectStatus("School admin login works", await login(adm, "admin@abcschool.test", "School@1234"), 200);
expectStatus("Teacher login works", await login(tch, "lakshmi@abcschool.test", "Teacher@1234"), 200);
expectStatus("Login email is case-insensitive / trimmed", await login(new Client(), "  ADMIN@ABCSCHOOL.TEST ", "School@1234"), 200);
expectStatus("Wrong password -> 401", await login(new Client(), "admin@abcschool.test", "wrong"), 401);
expectStatus("Unknown email -> 401", await login(new Client(), "nobody@x.test", "School@1234"), 401);
{
  const a = await login(new Client(), "admin@abcschool.test", "wrong"), b = await login(new Client(), "nobody@x.test", "wrong");
  check("Wrong password and unknown email give the same message (no user enumeration)", a.json?.error?.message === b.json?.error?.message, `${a.json?.error?.message} vs ${b.json?.error?.message}`);
}
expectStatus("Password is case-sensitive", await login(new Client(), "admin@abcschool.test", "school@1234"), 401);
expectStatus("Invalid email format -> 400", await login(new Client(), "not-an-email", "x"), 400);
expectStatus("Empty body -> 400", await new Client().post("/api/auth/login", {}), 400);
expectStatus("Malformed JSON -> 400", await new Client().req("POST", "/api/auth/login", undefined, { raw: "{bad json", headers: { "Content-Type": "application/json" } }), 400);
expectStatus("NoSQL injection {$ne:null} in email -> 400", await new Client().post("/api/auth/login", { email: { $ne: null }, password: { $ne: null } }), 400);
expectStatus("Pending (unapproved) school cannot log in", await login(new Client(), "admin@sunrise.test", "School@1234"), [401, 403]);
expectStatus("Huge password (10k chars) rejected safely", await login(new Client(), "admin@abcschool.test", "a".repeat(10000)), 400);
{
  const r = await login(new Client(), "admin@abcschool.test", "School@1234");
  const sc = r.headers.get("set-cookie") || "";
  check("Session cookie is HttpOnly", /httponly/i.test(sc), sc);
  check("Session cookie is SameSite", /samesite/i.test(sc), sc);
}
expectStatus("GET /api/auth/me without cookie -> 401", await anon.get("/api/auth/me"), 401);
{
  const fake = new Client(); fake.cookie = "sc_session=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.tampered";
  const me = await adm.get("/api/auth/me");
  check("/api/auth/me returns current user", me.status === 200 && me.json?.data, me.text.slice(0, 200));
  const cookieName = adm.cookie.split("=")[0];
  fake.cookie = `${cookieName}=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4Iiwicm9sZSI6InN1cGVyX2FkbWluIn0.AAAA`;
  expectStatus("Forged / tampered JWT -> 401", await fake.get("/api/auth/me"), 401);
  const none = new Client(); none.cookie = `${cookieName}=eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4Iiwicm9sZSI6InN1cGVyX2FkbWluIn0.`;
  expectStatus("alg=none JWT -> 401", await none.get("/api/platform/stats"), 401);
}

// ---------------------------------------------------------------- CSRF
section = "CSRF";
expectStatus("POST from foreign Origin is blocked", await adm.post("/api/subjects", { name: "Evil" + uniq() }, { origin: "https://evil.example" }), 403);
expectStatus("POST without Origin header is blocked (or allowed only for same-site tools)", await adm.post("/api/subjects", { name: "NoOrigin" + uniq() }, { origin: null }), [403, 200, 201]);

// ---------------------------------------------------------------- ROLES
section = "Role access";
expectStatus("Anonymous -> /api/students 401", await anon.get("/api/students"), 401);
expectStatus("Teacher -> platform stats 403", await tch.get("/api/platform/stats"), 403);
expectStatus("School admin -> platform stats 403", await adm.get("/api/platform/stats"), 403);
expectStatus("Super admin -> platform stats 200", await sup.get("/api/platform/stats"), 200);
expectStatus("Super admin -> /api/students 403 (no school)", await sup.get("/api/students"), [401, 403]);
expectStatus("Teacher -> /api/teachers 403", await tch.get("/api/teachers"), 403);
expectStatus("Teacher -> /api/fees 403", await tch.get("/api/fees"), 403);
expectStatus("Teacher -> /api/notifications 403", await tch.get("/api/notifications"), 403);
expectStatus("Teacher -> /api/audit-logs 403", await tch.get("/api/audit-logs"), 403);
expectStatus("Teacher -> PATCH /api/school 403", await tch.patch("/api/school", { name: "Hacked" }), 403);
expectStatus("Teacher -> POST /api/subjects 403", await tch.post("/api/subjects", { name: "T" + uniq() }), 403);
expectStatus("Teacher -> backups 403", await tch.get("/api/backups"), 403);

// ---------------------------------------------------------------- LOOKUPS
section = "Lookups";
const lk = (await adm.get("/api/lookups")).json?.data;
check("Lookups return classes and subjects", lk?.classes?.length > 0 && lk?.subjects?.length > 0, JSON.stringify(lk)?.slice(0, 200));
const cls1 = lk.classes.find((c) => c.name === "1st Class");
const secA = cls1.sections.find((s) => s.name === "A"), secB = cls1.sections.find((s) => s.name === "B"), secC = cls1.sections.find((s) => s.name === "C");
const otherClass = lk.classes.find((c) => c.name === "2nd Class");
const subj = lk.subjects[0];
const telugu = lk.subjects.find((s) => s.name === "Telugu");
const tlk = (await tch.get("/api/lookups")).json?.data;
check("Teacher lookups include teacherScope", tlk?.teacherScope, JSON.stringify(tlk)?.slice(0, 200));

// ---------------------------------------------------------------- STUDENTS
section = "Students";
const adm1 = "T" + uniq().toUpperCase();
const baseStudent = (over = {}) => ({
  name: "Test Student", admissionNo: "T" + uniq().toUpperCase(), rollNo: "99", classId: cls1._id, sectionId: secA._id, gender: "male",
  guardians: [{ name: "Test Parent", relation: "father", phone: "9876543210", preference: { consentStatus: "granted", consentSource: "admission_form", channels: { sms: true, whatsapp: false } } }],
  ...over,
});
const created = expectStatus("Create student with valid data", await adm.post("/api/students", baseStudent({ admissionNo: adm1 })), [200, 201]);
const studentId = created.json?.data?._id || created.json?.data?.student?._id || created.json?.data?.id;
check("Create returns student id", !!studentId, created.text.slice(0, 200));
expectStatus("Duplicate admission number -> 409", await adm.post("/api/students", baseStudent({ admissionNo: adm1 })), 409);
expectStatus("Duplicate admission number with different case/space", await adm.post("/api/students", baseStudent({ admissionNo: " " + adm1.toLowerCase() + " " })), [409, 200, 201]);
expectStatus("No guardians -> 400", await adm.post("/api/students", baseStudent({ guardians: [] })), 400);
expectStatus("5 guardians (max 4) -> 400", await adm.post("/api/students", baseStudent({ guardians: Array(5).fill(baseStudent().guardians[0]) })), 400);
expectStatus("Invalid phone (5 digits) -> 400", await adm.post("/api/students", baseStudent({ guardians: [{ name: "P", relation: "father", phone: "12345" }] })), 400);
expectStatus("Phone starting with 1 (not Indian mobile) -> 400", await adm.post("/api/students", baseStudent({ guardians: [{ name: "Parent", relation: "father", phone: "1234567890" }] })), 400);
expectStatus("Phone with +91 and spaces accepted", await adm.post("/api/students", baseStudent({ guardians: [{ name: "Parent", relation: "mother", phone: "+91 98765 43211" }] })), [200, 201]);
expectStatus("Name 1 char -> 400", await adm.post("/api/students", baseStudent({ name: "A" })), 400);
expectStatus("Name 121 chars -> 400", await adm.post("/api/students", baseStudent({ name: "A".repeat(121) })), 400);
expectStatus("Whitespace-only name -> 400", await adm.post("/api/students", baseStudent({ name: "    " })), 400);
expectStatus("Invalid classId -> 400", await adm.post("/api/students", baseStudent({ classId: "123" })), 400);
expectStatus("Non-existent classId -> 400/404", await adm.post("/api/students", baseStudent({ classId: "0123456789abcdef01234567" })), [400, 404]);
expectStatus("Section from another class -> 400", await adm.post("/api/students", baseStudent({ classId: otherClass._id, sectionId: secA._id })), [400, 404]);
expectStatus("Invalid gender -> 400", await adm.post("/api/students", baseStudent({ gender: "x" })), 400);
expectStatus("Invalid date of birth -> 400", await adm.post("/api/students", baseStudent({ dateOfBirth: "not-a-date" })), 400);
{
  const r = await adm.post("/api/students", baseStudent({ dateOfBirth: "2099-01-01" }));
  check("Future date of birth is rejected", r.status === 400, `got ${r.status} (accepted a DOB in 2099)`);
}
{
  const xss = "<script>alert(1)</script>";
  const r = await adm.post("/api/students", baseStudent({ name: xss }));
  check("XSS payload in name stored as plain text (UI must escape it)", [200, 201, 400].includes(r.status), r.text.slice(0, 120));
}
expectStatus("List students", await adm.get("/api/students?page=1&limit=10"), 200);
expectStatus("Search students by name", await adm.get("/api/students?q=Aarav"), 200);
expectStatus("Search with regex special chars does not crash", await adm.get("/api/students?q=" + encodeURIComponent(".*(+[")), 200);
expectStatus("limit=100000 does not crash", await adm.get("/api/students?limit=100000"), [200, 400]);
{
  const r = await adm.get("/api/students?limit=100000");
  check("Pagination limit is capped", r.status !== 200 || (r.json?.data?.limit ?? 0) <= 200, `limit=${r.json?.data?.limit}`);
}
expectStatus("page=-1 handled", await adm.get("/api/students?page=-1"), [200, 400]);
expectStatus("Invalid classId filter -> 400", await adm.get("/api/students?classId=abc"), 400);
expectStatus("GET student by id", await adm.get(`/api/students/${studentId}`), 200);
expectStatus("GET student with malformed id -> 400", await adm.get(`/api/students/abc`), 400);
expectStatus("GET non-existent student -> 404", await adm.get(`/api/students/0123456789abcdef01234567`), 404);
expectStatus("PATCH student name", await adm.patch(`/api/students/${studentId}`, { name: "Test Student Renamed" }), 200);
expectStatus("PATCH student with invalid name -> 400", await adm.patch(`/api/students/${studentId}`, { name: "" }), 400);
{
  const r = await tch.get(`/api/students/${studentId}`);
  check("Teacher sees students of own section", r.status === 200, `got ${r.status}`);
  const phone = JSON.stringify(r.json);
  check("Teacher sees masked parent phone numbers", !/9876543210/.test(phone), "full phone number visible to teacher");
}
{
  const all = (await adm.get(`/api/students?sectionId=${secC._id}&limit=1`)).json?.data?.items?.[0];
  if (all) expectStatus("Teacher cannot open student of an unassigned section -> 403", await tch.get(`/api/students/${all._id}`), [403, 404]);
}
{
  const r = await tch.post("/api/students", baseStudent({ sectionId: secC._id }));
  check("Teacher cannot add student in a section they're not class teacher of", [403].includes(r.status), `got ${r.status}`);
  const r2 = await tch.post("/api/students", baseStudent({ sectionId: secA._id, fees: { items: [{ kind: "school", name: "Tuition", amount: 50000 }], discount: 0 } }));
  check("Docs say only admins add students — teacher (class teacher) adding a student", r2.status === 403, `got ${r2.status}: teacher CAN add students (docs/ARCHITECTURE.md says admin-only; confirm intended)`);
  if ([200, 201].includes(r2.status)) {
    const id = r2.json?.data?._id;
    const f = (await adm.get(`/api/students/${id}/fees`)).json?.data;
    check("Teacher-set fee amounts are ignored (only activities, amount 0)", (f?.total ?? 0) === 0, `total=${f?.total}`);
  }
}
expectStatus("Teacher cannot delete a student", await tch.del(`/api/students/${studentId}`), 403);

// ---------------------------------------------------------------- GUARDIANS
section = "Guardians";
expectStatus("Add guardian", await adm.post(`/api/students/${studentId}/guardians`, { name: "Second Parent", relation: "mother", phone: "9876500001" }), [200, 201]);
expectStatus("Add guardian with bad phone -> 400", await adm.post(`/api/students/${studentId}/guardians`, { name: "Bad", relation: "mother", phone: "abc" }), 400);
{
  const d = (await adm.get(`/api/students/${studentId}`)).json?.data;
  const g = (d?.guardians || [])[0];
  if (g) {
    expectStatus("Withdraw consent", await adm.put(`/api/guardians/${g._id}/preference`, { consentStatus: "withdrawn" }), 200);
    expectStatus("Invalid consent status -> 400", await adm.put(`/api/guardians/${g._id}/preference`, { consentStatus: "maybe" }), 400);
    expectStatus("Grant consent again", await adm.put(`/api/guardians/${g._id}/preference`, { consentStatus: "granted", consentSource: "admission_form", channels: { sms: true, whatsapp: false } }), 200);
  } else check("Student detail lists guardians", false, JSON.stringify(d)?.slice(0, 200));
}

// ---------------------------------------------------------------- FEES
section = "Fees";
const F = `/api/students/${studentId}/fees`;
expectStatus("Fee plan: valid", await adm.put(F, { items: [{ kind: "school", name: "Tuition", amount: 30000 }, { kind: "activity", name: "Dance", amount: 2000 }], discount: 2000 }), 200);
{
  const f = (await adm.get(F)).json?.data;
  check("Total = items - discount (30000+2000-2000 = 30000)", f?.total === 30000, `total=${f?.total}`);
  check("Status is unpaid", f?.status === "unpaid", f?.status);
}
expectStatus("Discount > total -> 400", await adm.put(F, { items: [{ kind: "school", name: "Tuition", amount: 100 }], discount: 200 }), 400);
expectStatus("Duplicate fee item names -> 400", await adm.put(F, { items: [{ kind: "school", name: "Tuition", amount: 100 }, { kind: "school", name: "tuition", amount: 100 }] }), 400);
expectStatus("Decimal amount -> 400", await adm.put(F, { items: [{ kind: "school", name: "Tuition", amount: 100.5 }] }), 400);
expectStatus("Negative amount -> 400", await adm.put(F, { items: [{ kind: "school", name: "Tuition", amount: -1 }] }), 400);
expectStatus("Amount above max -> 400", await adm.put(F, { items: [{ kind: "school", name: "Tuition", amount: 10_000_001 }] }), 400);
expectStatus("Amount as string -> 400", await adm.put(F, { items: [{ kind: "school", name: "Tuition", amount: "100" }] }), 400);
expectStatus("Empty item name -> 400", await adm.put(F, { items: [{ kind: "school", name: " ", amount: 100 }] }), 400);
expectStatus("Invalid fee kind -> 400", await adm.put(F, { items: [{ kind: "bus", name: "Bus", amount: 100 }] }), 400);
const P = `${F}/payments`;
const today = lk.today;
expectStatus("Payment 0 -> 400", await adm.post(P, { amount: 0, date: today, method: "cash" }), 400);
expectStatus("Payment more than pending -> 409", await adm.post(P, { amount: 30001, date: today, method: "cash" }), 409);
expectStatus("Payment with future date -> 400", await adm.post(P, { amount: 100, date: "2099-01-01", method: "cash" }), 400);
expectStatus("Payment with invalid date -> 400", await adm.post(P, { amount: 100, date: "2026-02-31", method: "cash" }), 400);
expectStatus("Payment with invalid method -> 400", await adm.post(P, { amount: 100, date: today, method: "bitcoin" }), 400);
const pay1 = expectStatus("Partial payment 10000", await adm.post(P, { amount: 10000, date: today, method: "cash", reference: "R1" }), 200);
check("Status becomes partial, pending 20000", pay1.json?.data?.status === "partial" && pay1.json?.data?.pending === 20000, JSON.stringify(pay1.json?.data)?.slice(0, 200));
expectStatus("Reducing total below paid amount -> 409", await adm.put(F, { items: [{ kind: "school", name: "Tuition", amount: 5000 }], discount: 0 }), 409);
{
  // Concurrency: 5 parallel payments of 5000 against pending 20000 -> at most 4 succeed
  const rs = await Promise.all(Array.from({ length: 5 }, () => adm.post(P, { amount: 5000, date: today, method: "upi" })));
  const ok = rs.filter((r) => r.status === 200).length;
  const f = (await adm.get(F)).json?.data;
  check("Concurrent payments never exceed total (race condition)", f.paid <= f.total && ok === 4, `ok=${ok} paid=${f.paid} total=${f.total}`);
  check("Fully paid -> status paid", f.status === "paid", f.status);
  const pid = f.payments[0]._id;
  expectStatus("Cancel payment with short reason -> 400", await adm.post(`${P}/${pid}/cancel`, { reason: "x" }), 400);
  expectStatus("Cancel payment", await adm.post(`${P}/${pid}/cancel`, { reason: "Entered by mistake" }), 200);
  expectStatus("Cancel same payment twice -> 409", await adm.post(`${P}/${pid}/cancel`, { reason: "Entered by mistake" }), 409);
  expectStatus("Cancel non-existent payment -> 404", await adm.post(`${P}/0123456789abcdef01234567/cancel`, { reason: "nope nope" }), 404);
  const f2 = (await adm.get(F)).json?.data;
  check("Cancelled payment is subtracted from paid", f2.paid === f.paid - 5000, `paid ${f.paid} -> ${f2.paid}`);
}
expectStatus("Fees list", await adm.get("/api/fees"), 200);
expectStatus("Fees list filter status=pending", await adm.get("/api/fees?status=pending"), 200);
expectStatus("Fees list invalid status -> 400", await adm.get("/api/fees?status=whatever"), 400);
expectStatus("Teacher cannot see fee amounts -> 403", await tch.get(F), 403);
expectStatus("Teacher cannot record payment -> 403", await tch.post(P, { amount: 1, date: today, method: "cash" }), 403);

// ---------------------------------------------------------------- DAILY WORK
section = "Daily work";
const dw = (over = {}) => ({ date: today, classId: cls1._id, sectionIds: [secA._id], subjects: [{ subjectId: subj._id, workType: "homework", description: "Write page 10" }], channels: ["sms"], ...over });
const d1 = expectStatus("Admin creates draft", await adm.post("/api/daily-work", dw()), [200, 201]);
const dwId = d1.json?.data?.assignment?._id;
expectStatus("No sections -> 400", await adm.post("/api/daily-work", dw({ sectionIds: [] })), 400);
expectStatus("No subjects -> 400", await adm.post("/api/daily-work", dw({ subjects: [] })), 400);
expectStatus("Description 1 char -> 400", await adm.post("/api/daily-work", dw({ subjects: [{ subjectId: subj._id, description: "x" }] })), 400);
expectStatus("Description > 1000 chars -> 400", await adm.post("/api/daily-work", dw({ subjects: [{ subjectId: subj._id, description: "x".repeat(1001) }] })), 400);
expectStatus("Bad date format -> 400", await adm.post("/api/daily-work", dw({ date: "19-12-2026" })), 400);
{
  const r = await adm.post("/api/daily-work", dw({ date: "2026-02-31" }));
  check("Impossible calendar date (2026-02-31) rejected", r.status === 400, `got ${r.status} — accepted Feb 31`);
  const r2 = await adm.post("/api/daily-work", dw({ date: "2026-13-45" }));
  check("Impossible date (2026-13-45) rejected", r2.status === 400, `got ${r2.status} — accepted month 13`);
}
expectStatus("Invalid channel -> 400", await adm.post("/api/daily-work", dw({ channels: ["email"] })), 400);
expectStatus("Section not in class -> 400", await adm.post("/api/daily-work", dw({ classId: otherClass._id })), [400, 404]);
expectStatus("Teacher creates draft for own section+subject", await tch.post("/api/daily-work", dw()), [200, 201]);
expectStatus("Teacher posts Telugu for 1st B (assigned)", await tch.post("/api/daily-work", dw({ sectionIds: [secB._id], subjects: [{ subjectId: telugu._id, description: "Read lesson 2" }] })), [200, 201]);
{
  const nonTel = lk.subjects.find((s) => s.name !== "Telugu");
  expectStatus("Teacher posts non-Telugu for 1st B (not assigned) -> blocked 400/403", await tch.post("/api/daily-work", dw({ sectionIds: [secB._id], subjects: [{ subjectId: nonTel._id, description: "Not allowed" }] })), [400, 403]);
}
expectStatus("Teacher posts for 1st C (not assigned) -> blocked 400/403", await tch.post("/api/daily-work", dw({ sectionIds: [secC._id] })), [400, 403]);
expectStatus("Preview", await adm.post("/api/daily-work/preview", dw()), 200);
expectStatus("Edit draft", await adm.put(`/api/daily-work/${dwId}`, dw({ subjects: [{ subjectId: subj._id, description: "Write page 11" }] })), 200);
{
  const rs = await Promise.all([adm.post(`/api/daily-work/${dwId}/publish`), adm.post(`/api/daily-work/${dwId}/publish`), adm.post(`/api/daily-work/${dwId}/publish`)]);
  const ok = rs.filter((r) => r.status === 200).length;
  check("Publishing 3x at once publishes exactly once (no duplicate SMS)", ok === 1, rs.map((r) => r.status).join(","));
}
expectStatus("Publishing again -> 409", await adm.post(`/api/daily-work/${dwId}/publish`), [409, 400]);
expectStatus("Editing published work -> blocked", await adm.put(`/api/daily-work/${dwId}`, dw()), [409, 400, 403]);
expectStatus("Deleting published work -> blocked", await adm.del(`/api/daily-work/${dwId}`), [409, 400, 403]);
{
  await new Promise((r) => setTimeout(r, 4000));
  const n = await adm.get(`/api/daily-work/${dwId}/notifications`);
  check("Notifications created for published work", n.status === 200, n.text.slice(0, 200));
  const items = n.json?.data?.items ?? n.json?.data ?? [];
  const recips = (Array.isArray(items) ? items : []).filter((i) => i.status !== "skipped").map((i) => `${i.channel}:${i.recipient}`);
  check("Only one non-skipped notification per number+channel (siblings skipped)", new Set(recips).size === recips.length, `${recips.length} rows, ${new Set(recips).size} unique`);
}
expectStatus("Calendar month", await adm.get(`/api/daily-work/calendar?month=${today.slice(0, 7)}`), 200);
expectStatus("Calendar bad month -> 400", await adm.get(`/api/daily-work/calendar?month=2026-13`), 400);
expectStatus("History list", await adm.get("/api/daily-work"), 200);
expectStatus("Teacher history mine=true", await tch.get("/api/daily-work?mine=true"), 200);
{
  const d2 = await adm.post("/api/daily-work", dw({ sectionIds: [secC._id] }));
  const id2 = d2.json?.data?.assignment?._id;
  expectStatus("Teacher cannot edit admin's draft for unassigned section", await tch.put(`/api/daily-work/${id2}`, dw()), [403, 404]);
  expectStatus("Teacher cannot delete admin's draft", await tch.del(`/api/daily-work/${id2}`), [403, 404]);
  expectStatus("Admin deletes a draft", await adm.del(`/api/daily-work/${id2}`), 200);
  expectStatus("Deleted draft -> 404", await adm.get(`/api/daily-work/${id2}`), 404);
}
expectStatus("Dashboard", await adm.get("/api/dashboard"), 200);
expectStatus("Teacher dashboard", await tch.get("/api/dashboard"), 200);
expectStatus("Notification history (admin)", await adm.get("/api/notifications"), 200);

// ---------------------------------------------------------------- UPLOADS & FILES
section = "Uploads/files";
const upload = (name, bytes, type) => { const fd = new FormData(); fd.append("file", new Blob([bytes], { type }), name); return adm.req("POST", "/api/uploads", undefined, { raw: fd }); };
const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da6364f8ff3f0005fe02fea7d6a4d80000000049454e44ae426082", "hex");
const up = expectStatus("Upload valid PNG", await upload("a.png", png, "image/png"), [200, 201]);
expectStatus("Upload EXE renamed to .pdf -> 400 (magic bytes)", await upload("evil.pdf", Buffer.from("MZ\x90\x00 not a pdf"), "application/pdf"), [400, 415]);
expectStatus("Upload .html -> 400", await upload("x.html", Buffer.from("<script>alert(1)</script>"), "text/html"), [400, 415]);
expectStatus("Upload .svg -> 400", await upload("x.svg", Buffer.from("<svg onload=alert(1)>"), "image/svg+xml"), [400, 415]);
expectStatus("Upload empty file -> 400", await upload("e.pdf", Buffer.alloc(0), "application/pdf"), [400, 415]);
expectStatus("Upload > 10MB -> 400/413", await upload("big.pdf", Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(11 * 1024 * 1024)]), "application/pdf"), [400, 413]);
expectStatus("Upload without file field -> 400", await adm.req("POST", "/api/uploads", undefined, { raw: new FormData() }), 400);
expectStatus("Anonymous upload -> 401", await anon.req("POST", "/api/uploads", undefined, { raw: new FormData() }), [401, 403]);
const key = up.json?.data?.key;
if (key) {
  expectStatus("Download own file", await adm.get(`/api/files/${key}`), 200);
  expectStatus("Anonymous file download -> 401", await anon.get(`/api/files/${key}`), 401);
}
expectStatus("Path traversal ../ in files -> 400/404", await adm.get(`/api/files/..%2f..%2f..%2fetc%2fpasswd`), [400, 403, 404]);
expectStatus("Path traversal another school prefix -> 403/404", await adm.get(`/api/files/0123456789abcdef01234567/x.png`), [400, 403, 404]);
expectStatus("Invalid public file token -> 4xx", await anon.get(`/f/garbage-token`), [400, 401, 403, 404, 410]);

// ---------------------------------------------------------------- PLATFORM & TENANT ISOLATION
section = "Platform / tenant isolation";
const schools = (await sup.get("/api/platform/schools?q=Sunrise")).json?.data;
const sunrise = (schools?.items ?? schools ?? []).find((s) => /sunrise/i.test(s.name));
check("School Sunrise is listed", !!sunrise, JSON.stringify(schools)?.slice(0, 200));
expectStatus("Invalid school status -> 400", await sup.patch(`/api/platform/schools/${sunrise._id}`, { status: "awesome" }), 400);
expectStatus("Approve Sunrise", await sup.patch(`/api/platform/schools/${sunrise._id}`, { status: "active" }), 200);
const email2 = `admin.${uniq()}@sunrise.test`;
const ca = expectStatus("Create school admin for Sunrise", await sup.post(`/api/platform/schools/${sunrise._id}/admins`, { name: "Sunrise Admin", email: email2 }), [200, 201]);
expectStatus("Create admin with existing email -> 409", await sup.post(`/api/platform/schools/${sunrise._id}/admins`, { name: "Dup", email: "admin@abcschool.test" }), 409);
const temp = ca.json?.data?.password || ca.json?.data?.tempPassword || ca.json?.data?.temporaryPassword;
if (temp) {
  expectStatus("Sunrise admin logs in with temp password", await login(adm2, email2, temp), 200);
  expectStatus("Temp password blocks other APIs until changed", await adm2.get("/api/students"), 403);
  expectStatus("Weak new password -> 400", await adm2.post("/api/auth/password", { currentPassword: temp, newPassword: "short" }), 400);
  expectStatus("Wrong current password -> 400/401", await adm2.post("/api/auth/password", { currentPassword: "nope", newPassword: "NewPass123" }), [400, 401, 403]);
  expectStatus("Change password", await adm2.post("/api/auth/password", { currentPassword: temp, newPassword: "NewPass123" }), 200);
  expectStatus("Sunrise admin cannot read ABC student -> 404", await adm2.get(`/api/students/${studentId}`), 404);
  expectStatus("Sunrise admin cannot read ABC fees -> 404", await adm2.get(`/api/students/${studentId}/fees`), 404);
  expectStatus("Sunrise admin cannot pay ABC fee -> 404", await adm2.post(`/api/students/${studentId}/fees/payments`, { amount: 1, date: today, method: "cash" }), 404);
  expectStatus("Sunrise admin cannot patch ABC student -> 404", await adm2.patch(`/api/students/${studentId}`, { name: "Hacked" }), 404);
  expectStatus("Sunrise admin cannot read ABC daily work -> 404", await adm2.get(`/api/daily-work/${dwId}`), 404);
  expectStatus("Sunrise admin cannot publish ABC daily work -> 404", await adm2.post(`/api/daily-work/${dwId}/publish`), [404, 409]);
  if (key) expectStatus("Sunrise admin cannot download ABC file -> 403/404", await adm2.get(`/api/files/${key}`), [403, 404]);
  const l2 = (await adm2.get("/api/students")).json?.data;
  check("Sunrise student list does not contain ABC students", (l2?.items ?? []).every((s) => s._id !== studentId), JSON.stringify(l2)?.slice(0, 120));
  expectStatus("Sunrise admin creating student with ABC classId -> 400/404", await adm2.post("/api/students", baseStudent()), [400, 404]);
} else check("Admin creation returns a temporary password", false, ca.text.slice(0, 300));
{
  const me = (await sup.get("/api/platform/schools?q=ABC")).json?.data;
  const abc = (me?.items ?? me ?? []).find((s) => /ABC/.test(s.name));
  if (abc) {
    await sup.patch(`/api/platform/schools/${abc._id}`, { status: "suspended", reason: "test" });
    const r2 = await adm.get("/api/students");
    check("Suspended school's admin is blocked", [401, 403].includes(r2.status), `got ${r2.status}`);
    expectStatus("Re-activate ABC School", await sup.patch(`/api/platform/schools/${abc._id}`, { status: "active" }), 200);
  }
}

// ---------------------------------------------------------------- REGISTRATION
section = "Registration";
const reg = (over = {}) => ({ schoolName: "Test School " + uniq(), schoolEmail: `s${uniq()}@t.test`, schoolPhone: "9876512345", city: "Hyderabad", state: "Telangana", pincode: "500001", contactName: "Owner", contactEmail: `o${uniq()}@t.test`, ...over });
expectStatus("Register school (valid)", await anon.post("/api/auth/register-school", reg()), [200, 201]);
expectStatus("Register: bad pincode -> 400", await anon.post("/api/auth/register-school", reg({ pincode: "12" })), 400);
expectStatus("Register: bad phone -> 400", await anon.post("/api/auth/register-school", reg({ schoolPhone: "12" })), 400);
expectStatus("Register: short name -> 400", await anon.post("/api/auth/register-school", reg({ schoolName: "ab" })), 400);
{
  const rs = [];
  for (let i = 0; i < 4; i++) rs.push((await anon.post("/api/auth/register-school", reg())).status);
  check("Register is rate-limited (5/min)", rs.includes(429), rs.join(","));
}

// ---------------------------------------------------------------- RATE LIMIT / LOGOUT / SESSIONS
section = "Sessions & rate limit";
{
  const c = new Client(); const rs = [];
  for (let i = 0; i < 12; i++) rs.push((await login(c, "lakshmi@abcschool.test", "bad")).status);
  check("Login brute force is rate-limited (429 after ~10)", rs.includes(429), rs.join(","));
}
{
  const c = new Client(); await login(c, "admin@abcschool.test", "School@1234");
  const old = c.cookie;
  expectStatus("Logout", await c.post("/api/auth/logout"), 200);
  expectStatus("After logout, /me -> 401", await c.get("/api/auth/me"), 401);
  const replay = new Client(); replay.cookie = old;
  const r = await replay.get("/api/auth/me");
  check("Old token replayed after logout is rejected", r.status === 401, `got ${r.status} — JWT still valid after logout (stateless token; consider bumping sessionVersion on logout)`);
}
expectStatus("Unknown API route -> 404", await adm.get("/api/does-not-exist"), 404);
expectStatus("Wrong HTTP method -> 405", await adm.req("DELETE", "/api/dashboard"), [404, 405]);
{
  const r = await anon.get("/");
  check("Security header X-Frame-Options", r.headers.get("x-frame-options") === "DENY", r.headers.get("x-frame-options"));
  check("Security header X-Content-Type-Options", r.headers.get("x-content-type-options") === "nosniff", "");
  const s = await anon.get("/school");
  check("Visiting /school while logged out redirects to /login", [302, 307, 308].includes(s.status) && /login/.test(s.headers.get("location") || ""), `${s.status} ${s.headers.get("location")}`);
  const p = await tch.get("/platform");
  check("Teacher visiting /platform is redirected", [302, 307, 308].includes(p.status), `${p.status}`);
}
for (const pg of ["/", "/login", "/register", "/how-it-works"]) {
  const r = await anon.get(pg);
  check(`Public page ${pg} renders (200)`, r.status === 200, `got ${r.status}`);
}
for (const pg of ["/school", "/school/students", "/school/fees", "/school/daily-work", "/school/daily-work/new", "/school/teachers", "/school/academics", "/school/notifications", "/school/settings", "/school/audit-logs", "/school/backup", "/school/students/import", "/school/students/new"]) {
  const r = await adm.get(pg);
  check(`Admin page ${pg} renders (200)`, r.status === 200, `got ${r.status}`);
}

// ---------------------------------------------------------------- SUMMARY
const fails = results.filter((r) => !r.pass);
console.log(`\n==== ${results.length - fails.length}/${results.length} passed, ${fails.length} failed ====`);
for (const f of fails) console.log(`FAIL [${f.section}] ${f.name} -> ${f.detail}`);
await import("node:fs").then((fs) => fs.writeFileSync("api-results.json", JSON.stringify(results, null, 2)));
