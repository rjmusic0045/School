import { parseBody, schoolApi } from "@/server/http/handler";
import { assertValidId } from "@/server/services/academic.service";
import { addPayment, paymentSchema } from "@/server/services/fee.service";

export const POST = schoolApi<{ id: string }>(["school_admin"], async ({ req, auth, params }) => {
  assertValidId(params.id);
  return addPayment(auth, params.id, await parseBody(req, paymentSchema));
});
