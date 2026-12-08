import { z } from "zod";
import { Types } from "mongoose";
import { PlatformAdmin, SchoolClass, SchoolUser, Section, Subject, Teacher, TeacherAssignment } from "../models";
import { hashPassword, PASSWORD_RULE } from "../auth/password";
import { badRequest, conflict, forbidden, notFound } from "../http/errors";
import { escapeRegex } from "../utils/common";
import { normalizeIndianMobile } from "../utils/phone";
import { audit } from "./audit.service";
import { getCurrentYear } from "./school.service";
import type { SchoolAuthContext } from "../http/handler";

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");

export const createTeacherSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().optional(),
  employeeId: z.string().trim().max(30).optional(),
  qualification: z.string().trim().max(120).optional(),
  password: z.string().regex(PASSWORD_RULE, "Password must be at least 8 characters with a letter and a number"),
  role: z.enum(["teacher", "school_admin"]).default("teacher"),
});

export const updateTeacherSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().optional(),
  employeeId: z.string().trim().max(30).optional(),
  qualification: z.string().trim().max(120).optional(),
  isActive: z.boolean().optional(),
  password: z.string().regex(PASSWORD_RULE, "Password must be at least 8 characters with a letter and a number").optional(),
});

function phoneOrThrow(p?: string) {
  if (!p) return undefined;
  const n = normalizeIndianMobile(p);
  if (!n) throw badRequest("Enter a valid 10-digit mobile number");
  return n;
}

export async function listTeachers(auth: SchoolAuthContext, q?: string) {
  const filter: Record<string, unknown> = { schoolId: auth.schoolOid };
  if (q) filter.name = new RegExp(escapeRegex(q), "i");
  const teachers = await Teacher.find(filter).sort({ isActive: -1, name: 1 }).lean();
  const year = await getCurrentYear(auth.schoolOid).catch(() => null);
  const assignments = year
    ? await TeacherAssignment.find({ schoolId: auth.schoolOid, academicYearId: year._id, teacherId: { $in: teachers.map((t) => t._id) } }).lean()
    : [];
  const lookups = await assignmentLookups(auth.schoolOid);
  const users = await SchoolUser.find({ schoolId: auth.schoolOid, _id: { $in: teachers.map((t) => t.userId) } }).select("role lastLoginAt").lean();
  const userMap = new Map(users.map((u) => [String(u._id), u]));
  return teachers.map((t) => ({
    ...t,
    role: userMap.get(String(t.userId))?.role ?? "teacher",
    lastLoginAt: userMap.get(String(t.userId))?.lastLoginAt,
    assignments: assignments.filter((a) => String(a.teacherId) === String(t._id)).map((a) => describeAssignment(a, lookups)),
  }));
}

export async function createTeacher(auth: SchoolAuthContext, input: z.infer<typeof createTeacherSchema>) {
  const phone = phoneOrThrow(input.phone);
  const taken =
    (await SchoolUser.exists({ email: input.email }).setOptions({ crossTenant: true })) || (await PlatformAdmin.exists({ email: input.email }));
  if (taken) throw conflict("This email is already used by another account");
  const user = await SchoolUser.create({
    schoolId: auth.schoolOid,
    name: input.name,
    email: input.email,
    phone,
    passwordHash: await hashPassword(input.password),
    role: input.role,
    mustChangePassword: true,
  });
  try {
    const teacher = await Teacher.create({
      schoolId: auth.schoolOid,
      userId: user._id,
      name: input.name,
      email: input.email,
      phone,
      employeeId: input.employeeId,
      qualification: input.qualification,
    });
    audit(auth, "teacher.create", { entityType: "Teacher", entityId: teacher._id, metadata: { name: input.name, role: input.role } });
    return teacher.toObject();
  } catch (e) {
    await SchoolUser.deleteOne({ _id: user._id, schoolId: auth.schoolOid });
    throw e;
  }
}

export async function updateTeacher(auth: SchoolAuthContext, id: string, input: z.infer<typeof updateTeacherSchema>) {
  const teacher = await Teacher.findOne({ _id: id, schoolId: auth.schoolOid });
  if (!teacher) throw notFound("Teacher");
  const { password, ...rest } = input;
  const phone = rest.phone !== undefined ? phoneOrThrow(rest.phone) : undefined;
  Object.assign(teacher, { ...rest, ...(rest.phone !== undefined ? { phone } : {}) });
  await teacher.save();

  const userUpdate: Record<string, unknown> = {};
  if (rest.name) userUpdate.name = rest.name;
  if (rest.isActive !== undefined) userUpdate.isActive = rest.isActive;
  if (phone !== undefined) userUpdate.phone = phone;
  if (password) {
    userUpdate.passwordHash = await hashPassword(password);
    userUpdate.mustChangePassword = true;
  }
  if (Object.keys(userUpdate).length) {
    await SchoolUser.updateOne(
      { _id: teacher.userId, schoolId: auth.schoolOid },
      // A password reset signs the teacher out everywhere.
      { $set: userUpdate, ...(password ? { $inc: { sessionVersion: 1 } } : {}) },
    );
  }

  audit(auth, password ? "teacher.reset_password" : "teacher.update", {
    entityType: "Teacher",
    entityId: id,
    metadata: { fields: Object.keys(rest) },
  });
  return teacher.toObject();
}

/* ---------------- Teacher ↔ class/section/subject assignments ---------------- */

export const assignmentSchema = z.object({
  teacherId: objectId,
  classId: objectId,
  sectionIds: z.array(objectId).min(1, "Select at least one section"),
  /** Empty => all subjects (class teacher). */
  subjectIds: z.array(objectId).default([]),
});

export async function createAssignments(auth: SchoolAuthContext, input: z.infer<typeof assignmentSchema>) {
  const year = await getCurrentYear(auth.schoolOid);
  const schoolId = auth.schoolOid;
  const [teacher, cls, sections, subjects] = await Promise.all([
    Teacher.findOne({ _id: input.teacherId, schoolId }).lean(),
    SchoolClass.findOne({ _id: input.classId, schoolId }).lean(),
    Section.find({ schoolId, classId: input.classId, _id: { $in: input.sectionIds } }).lean(),
    input.subjectIds.length ? Subject.find({ schoolId, _id: { $in: input.subjectIds } }).lean() : Promise.resolve([]),
  ]);
  if (!teacher) throw notFound("Teacher");
  if (!cls) throw notFound("Class");
  if (sections.length !== input.sectionIds.length) throw badRequest("One or more sections do not belong to this class");
  if (subjects.length !== input.subjectIds.length) throw badRequest("One or more subjects are invalid");

  const subjectIds: Array<Types.ObjectId | null> = subjects.length ? subjects.map((s) => s._id) : [null];
  const ops = sections.flatMap((sec) =>
    subjectIds.map((subjectId) => ({
      updateOne: {
        filter: { schoolId, academicYearId: year._id, teacherId: teacher._id, sectionId: sec._id, subjectId },
        update: { $setOnInsert: { schoolId, academicYearId: year._id, teacherId: teacher._id, classId: cls._id, sectionId: sec._id, subjectId } },
        upsert: true,
      },
    })),
  );
  const res = await TeacherAssignment.bulkWrite(ops);
  audit(auth, "teacher.assign", {
    entityType: "Teacher",
    entityId: input.teacherId,
    metadata: { class: cls.name, sections: sections.map((s) => s.name), subjects: subjects.map((s) => s.name) },
  });
  return { created: res.upsertedCount };
}

export async function deleteAssignment(auth: SchoolAuthContext, id: string) {
  const a = await TeacherAssignment.findOneAndDelete({ _id: id, schoolId: auth.schoolOid }).lean();
  if (!a) throw notFound("Assignment");
  audit(auth, "teacher.unassign", { entityType: "Teacher", entityId: a.teacherId });
}

async function assignmentLookups(schoolId: Types.ObjectId) {
  const [classes, sections, subjects] = await Promise.all([
    SchoolClass.find({ schoolId }).select("name").lean(),
    Section.find({ schoolId }).select("name").lean(),
    Subject.find({ schoolId }).select("name").lean(),
  ]);
  return {
    cls: new Map(classes.map((c) => [String(c._id), c.name])),
    sec: new Map(sections.map((s) => [String(s._id), s.name])),
    sub: new Map(subjects.map((s) => [String(s._id), s.name])),
  };
}

function describeAssignment(
  a: { _id: Types.ObjectId; classId: Types.ObjectId; sectionId: Types.ObjectId; subjectId?: Types.ObjectId | null },
  l: Awaited<ReturnType<typeof assignmentLookups>>,
) {
  return {
    _id: String(a._id),
    classId: String(a.classId),
    sectionId: String(a.sectionId),
    subjectId: a.subjectId ? String(a.subjectId) : null,
    className: l.cls.get(String(a.classId)) ?? "?",
    sectionName: l.sec.get(String(a.sectionId)) ?? "?",
    subjectName: a.subjectId ? (l.sub.get(String(a.subjectId)) ?? "?") : "All subjects",
  };
}

/** Sections where this teacher is the class teacher. */
export async function getClassTeacherSections(auth: SchoolAuthContext) {
  if (!auth.teacherId) return [];
  return Section.find({ schoolId: auth.schoolOid, classTeacherId: auth.teacherId, isActive: true }).select("classId name").lean();
}

/**
 * What a teacher may post work for in the current year:
 * a list of { classId, sectionId, subjectId | null (= all subjects) }.
 * A class teacher may post every subject for their own section.
 */
export async function getTeacherScope(auth: SchoolAuthContext) {
  if (!auth.teacherId) return [];
  const year = await getCurrentYear(auth.schoolOid).catch(() => null);
  if (!year) return [];
  const [rows, own] = await Promise.all([
    TeacherAssignment.find({ schoolId: auth.schoolOid, academicYearId: year._id, teacherId: auth.teacherId }).lean(),
    getClassTeacherSections(auth),
  ]);
  return [
    ...rows.map((r) => ({ classId: String(r.classId), sectionId: String(r.sectionId), subjectId: r.subjectId ? String(r.subjectId) : null })),
    ...own.map((s) => ({ classId: String(s.classId), sectionId: String(s._id), subjectId: null })),
  ];
}

/** Teachers may add and edit students only in sections where they are the class teacher. */
export async function assertClassTeacherOf(auth: SchoolAuthContext, sectionId: string) {
  if (auth.role !== "teacher") return;
  const own = await getClassTeacherSections(auth);
  if (!own.some((s) => String(s._id) === sectionId)) throw forbidden("Only the class teacher of this section can manage its students");
}

/** Throws unless the teacher may post every subject for every section. Admins always pass. */
export async function assertTeacherCanPost(auth: SchoolAuthContext, classId: string, sectionIds: string[], subjectIds: string[]) {
  if (auth.role !== "teacher") return;
  const scope = await getTeacherScope(auth);
  for (const sec of sectionIds) {
    const rows = scope.filter((s) => s.classId === classId && s.sectionId === sec);
    if (!rows.length) throw badRequest("You are not assigned to one of the selected sections");
    const allSubjects = rows.some((r) => r.subjectId === null);
    if (!allSubjects) {
      const allowed = new Set(rows.map((r) => r.subjectId));
      const bad = subjectIds.find((s) => !allowed.has(s));
      if (bad) throw badRequest("You are not assigned to one of the selected subjects for this section");
    }
  }
}
