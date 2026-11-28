import process from "node:process";
import { dispatchDue } from "../services/mailDispatch.server.js";
export async function action({ request }) {
  if (
    !process.env.MAIL_DISPATCH_SECRET ||
    request.headers.get("authorization") !==
      "Bearer " + process.env.MAIL_DISPATCH_SECRET
  )
    return new Response(null, { status: 401 });
  return Response.json({ processed: await dispatchDue() });
}
