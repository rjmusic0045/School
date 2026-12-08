import { z } from "zod";
import { Types, type PipelineStage } from "mongoose";
import { FEE_KINDS, PAYMENT_METHODS, School, SchoolClass, Section, Student, StudentFee } from "../models";
import { badRequest, conflict, notFound } from "../http/errors";
import { escapeRegex, paged, todayIn, type Pagination } from "../utils/common";
import { audit } from "./audit.service";
import { getCurrentYear } from "./school.service";
import type { SchoolAuthContext } from "../http/handler";

const MAX_AMOUNT = 10_000_000;
const rupees = z.number().int("Enter whole rupees").min(0).max(MAX_AMOUNT);
const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");

type FeeItem = { kind: (typeof FEE_KINDS)[number]; name: string; amount: number };
const sum = (items: Array<{ amount: number }>) => items.reduce((n, i) => n + i.amount, 0);

export const feePlanSchema = z
  .object({
    items: z.array(z.object({ kind: z.enum(FEE_KINDS), name: z.string().trim().min(1, "Enter a name").max(60), amount: rupees })).max(40),
    discount: rupees.default(0),
  })
  .superRefine((v, ctx) => {
    const seen = new Set<string>();
    for (const i of v.items) {
      const key = `${i.kind}:${i.name.toLowerCase()}`;
      if (seen.has(key)) ctx.addIssue({ code: "custom", message: `"${i.name}" is added twice` });
      seen.add(key);
    }
    if (v.discount > sum(v.items)) ctx.addIssue({ code: "custom", message: "Discount cannot be more than the total fee" });
  });
export type FeePlan = z.infer<typeof feePlanSchema>;

export const paymentSchema = z.object({
  amount: rupees.min(1, "Enter the amount received"),
  date: z.iso.date("Enter a valid date"),
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().trim().max(60).optional(),
  note: z.string().trim().max(200).optional(),
});

export const cancelPaymentSchema = z.object({ reason: z.string().trim().min(3, "Enter a reason").max(200) });

export const FEE_STATUSES = ["paid", "partial", "unpaid", "not_set"] as const;
export const listFeesQuery = z.object({
  q: z.string().trim().max(80).optional(),
  classId: objectId.optional(),
  sectionId: objectId.optional(),
  status: z.enum([...FEE_STATUSES, "pending"]).optional(),
});

function feeStatus(total: number, paid: number): (typeof FEE_STATUSES)[number] {
  if (total === 0) return "not_set";
  if (paid >= total) return "paid";
  return paid > 0 ? "partial" : "unpaid";
}

async function findStudent(auth: SchoolAuthContext, id: string) {
  const s = await Student.findOne({ _id: id, schoolId: auth.schoolOid }).select("name admissionNo academicYearId").lean();
  if (!s) throw notFound("Student");
  return s;
}
const accountKey = (auth: SchoolAuthContext, s: { _id: Types.ObjectId; academicYearId: Types.ObjectId }) => ({
  schoolId: auth.schoolOid,
  studentId: s._id,
  academicYearId: s.academicYearId,
});

/** Called while adding a student. Teachers may pick activities, but only admins set amounts. */
export async function createFeeAccount(auth: SchoolAuthContext, student: { _id: Types.ObjectId; academicYearId: Types.ObjectId }, plan: FeePlan) {
  const isAdmin = auth.role === "school_admin";
  const items: FeeItem[] = isAdmin ? plan.items : plan.items.filter((i) => i.kind === "activity").map((i) => ({ ...i, amount: 0 }));
  const discount = isAdmin ? plan.discount : 0;
  if (!items.length) return;
  await StudentFee.create({ ...accountKey(auth, student), items, discount, total: sum(items) - discount });
}

/** Names only, so it is safe to show to teachers. */
export async function getActivityNames(auth: SchoolAuthContext, student: { _id: Types.ObjectId; academicYearId: Types.ObjectId }): Promise<string[]> {
  const account = await StudentFee.findOne(accountKey(auth, student)).select("items").lean();
  return (account?.items ?? []).filter((i) => i.kind === "activity").map((i) => i.name);
}

export async function getStudentFees(auth: SchoolAuthContext, studentId: string) {
  const student = await findStudent(auth, studentId);
  const [account, school] = await Promise.all([
    StudentFee.findOne(accountKey(auth, student)).lean(),
    School.findById(auth.schoolOid).select("settings.timezone").lean(),
  ]);
  const total = account?.total ?? 0;
  const paid = account?.paid ?? 0;
  return {
    items: account?.items ?? [],
    discount: account?.discount ?? 0,
    total,
    paid,
    pending: total - paid,
    status: feeStatus(total, paid),
    today: todayIn(school?.settings?.timezone ?? "Asia/Kolkata"),
    payments: [...(account?.payments ?? [])].sort((a, b) => b.date.localeCompare(a.date) || b.recordedAt.getTime() - a.recordedAt.getTime()),
  };
}

export async function setStudentFees(auth: SchoolAuthContext, studentId: string, plan: FeePlan) {
  const student = await findStudent(auth, studentId);
  const key = accountKey(auth, student);
  const total = sum(plan.items) - plan.discount;
  await StudentFee.updateOne(key, { $setOnInsert: key }, { upsert: true });
  // The `paid` condition keeps this safe against a payment recorded at the same moment.
  const res = await StudentFee.updateOne({ ...key, paid: { $lte: total } }, { $set: { items: plan.items, discount: plan.discount, total } });
  if (!res.matchedCount) throw conflict("The total fee cannot be less than the amount already paid");
  audit(auth, "fee.update", { entityType: "Student", entityId: student._id, metadata: { name: student.name, admissionNo: student.admissionNo, total, discount: plan.discount } });
  return getStudentFees(auth, studentId);
}

export async function addPayment(auth: SchoolAuthContext, studentId: string, input: z.infer<typeof paymentSchema>) {
  const student = await findStudent(auth, studentId);
  const school = await School.findById(auth.schoolOid).select("settings.timezone").lean();
  if (input.date > todayIn(school?.settings?.timezone ?? "Asia/Kolkata")) throw badRequest("Payment date cannot be in the future");
  const payment = { ...input, _id: new Types.ObjectId(), recordedBy: new Types.ObjectId(auth.userId), recordedByName: auth.name, recordedAt: new Date() };
  // One conditional write: two people recording at once can never exceed the total.
  const res = await StudentFee.updateOne(
    { ...accountKey(auth, student), $expr: { $lte: [{ $add: ["$paid", input.amount] }, "$total"] } },
    { $push: { payments: payment }, $inc: { paid: input.amount } },
  );
  if (!res.matchedCount) throw conflict("This is more than the pending fee. Refresh to see the latest amount");
  audit(auth, "fee.payment", { entityType: "Student", entityId: student._id, metadata: { name: student.name, admissionNo: student.admissionNo, amount: input.amount, method: input.method, date: input.date } });
  return getStudentFees(auth, studentId);
}

export async function cancelPayment(auth: SchoolAuthContext, studentId: string, paymentId: string, reason: string) {
  const student = await findStudent(auth, studentId);
  const key = accountKey(auth, student);
  const account = await StudentFee.findOne(key).select("payments").lean();
  const payment = account?.payments.find((p) => String(p._id) === paymentId);
  if (!payment) throw notFound("Payment");
  const res = await StudentFee.updateOne(
    { ...key, payments: { $elemMatch: { _id: payment._id, cancelledAt: null } } },
    {
      $set: { "payments.$.cancelledAt": new Date(), "payments.$.cancelledByName": auth.name, "payments.$.cancelReason": reason },
      $inc: { paid: -payment.amount },
    },
  );
  if (!res.matchedCount) throw conflict("This payment is already cancelled");
  audit(auth, "fee.payment_cancel", { entityType: "Student", entityId: student._id, metadata: { name: student.name, admissionNo: student.admissionNo, amount: payment.amount, reason } });
  return getStudentFees(auth, studentId);
}

/** Every student of the current year with their fee position, plus totals for the class/search filter. */
export async function listFees(auth: SchoolAuthContext, f: z.infer<typeof listFeesQuery>, p: Pagination) {
  const year = await getCurrentYear(auth.schoolOid);
  const match: Record<string, unknown> = { schoolId: auth.schoolOid, academicYearId: year._id };
  if (f.classId) match.classId = new Types.ObjectId(f.classId);
  if (f.sectionId) match.sectionId = new Types.ObjectId(f.sectionId);
  if (f.q) {
    const rx = new RegExp(escapeRegex(f.q), "i");
    match.$or = [{ name: rx }, { admissionNo: rx }];
  }
  const byStatus: Record<string, Record<string, unknown>> = {
    paid: { total: { $gt: 0 }, pending: 0 },
    partial: { paid: { $gt: 0 }, pending: { $gt: 0 } },
    unpaid: { paid: 0, pending: { $gt: 0 } },
    pending: { pending: { $gt: 0 } },
    not_set: { total: 0 },
  };
  const statusMatch: PipelineStage.Match = { $match: f.status ? byStatus[f.status] : {} };

  type Row = { _id: Types.ObjectId; name: string; admissionNo: string; rollNo?: string; classId: Types.ObjectId; sectionId: Types.ObjectId; status: string; total: number; paid: number; pending: number; activities: string[] };
  const [[res], classes, sections] = await Promise.all([
    Student.aggregate<{ rows: Row[]; count: Array<{ n: number }>; summary: Array<{ total: number; paid: number; pending: number; studentsPending: number }> }>([
      { $match: match },
      {
        $lookup: {
          from: StudentFee.collection.name,
          let: { sid: "$_id" },
          pipeline: [
            { $match: { $expr: { $and: [{ $eq: ["$schoolId", auth.schoolOid] }, { $eq: ["$studentId", "$$sid"] }, { $eq: ["$academicYearId", year._id] }] } } },
            { $project: { total: 1, paid: 1, items: 1 } },
          ],
          as: "fee",
        },
      },
      { $set: { fee: { $first: "$fee" } } },
      {
        $project: {
          name: 1,
          admissionNo: 1,
          rollNo: 1,
          classId: 1,
          sectionId: 1,
          status: 1,
          total: { $ifNull: ["$fee.total", 0] },
          paid: { $ifNull: ["$fee.paid", 0] },
          pending: { $subtract: [{ $ifNull: ["$fee.total", 0] }, { $ifNull: ["$fee.paid", 0] }] },
          activities: { $map: { input: { $filter: { input: { $ifNull: ["$fee.items", []] }, cond: { $eq: ["$$this.kind", "activity"] } } }, in: "$$this.name" } },
        },
      },
      {
        $facet: {
          rows: [statusMatch, { $sort: { classId: 1, sectionId: 1, name: 1, _id: 1 } }, { $skip: p.skip }, { $limit: p.limit }],
          count: [statusMatch, { $count: "n" }],
          summary: [
            { $group: { _id: null, total: { $sum: "$total" }, paid: { $sum: "$paid" }, pending: { $sum: "$pending" }, studentsPending: { $sum: { $cond: [{ $gt: ["$pending", 0] }, 1, 0] } } } },
            { $project: { _id: 0 } },
          ],
        },
      },
    ]),
    SchoolClass.find({ schoolId: auth.schoolOid }).select("name").lean(),
    Section.find({ schoolId: auth.schoolOid }).select("name").lean(),
  ]);
  const clsName = new Map(classes.map((c) => [String(c._id), c.name]));
  const secName = new Map(sections.map((s) => [String(s._id), s.name]));
  return {
    ...paged(
      res.rows.map((r) => ({ ...r, className: clsName.get(String(r.classId)), sectionName: secName.get(String(r.sectionId)), feeStatus: feeStatus(r.total, r.paid) })),
      res.count[0]?.n ?? 0,
      p,
    ),
    summary: res.summary[0] ?? { total: 0, paid: 0, pending: 0, studentsPending: 0 },
  };
}
