import { parseBody, schoolApi } from "@/server/http/handler";
import { assertValidId } from "@/server/services/academic.service";
import { cancelPayment, cancelPaymentSchema } from "@/server/services/fee.service";

export const POST = schoolApi<{ id: string; paymentId: string }>(["school_admin"], async ({ req, auth, params }) => {
  assertValidId(params.id);
  assertValidId(params.paymentId);
  const { reason } = await parseBody(req, cancelPaymentSchema);
  return cancelPayment(auth, params.id, params.paymentId, reason);
});
