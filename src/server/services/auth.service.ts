import { z } from "zod";
import { Types } from "mongoose";
import { PlatformAdmin, School, SchoolUser } from "../models";
import { hashPassword, verifyPassword, dummyHash, PASSWORD_RULE } from "../auth/password";
import { signSession, type SessionClaims } from "../auth/jwt";
import { badRequest, conflict, forbidden, unauthorized } from "../http/errors";
import { normalizeIndianMobile } from "../utils/phone";
import { slugify } from "../utils/common";
import { audit } from "./audit.service";
import type { AuthContext } from "../http/handler";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
});


export async function login(input: z.infer<typeof loginSchema>, ip: string) {
  const admin = await PlatformAdmin.findOne({ email: input.email }).select("+passwordHash").lean();
  if (admin) {
    if (!(await verifyPassword(input.password, admin.passwordHash)) || !admin.isActive) throw unauthorized("Invalid email or password");
    await PlatformAdmin.updateOne({ _id: admin._id }, { lastLoginAt: new Date() });
    const claims: SessionClaims = { sub: String(admin._id), role: "super_admin", name: admin.name, ver: admin.sessionVersion ?? 0 };
    audit({ userId: claims.sub, role: claims.role, name: claims.name }, "auth.login", { ip });
    return { token: await signSession(claims), user: { ...claims, schoolName: null } };
  }

  // Email is globally unique across schools, so this lookup is intentionally cross-tenant.
  const user = await SchoolUser.findOne({ email: input.email }).select("+passwordHash").setOptions({ crossTenant: true }).lean();
  const ok = await verifyPassword(input.password, user?.passwordHash ?? (await dummyHash()));
  if (!user || !ok) throw unauthorized("Invalid email or password");
  if (!user.isActive) throw forbidden("Your account has been disabled. Contact your school admin.");

  const school = await School.findById(user.schoolId).select("name status").lean();
  if (!school) throw unauthorized("Invalid email or password");
  if (school.status === "pending") throw forbidden("Your school registration is awaiting platform approval.");
  if (school.status === "rejected") throw forbidden("Your school registration was not approved. Contact platform support.");
  if (school.status !== "active") throw forbidden("Your school account is suspended. Contact platform support.");

  await SchoolUser.updateOne({ _id: user._id, schoolId: user.schoolId }, { lastLoginAt: new Date() });
  const claims: SessionClaims = {
    sub: String(user._id),
    role: user.role,
    schoolId: String(user.schoolId),
    name: user.name,
    ver: user.sessionVersion ?? 0,
  };
  audit({ userId: claims.sub, role: claims.role, name: claims.name, schoolId: claims.schoolId }, "auth.login", { ip });
  return { token: await signSession(claims), user: { ...claims, schoolName: school.name, mustChangePassword: Boolean(user.mustChangePassword) } };
}

export const registerSchoolSchema = z.object({
  schoolName: z.string().trim().min(3).max(160),
  schoolEmail: z.string().trim().toLowerCase().email(),
  schoolPhone: z.string().trim(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  address: z.string().trim().max(200).optional(),
  pincode: z.string().trim().regex(/^\d{6}$/, "Pincode must be 6 digits").optional().or(z.literal("")),
  contactName: z.string().trim().min(2).max(120),
  contactEmail: z.string().trim().toLowerCase().email(),
  contactPhone: z.string().trim().optional(),
});

/**
 * Self-service school sign-up. The school stays "pending" until a super admin
 * approves it and creates the first school admin account.
 */
export async function registerSchool(input: z.infer<typeof registerSchoolSchema>, ip: string) {
  const phone = normalizeIndianMobile(input.schoolPhone);
  if (!phone) throw badRequest("Enter a valid 10-digit mobile number for the school");
  const contactPhone = input.contactPhone ? normalizeIndianMobile(input.contactPhone) : undefined;
  if (input.contactPhone && !contactPhone) throw badRequest("Enter a valid 10-digit mobile number for the contact person");
  if (await School.exists({ email: input.schoolEmail, status: { $in: ["pending", "active"] } })) {
    throw conflict("A school with this email is already registered");
  }

  let code = slugify(`${input.schoolName}-${input.city}`) || "school";
  if (await School.exists({ code })) code = `${code}-${new Types.ObjectId().toString().slice(-5)}`;

  const school = await School.create({
    name: input.schoolName,
    code,
    email: input.schoolEmail,
    phone,
    contactPerson: input.contactName,
    contactEmail: input.contactEmail,
    contactPhone: contactPhone ?? undefined,
    address: { line1: input.address, city: input.city, state: input.state, pincode: input.pincode || undefined },
    status: "pending",
    settings: { messageSignature: input.schoolName.slice(0, 60) },
  });
  audit(null, "school.register", { schoolId: String(school._id), entityType: "School", entityId: school._id, ip });
  return { schoolId: String(school._id), status: school.status };
}

export async function getMe(auth: AuthContext) {
  if (auth.role === "super_admin") {
    return { id: auth.userId, name: auth.name, role: auth.role, school: null };
  }
  const [school, user] = await Promise.all([
    School.findById(auth.schoolId).select("name code logoKey settings.messageSignature currentAcademicYearId").lean(),
    SchoolUser.findOne({ _id: auth.userId, schoolId: auth.schoolOid }).select("mustChangePassword").lean(),
  ]);
  return {
    id: auth.userId,
    name: auth.name,
    role: auth.role,
    teacherId: auth.teacherId ?? null,
    mustChangePassword: Boolean(user?.mustChangePassword),
    school: school ? { id: String(school._id), name: school.name, code: school.code, hasLogo: Boolean(school.logoKey) } : null,
  };
}

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().regex(PASSWORD_RULE, "Password must be at least 8 characters with a letter and a number"),
});

/**
 * Changes the password and signs out every other session (sessionVersion is
 * bumped). Returns a fresh token so the caller's own session stays signed in.
 */
export async function changePassword(auth: AuthContext, input: z.infer<typeof changePasswordSchema>): Promise<string> {
  let version: number;
  if (auth.role === "super_admin") {
    const u = await PlatformAdmin.findById(auth.userId).select("+passwordHash");
    if (!u || !(await verifyPassword(input.currentPassword, u.passwordHash))) throw badRequest("Current password is incorrect");
    u.passwordHash = await hashPassword(input.newPassword);
    u.sessionVersion = version = (u.sessionVersion ?? 0) + 1;
    await u.save();
  } else {
    const u = await SchoolUser.findOne({ _id: auth.userId, schoolId: auth.schoolOid }).select("+passwordHash");
    if (!u || !(await verifyPassword(input.currentPassword, u.passwordHash))) throw badRequest("Current password is incorrect");
    u.passwordHash = await hashPassword(input.newPassword);
    u.mustChangePassword = false;
    u.sessionVersion = version = (u.sessionVersion ?? 0) + 1;
    await u.save();
  }
  audit(auth, "auth.change_password");
  return signSession({ sub: auth.userId, role: auth.role, schoolId: auth.schoolId, name: auth.name, ver: version });
}
