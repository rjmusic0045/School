import { Schema } from "mongoose";
import { defineModel, ObjectId } from "./_define";
import { tenantPlugin } from "../plugins/tenant";

export const FEE_KINDS = ["school", "activity"] as const;
export const PAYMENT_METHODS = ["cash", "upi", "card", "bank_transfer", "cheque"] as const;

const FeeItemSchema = new Schema(
  {
    /** "activity" = optional extra the student opted for (dance, swimming…). */
    kind: { type: String, enum: FEE_KINDS, required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

/** Payments are never edited or removed; a mistake is cancelled so the history stays complete. */
const FeePaymentSchema = new Schema({
  amount: { type: Number, required: true, min: 1 },
  /** Calendar date the money was received, "YYYY-MM-DD". */
  date: { type: String, required: true },
  method: { type: String, enum: PAYMENT_METHODS, required: true },
  reference: { type: String, trim: true, maxlength: 60 },
  note: { type: String, trim: true, maxlength: 200 },
  recordedBy: { type: ObjectId, ref: "SchoolUser" },
  recordedByName: String,
  recordedAt: { type: Date, required: true },
  cancelledAt: Date,
  cancelledByName: String,
  cancelReason: { type: String, trim: true, maxlength: 200 },
});

/**
 * One fee account per student per academic year. Amounts are whole rupees.
 * Payments are embedded so that recording one and updating `paid` is a single
 * atomic write. `total` (items - discount) and `paid` are kept for filtering.
 */
const StudentFeeSchema = new Schema(
  {
    schoolId: { type: ObjectId, ref: "School", required: true },
    studentId: { type: ObjectId, ref: "Student", required: true },
    academicYearId: { type: ObjectId, ref: "AcademicYear", required: true },
    items: { type: [FeeItemSchema], default: [] },
    discount: { type: Number, default: 0, min: 0 },
    total: { type: Number, default: 0, min: 0 },
    paid: { type: Number, default: 0, min: 0 },
    payments: { type: [FeePaymentSchema], default: [] },
  },
  { timestamps: true },
);
StudentFeeSchema.index({ schoolId: 1, studentId: 1, academicYearId: 1 }, { unique: true });
StudentFeeSchema.plugin(tenantPlugin);

export const StudentFee = defineModel("StudentFee", StudentFeeSchema);
