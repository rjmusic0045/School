import { randomBytes } from "node:crypto";
import { z } from "zod";
import { Types } from "mongoose";
import { Notification, PlatformAdmin, School, SchoolUser, Student, Teacher, DailyAssignment, SCHOOL_STATUSES } from "../models";
import { hashPassword } from "../auth/password";
import { badRequest, conflict, notFound } from "../http/errors";
import { normalizeIndianMobile } from "../utils/phone";
import { escapeRegex, paged, type Pagination } from "../utils/common";
import { audit } from "./audit.service";
import type { AuthContext } from "../http/handler";

const X = { crossTenant: true }; // platform-wide queries opt out of tenant guard explicitly

export async function platformStats() {
  const [schools, byStatus, students, teachers, notifications, notifByStatus, assignments] = await Promise.all([
    School.countDocuments(),
    School.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    Student.countDocuments({ status: "active" }).setOptions(X),
    Teacher.countDocuments({ isActive: true }).setOptions(X),
    Notification.countDocuments({}).setOptions(X),
    Notification.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]).option(X),
    DailyAssignment.countDocuments({ status: "published" }).setOptions(X),
  ]);
  const toMap = (rows: Array<{ _id: string; n: number }>) => Object.fromEntries(rows.map((r) => [r._id, r.n]));
  return { schools, schoolsByStatus: toMap(byStatus), students, teachers, notifications, notificationsByStatus: toMap(notifByStatus), publishedAssignments: assignments };
}

export const listSchoolsQuery = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(SCHOOL_STATUSES).optional(),
});

export async function listSchools(f: z.infer<typeof listSchoolsQuery>, p: Pagination) {
  const filter: Record<string, unknown> = {};
  if (f.status) filter.status = f.status;
  if (f.q) {
    const rx = new RegExp(escapeRegex(f.q), "i");
    filter.$or = [{ name: rx }, { code: rx }, { email: rx }, { "address.city": rx }];
  }
  const [items, total] = await Promise.all([
    School.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).lean(),
    School.countDocuments(filter),
  ]);
  const ids = items.map((s) => s._id);
  const [studentCounts, teacherCounts] = await Promise.all([
    Student.aggregate([{ $match: { schoolId: { $in: ids }, status: "active" } }, { $group: { _id: "$schoolId", n: { $sum: 1 } } }]).option(X),
    Teacher.aggregate([{ $match: { schoolId: { $in: ids }, isActive: true } }, { $group: { _id: "$schoolId", n: { $sum: 1 } } }]).option(X),
  ]);
  const sc = new Map(studentCounts.map((r) => [String(r._id), r.n]));
  const tc = new Map(teacherCounts.map((r) => [String(r._id), r.n]));
  return paged(
    items.map((s) => ({ ...s, students: sc.get(String(s._id)) ?? 0, teachers: tc.get(String(s._id)) ?? 0 })),
    total,
    p,
  );
}

export async function getSchoolForPlatform(id: string) {
  const school = await School.findById(id).lean();
  if (!school) throw notFound("School");
  const schoolId = new Types.ObjectId(id);
  const [admins, students, teachers, notifications] = await Promise.all([
    SchoolUser.find({ schoolId, role: "school_admin" }).select("name email isActive lastLoginAt mustChangePassword").lean(),
    Student.countDocuments({ schoolId, status: "active" }),
    Teacher.countDocuments({ schoolId, isActive: true }),
    Notification.countDocuments({ schoolId }),
  ]);
  return { ...school, admins, students, teachers, notifications };
}

export const setStatusSchema = z.object({
  status: z.enum(["active", "rejected", "suspended", "deactivated"]),
  reason: z.string().trim().max(300).optional(),
});

const ACTION: Record<string, string> = { suspended: "suspend", deactivated: "deactivate", rejected: "reject" };

export async function setSchoolStatus(auth: AuthContext, id: string, input: z.infer<typeof setStatusSchema>, ip: string) {
  const school = await School.findById(id);
  if (!school) throw notFound("School");
  const prev = school.status;
  if (input.status === "rejected") {
    if (prev !== "pending") throw badRequest("Only pending registrations can be rejected");
    if (!input.reason) throw badRequest("Give a reason for rejecting this registration");
  }
  school.status = input.status;
  school.statusReason = input.reason;
  if (input.status === "active" && !school.approvedAt) {
    school.approvedAt = new Date();
    school.approvedBy = new Types.ObjectId(auth.userId);
  }
  await school.save();
  audit(auth, `school.${input.status === "active" ? (prev === "pending" ? "approve" : "activate") : ACTION[input.status]}`, {
    schoolId: id,
    entityType: "School",
    entityId: id,
    metadata: { from: prev, to: input.status, reason: input.reason },
    ip,
  });
  return school.toObject();
}

export const createAdminSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().optional(),
});

/** Readable temp password that always satisfies PASSWORD_RULE, e.g. "Kite-4827-mopa". */
function tempPassword() {
  const letters = "abcdefghjkmnpqrstuvwxyz";
  const pick = (n: number) => Array.from(randomBytes(n), (b) => letters[b % letters.length]).join("");
  const digits = String(randomBytes(2).readUInt16BE() % 9000 + 1000);
  const first = pick(4);
  return `${first[0].toUpperCase()}${first.slice(1)}-${digits}-${pick(4)}`;
}

/**
 * Super admin creates a school admin for an approved school. Returns a one-time
 * temporary password; the admin must change it at first sign-in.
 */
export async function createSchoolAdmin(auth: AuthContext, schoolId: string, input: z.infer<typeof createAdminSchema>, ip: string) {
  const school = await School.findById(schoolId).select("name status").lean();
  if (!school) throw notFound("School");
  if (school.status !== "active") throw badRequest("Approve the school before adding its admin");
  const phone = input.phone ? normalizeIndianMobile(input.phone) : undefined;
  if (input.phone && !phone) throw badRequest("Enter a valid 10-digit mobile number");
  const taken =
    (await SchoolUser.exists({ email: input.email }).setOptions({ crossTenant: true })) || (await PlatformAdmin.exists({ email: input.email }));
  if (taken) throw conflict("This email is already used by another account");

  const password = tempPassword();
  const user = await SchoolUser.create({
    schoolId: school._id,
    name: input.name,
    email: input.email,
    phone: phone ?? undefined,
    passwordHash: await hashPassword(password),
    role: "school_admin",
    mustChangePassword: true,
  });
  audit(auth, "school.admin_create", { schoolId, entityType: "SchoolUser", entityId: user._id, metadata: { name: input.name, email: input.email }, ip });
  return { _id: String(user._id), name: user.name, email: user.email, tempPassword: password };
}

/** Issues a new temporary password for an existing school admin. */
export async function resetSchoolAdminPassword(auth: AuthContext, schoolId: string, userId: string, ip: string) {
  const password = tempPassword();
  const res = await SchoolUser.updateOne(
    { _id: userId, schoolId: new Types.ObjectId(schoolId), role: "school_admin" },
    { $set: { passwordHash: await hashPassword(password), mustChangePassword: true }, $inc: { sessionVersion: 1 } },
  );
  if (!res.matchedCount) throw notFound("School admin");
  audit(auth, "school.admin_reset_password", { schoolId, entityType: "SchoolUser", entityId: userId, ip });
  return { tempPassword: password };
}
