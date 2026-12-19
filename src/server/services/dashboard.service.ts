import { z } from "zod";
import { Types } from "mongoose";
import { AuditLog, DailyAssignment, Notification, School, SchoolClass, Section, Student, Teacher } from "../models";
import { paged, todayIn, type Pagination } from "../utils/common";
import { getTeacherScope } from "./teacher.service";
import type { SchoolAuthContext } from "../http/handler";

const objectId = z.string().regex(/^[a-f0-9]{24}$/i);
export const dashboardQuery = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  classId: objectId.optional(),
  sectionId: objectId.optional(),
  subjectId: objectId.optional(),
  days: z.coerce.number().int().refine((n) => [7, 14, 30].includes(n)).optional(),
});

export async function schoolDashboard(auth: SchoolAuthContext, f: z.infer<typeof dashboardQuery>) {
  const schoolId = auth.schoolOid;
  const school = await School.findById(schoolId).select("settings currentAcademicYearId name").lean();
  const date = f.date ?? todayIn(school?.settings?.timezone ?? "Asia/Kolkata");

  // Teachers only see numbers for their own sections.
  let sectionScope: Types.ObjectId[] | null = null;
  if (auth.role === "teacher") {
    sectionScope = [...new Set((await getTeacherScope(auth)).map((s) => s.sectionId))].map((s) => new Types.ObjectId(s));
  }

  const studentFilter: Record<string, unknown> = { schoolId, status: "active" };
  if (school?.currentAcademicYearId) studentFilter.academicYearId = school.currentAcademicYearId;
  const workFilter: Record<string, unknown> = { schoolId, date, status: "published" };
  const notifFilter: Record<string, unknown> = { schoolId, workDate: date };

  if (f.classId) {
    const cid = new Types.ObjectId(f.classId);
    studentFilter.classId = cid;
    workFilter.classId = cid;
    notifFilter.classId = cid;
  }
  if (f.sectionId) {
    const sid = new Types.ObjectId(f.sectionId);
    studentFilter.sectionId = sid;
    workFilter.sectionIds = sid;
    notifFilter.sectionId = sid;
  } else if (sectionScope) {
    studentFilter.sectionId = { $in: sectionScope };
    workFilter.sectionIds = { $in: sectionScope };
    notifFilter.sectionId = { $in: sectionScope };
  }
  if (f.subjectId) {
    workFilter["subjects.subjectId"] = new Types.ObjectId(f.subjectId);
    const ids = await DailyAssignment.find(workFilter).select("_id").lean();
    notifFilter.dailyAssignmentId = { $in: ids.map((i) => i._id) };
  }

  const [students, classes, sections, teachers, todaysWork, notifRows, drafts, recentWork, trend, perSection] = await Promise.all([
    Student.countDocuments(studentFilter),
    SchoolClass.countDocuments({ schoolId, isActive: true }),
    Section.countDocuments({ schoolId, isActive: true, ...(sectionScope ? { _id: { $in: sectionScope } } : {}) }),
    Teacher.countDocuments({ schoolId, isActive: true }),
    DailyAssignment.countDocuments(workFilter),
    Notification.aggregate<{ _id: string; n: number }>([{ $match: notifFilter }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    DailyAssignment.countDocuments({ schoolId, status: "draft", ...(auth.role === "teacher" ? { createdBy: new Types.ObjectId(auth.userId) } : {}) }),
    DailyAssignment.find({ ...workFilter, date: { $lte: date } })
      .sort({ date: -1, publishedAt: -1 })
      .limit(6)
      .select("date classId sectionIds subjects.subjectName publishedAt createdByName")
      .lean(),
    trendDays(schoolId, date, sectionScope, f.days ?? 7),
    Student.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: studentFilter }, { $group: { _id: "$sectionId", n: { $sum: 1 } } }]),
  ]);
  const byStatus = Object.fromEntries(notifRows.map((r) => [r._id, r.n]));
  const sent = (byStatus.sent ?? 0) + (byStatus.delivered ?? 0) + (byStatus.read ?? 0);

  const [clsNames, secNames, postedToday, teacherNames] = await Promise.all([
    SchoolClass.find({ schoolId }).select("name displayOrder isActive").sort({ displayOrder: 1 }).lean(),
    Section.find({ schoolId }).select("name classId classTeacherId isActive").sort({ name: 1 }).lean(),
    DailyAssignment.distinct("sectionIds", { schoolId, date, status: "published" }),
    Teacher.find({ schoolId }).select("name").lean(),
  ]);
  const cn = new Map(clsNames.map((c) => [String(c._id), c.name]));
  const sn = new Map(secNames.map((s) => [String(s._id), s.name]));
  const tn = new Map(teacherNames.map((t) => [String(t._id), t.name]));

  // Sections (in class order) that have not received any published work on this date.
  const posted = new Set(postedToday.map(String));
  const inScope = (id: Types.ObjectId) => (f.sectionId ? String(id) === f.sectionId : !sectionScope || sectionScope.some((s) => s.equals(id)));
  const studentsBySection = new Map(perSection.map((r) => [String(r._id), r.n]));
  // Every in-scope section (in class order), with whether it has published work on this date.
  const sectionBoard = clsNames
    .filter((c) => c.isActive && (!f.classId || String(c._id) === f.classId))
    .flatMap((c) =>
      secNames
        .filter((s) => s.isActive && String(s.classId) === String(c._id) && inScope(s._id))
        .map((s) => ({
          sectionId: String(s._id),
          classId: String(c._id),
          className: c.name,
          sectionName: s.name,
          classTeacherName: s.classTeacherId ? (tn.get(String(s.classTeacherId)) ?? null) : null,
          students: studentsBySection.get(String(s._id)) ?? 0,
          posted: posted.has(String(s._id)),
        })),
    );
  const missingSections = sectionBoard
    .filter((s) => !s.posted)
    .map(({ sectionId, className, sectionName, classTeacherName }) => ({ sectionId, className, sectionName, classTeacherName }));

  return {
    date,
    totals: { students, classes, sections, teachers, classTeachersAssigned: secNames.filter((s) => s.isActive && s.classTeacherId).length },
    today: {
      publishedAssignments: todaysWork,
      notificationsSent: sent,
      notificationsDelivered: (byStatus.delivered ?? 0) + (byStatus.read ?? 0),
      notificationsFailed: byStatus.failed ?? 0,
      notificationsPending: (byStatus.pending ?? 0) + (byStatus.processing ?? 0),
      notificationsSkipped: byStatus.skipped ?? 0,
    },
    drafts,
    missingSections,
    sectionBoard,
    recentWork: recentWork.map((w) => ({
      _id: w._id,
      date: w.date,
      className: cn.get(String(w.classId)),
      sectionNames: w.sectionIds.map((s) => sn.get(String(s)) ?? "?"),
      subjects: w.subjects.map((s) => s.subjectName),
      publishedAt: w.publishedAt,
      createdByName: w.createdByName,
    })),
    trend,
  };
}

async function trendDays(schoolId: Types.ObjectId, date: string, sectionScope: Types.ObjectId[] | null, n: number) {
  const end = new Date(`${date}T00:00:00Z`);
  const days = Array.from({ length: n }, (_, i) => {
    const d = new Date(end);
    d.setUTCDate(d.getUTCDate() - (n - 1 - i));
    return d.toISOString().slice(0, 10);
  });
  const rows = await Notification.aggregate<{ _id: { d: string; s: string }; n: number }>([
    { $match: { schoolId, workDate: { $gte: days[0], $lte: days[n - 1] }, ...(sectionScope ? { sectionId: { $in: sectionScope } } : {}) } },
    { $group: { _id: { d: "$workDate", s: "$status" }, n: { $sum: 1 } } },
  ]);
  return days.map((d) => {
    const r = rows.filter((x) => x._id.d === d);
    const get = (...s: string[]) => r.filter((x) => s.includes(x._id.s)).reduce((a, x) => a + x.n, 0);
    return { date: d, sent: get("sent", "delivered", "read"), failed: get("failed"), pending: get("pending", "processing") };
  });
}

export async function listAuditLogs(auth: SchoolAuthContext, p: Pagination, action?: string) {
  const filter: Record<string, unknown> = { schoolId: auth.schoolOid };
  if (action) filter.action = new RegExp(`^${action.replace(/[^a-z_.]/g, "")}`);
  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).lean(),
    AuditLog.countDocuments(filter),
  ]);
  return paged(items, total, p);
}
