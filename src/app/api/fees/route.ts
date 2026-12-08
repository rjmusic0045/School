import { parseQuery, schoolApi } from "@/server/http/handler";
import { listFees, listFeesQuery } from "@/server/services/fee.service";
import { parsePagination } from "@/server/utils/common";

export const GET = schoolApi(["school_admin"], async ({ req, auth }) => listFees(auth, parseQuery(req, listFeesQuery), parsePagination(req.nextUrl.searchParams)));
