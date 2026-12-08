import { parseBody, schoolApi } from "@/server/http/handler";
import { assertValidId } from "@/server/services/academic.service";
import { feePlanSchema, getStudentFees, setStudentFees } from "@/server/services/fee.service";

type P = { id: string };

export const GET = schoolApi<P>(["school_admin"], async ({ auth, params }) => {
  assertValidId(params.id);
  return getStudentFees(auth, params.id);
});

export const PUT = schoolApi<P>(["school_admin"], async ({ req, auth, params }) => {
  assertValidId(params.id);
  return setStudentFees(auth, params.id, await parseBody(req, feePlanSchema));
});
