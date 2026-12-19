import { z } from "zod";
import { Types } from "mongoose";
import {
  CHANNELS,
  DailyAssignment,
  Guardian,
  Notification,
  NotificationPreference,
  School,
  SchoolClass,
  Section,
  Student,
  Subject,
  WORK_TYPES,
} from "../models";
import { badRequest, conflict, forbidden, notFound } from "../http/errors";
import { formatDisplayDate, paged, todayIn, type Pagination } from "../utils/common";
import { maskPhone } from "../utils/phone";
import { render, resolveTemplate, workVars } from "../notifications/template";
import { queueAssignmentNotifications } from "../notifications/dispatcher";
import { audit } from "./audit.service";
import { getCurrentYear } from "./school.service";
import { assertTeacherCanPost, getTeacherScope } from "./teacher.service";
import type { SchoolAuthContext } from "../http/handler";

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");
const attachment = z.object({
  key: z.string().max(200),
  name: z.string().max(200),
  size: z.number().int().positive(),
  mimeType: z.string().max(120),
});

export const dailyWorkSchema = z.object({
  date: z.iso.date("Select a valid date"),
  classId: objectId,
  sectionIds: z.array(objectId).min(1, "Select at least one section"),
  title: z.string().trim().max(120).optional(),
  subjects: z
    .array(
      z.object({
        subjectId: objectId,
        workType: z.enum(WORK_TYPES).default("homework"),
        description: z.string().trim().min(2, "Enter the work description").max(1000),
        attachments: z.array(attachment).max(5).default([]),
      }),
    )
    .min(1, "Add at least one subject"),
  attachments: z.array(attachment).max(5).default([]),
  channels: z.array(z.enum(CHANNELS)).default(["sms"]),
});
export type DailyWorkInput = z.infer<typeof dailyWorkSchema>;

export const listDailyWorkQuery = z.object({
  date: z.iso.date().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  classId: objectId.optional(),
  sectionId: objectId.optional(),
  subjectId: objectId.optional(),
  status: z.enum(["draft", "published"]).optional(),
  mine: z.enum(["true", "false"]).optional(),
});

/** Validates references and returns the normalised document fields. */
async function prepare(auth: SchoolAuthContext, input: DailyWorkInput) {
  const schoolId = auth.schoolOid;
  const [cls, sections, subjects] = await Promise.all([
    SchoolClass.findOne({ _id: input.classId, schoolId }).lean(),
    Section.find({ schoolId, classId: input.classId, _id: { $in: input.sectionIds } }).lean(),
    Subject.find({ schoolId, _id: { $in: input.subjects.map((s) => s.subjectId) } }).lean(),
  ]);
  if (!cls) throw badRequest("Class not found");
  if (sections.length !== new Set(input.sectionIds).size) throw badRequest("One or more sections do not belong to this class");
  const subjectMap = new Map(subjects.map((s) => [String(s._id), s]));
  for (const s of input.subjects) if (!subjectMap.has(s.subjectId)) throw badRequest("One or more subjects are invalid");

  // Attachments must be files uploaded by this school.
  const allFiles = [...input.attachments, ...input.subjects.flatMap((s) => s.attachments)];
  if (allFiles.some((f) => !f.key.startsWith(`${auth.schoolId}/`) || f.key.includes(".."))) throw forbidden("Invalid attachment");

  await assertTeacherCanPost(auth, input.classId, input.sectionIds, input.subjects.map((s) => s.subjectId));

  const school = await School.findById(schoolId).select("settings").lean();
  const enabled = CHANNELS.filter((c) => school?.settings?.[c]?.enabled);
  const channels = input.channels.filter((c) => enabled.includes(c));

  return {
    date: input.date,
    classId: cls._id,
    sectionIds: [...new Set(input.sectionIds)].map((id) => new Types.ObjectId(id)),
    title: input.title,
    subjects: input.subjects.map((s) => ({
      subjectId: new Types.ObjectId(s.subjectId),
      subjectName: subjectMap.get(s.subjectId)!.name,
      workType: s.workType,
      description: s.description,
      attachments: s.attachments,
    })),
    attachments: input.attachments,
    channels: channels.length ? channels : enabled.slice(0, 1),
  };
}

export async function createDailyWork(auth: SchoolAuthContext, input: DailyWorkInput, ip: string, publish = false) {
  const year = await getCurrentYear(auth.schoolOid);
  const fields = await prepare(auth, input);
  const doc = await DailyAssignment.create({
    ...fields,
    schoolId: auth.schoolOid,
    academicYearId: year._id,
    status: "draft",
    createdBy: new Types.ObjectId(auth.userId),
    createdByName: auth.name,
  });
  audit(auth, "assignment.create", { entityType: "DailyAssignment", entityId: doc._id, metadata: { date: input.date }, ip });
  if (publish) return publishDailyWork(auth, String(doc._id), ip);
  return { assignment: doc.toObject(), queue: null };
}

async function loadEditable(auth: SchoolAuthContext, id: string) {
  const doc = await DailyAssignment.findOne({ _id: id, schoolId: auth.schoolOid });
  if (!doc) throw notFound("Daily work");
  if (auth.role === "teacher" && String(doc.createdBy) !== auth.userId) throw forbidden("You can only change work you created");
  return doc;
}

export async function updateDailyWork(auth: SchoolAuthContext, id: string, input: DailyWorkInput, ip: string) {
  const doc = await loadEditable(auth, id);
  if (doc.status !== "draft") throw conflict("Published work cannot be edited. Create a new entry instead.");
  const fields = await prepare(auth, input);
  doc.set({ ...fields, updatedBy: new Types.ObjectId(auth.userId) });
  await doc.save();
  audit(auth, "assignment.update", { entityType: "DailyAssignment", entityId: id, ip });
  return doc.toObject();
}

export async function deleteDailyWork(auth: SchoolAuthContext, id: string, ip: string) {
  const doc = await loadEditable(auth, id);
  if (doc.status !== "draft") throw conflict("Published work cannot be deleted because messages were sent to parents");
  await DailyAssignment.deleteOne({ _id: doc._id, schoolId: auth.schoolOid });
  audit(auth, "assignment.delete", { entityType: "DailyAssignment", entityId: id, metadata: { date: doc.date }, ip });
}

/**
 * Publish & send. The draft -> published transition is a single conditional
 * update, so double-clicks or two admins publishing simultaneously can only
 * succeed once; the notification dedupe index is a second safety net.
 */
export async function publishDailyWork(auth: SchoolAuthContext, id: string, ip: string) {
  const current = await loadEditable(auth, id);
  // Re-check permissions against the current content.
  await assertTeacherCanPost(auth, String(current.classId), current.sectionIds.map(String), current.subjects.map((s) => String(s.subjectId)));

  const published = await DailyAssignment.findOneAndUpdate(
    { _id: current._id, schoolId: auth.schoolOid, status: "draft" },
    { $set: { status: "published", publishedAt: new Date(), publishedBy: new Types.ObjectId(auth.userId) } },
    { returnDocument: "after" },
  ).lean();
  if (!published) throw conflict("This work has already been published");

  const queue = await queueAssignmentNotifications(published._id, auth.schoolOid);
  audit(auth, "assignment.publish", { entityType: "DailyAssignment", entityId: id, metadata: { date: published.date, ...queue }, ip });
  return { assignment: published, queue };
}

async function lookups(schoolId: Types.ObjectId) {
  const [classes, sections] = await Promise.all([
    SchoolClass.find({ schoolId }).select("name").lean(),
    Section.find({ schoolId }).select("name classId").lean(),
  ]);
  return {
    cls: new Map(classes.map((c) => [String(c._id), c.name])),
    sec: new Map(sections.map((s) => [String(s._id), s.name])),
  };
}

export async function summaries(schoolId: Types.ObjectId, ids: Types.ObjectId[]) {
  if (!ids.length) return new Map<string, Record<string, number>>();
  const rows = await Notification.aggregate<{ _id: { a: Types.ObjectId; s: string }; n: number }>([
    { $match: { schoolId, dailyAssignmentId: { $in: ids } } },
    { $group: { _id: { a: "$dailyAssignmentId", s: "$status" }, n: { $sum: 1 } } },
  ]);
  const map = new Map<string, Record<string, number>>();
  for (const r of rows) {
    const k = String(r._id.a);
    const m = map.get(k) ?? {};
    m[r._id.s] = r.n;
    map.set(k, m);
  }
  return map;
}

async function teacherVisibilityFilter(auth: SchoolAuthContext): Promise<Record<string, unknown>> {
  if (auth.role !== "teacher") return {};
  const scope = await getTeacherScope(auth);
  const sections = [...new Set(scope.map((s) => s.sectionId))].map((s) => new Types.ObjectId(s));
  // Teachers see their own work plus anything published for their sections.
  return { $or: [{ createdBy: new Types.ObjectId(auth.userId) }, { status: "published", sectionIds: { $in: sections } }] };
}

export async function listDailyWork(auth: SchoolAuthContext, f: z.infer<typeof listDailyWorkQuery>, p: Pagination) {
  const filter: Record<string, unknown> = { schoolId: auth.schoolOid, ...(await teacherVisibilityFilter(auth)) };
  if (f.date) filter.date = f.date;
  else if (f.from || f.to) filter.date = { ...(f.from ? { $gte: f.from } : {}), ...(f.to ? { $lte: f.to } : {}) };
  if (f.classId) filter.classId = new Types.ObjectId(f.classId);
  if (f.sectionId) filter.sectionIds = new Types.ObjectId(f.sectionId);
  if (f.subjectId) filter["subjects.subjectId"] = new Types.ObjectId(f.subjectId);
  if (f.status) filter.status = f.status;
  if (f.mine === "true") filter.createdBy = new Types.ObjectId(auth.userId);

  const [items, total, l] = await Promise.all([
    DailyAssignment.find(filter).sort({ date: -1, createdAt: -1 }).skip(p.skip).limit(p.limit).lean(),
    DailyAssignment.countDocuments(filter),
    lookups(auth.schoolOid),
  ]);
  const sums = await summaries(auth.schoolOid, items.map((i) => i._id));
  return paged(
    items.map((a) => ({
      ...a,
      className: l.cls.get(String(a.classId)),
      sectionNames: a.sectionIds.map((s) => l.sec.get(String(s)) ?? "?"),
      notificationSummary: sums.get(String(a._id)) ?? {},
    })),
    total,
    p,
  );
}

/** Per-day counts for the history calendar. month = "YYYY-MM". */
export async function calendar(auth: SchoolAuthContext, month: string, classId?: string, sectionId?: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw badRequest("month must be YYYY-MM");
  const match: Record<string, unknown> = {
    schoolId: auth.schoolOid,
    date: { $gte: `${month}-01`, $lte: `${month}-31` },
    ...(await teacherVisibilityFilter(auth)),
  };
  if (classId) match.classId = new Types.ObjectId(classId);
  if (sectionId) match.sectionIds = new Types.ObjectId(sectionId);
  const rows = await DailyAssignment.aggregate<{ _id: { d: string; s: string }; n: number }>([
    { $match: match },
    { $group: { _id: { d: "$date", s: "$status" }, n: { $sum: 1 } } },
  ]);
  const days: Record<string, { published: number; draft: number }> = {};
  for (const r of rows) {
    days[r._id.d] ??= { published: 0, draft: 0 };
    days[r._id.d][r._id.s as "published" | "draft"] = r.n;
  }
  return days;
}

export async function getDailyWork(auth: SchoolAuthContext, id: string) {
  const a = await DailyAssignment.findOne({ _id: id, schoolId: auth.schoolOid, ...(await teacherVisibilityFilter(auth)) }).lean();
  if (!a) throw notFound("Daily work");
  const l = await lookups(auth.schoolOid);
  const sums = await summaries(auth.schoolOid, [a._id]);
  return {
    ...a,
    className: l.cls.get(String(a.classId)),
    sectionNames: a.sectionIds.map((s) => l.sec.get(String(s)) ?? "?"),
    notificationSummary: sums.get(String(a._id)) ?? {},
    canEdit: a.status === "draft" && (auth.role === "school_admin" || String(a.createdBy) === auth.userId),
  };
}

/** Delivery status for every notification of an assignment (one row per message). */
export async function assignmentNotifications(auth: SchoolAuthContext, id: string, status?: string) {
  const a = await DailyAssignment.findOne({ _id: id, schoolId: auth.schoolOid, ...(await teacherVisibilityFilter(auth)) }).select("_id").lean();
  if (!a) throw notFound("Daily work");
  const filter: Record<string, unknown> = { schoolId: auth.schoolOid, dailyAssignmentId: a._id };
  if (status === "sent") filter.status = { $in: ["sent", "delivered", "read"] };
  else if (status) filter.status = status;
  const rows = await Notification.find(filter)
    .select("studentId studentName guardianName sectionName channel recipient status skipReason failureReason attempts sentAt deliveredAt updatedAt")
    .sort({ sectionName: 1, studentName: 1 })
    .limit(5000)
    .lean();
  return rows.map((r) => ({ ...r, recipient: maskPhone(r.recipient) }));
}

/** Renders the exact parent message(s) and recipient counts without saving anything. */
export async function previewDailyWork(auth: SchoolAuthContext, input: DailyWorkInput) {
  const fields = await prepare(auth, input);
  const school = await School.findById(auth.schoolOid).select("name settings").lean();
  const cls = await SchoolClass.findOne({ _id: fields.classId, schoolId: auth.schoolOid }).select("name").lean();
  const sections = await Section.find({ schoolId: auth.schoolOid, _id: { $in: fields.sectionIds } }).select("name").lean();
  const year = await getCurrentYear(auth.schoolOid);
  const hasAttachments = fields.attachments.length + fields.subjects.reduce((n, s) => n + s.attachments.length, 0) > 0;
  const wv = workVars(fields.subjects, hasAttachments ? ["<attachment link>"] : []);
  const vars = {
    ...wv,
    className: cls?.name ?? "",
    sectionName: sections.map((s) => s.name).join(", "),
    date: formatDisplayDate(fields.date),
    schoolName: school?.settings?.messageSignature || school?.name || "",
    studentName: "<student>",
    parentName: "Parent",
  };
  const messages: Record<string, string> = {};
  for (const ch of fields.channels) messages[ch] = render((await resolveTemplate(auth.schoolOid, ch)).body, vars);

  const students = await Student.find({
    schoolId: auth.schoolOid,
    academicYearId: year._id,
    classId: fields.classId,
    sectionId: { $in: fields.sectionIds },
    status: "active",
  })
    .select("_id")
    .lean();
  const guardians = await Guardian.find({ schoolId: auth.schoolOid, studentId: { $in: students.map((s) => s._id) } }).select("_id").lean();
  const consenting = await NotificationPreference.countDocuments({
    schoolId: auth.schoolOid,
    guardianId: { $in: guardians.map((g) => g._id) },
    consentStatus: "granted",
  });
  return {
    messages,
    channels: fields.channels,
    students: students.length,
    guardians: guardians.length,
    consentingGuardians: consenting,
    smsSegments: messages.sms ? smsSegments(messages.sms) : 0,
  };
}

function smsSegments(text: string) {
  const unicode = /[^\x00-\x7F]/.test(text);
  const single = unicode ? 70 : 160;
  const multi = unicode ? 67 : 153;
  return text.length <= single ? 1 : Math.ceil(text.length / multi);
}

export function today(tz?: string) {
  return todayIn(tz);
}
