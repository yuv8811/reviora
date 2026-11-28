import process from "node:process";
import { Resend } from "resend";
import { connectDB } from "../db.server.js";
import { ReviewRequest } from "../models/reviewRequest.model.js";

export async function action({ request }) {
  if (!process.env.RESEND_WEBHOOK_SECRET)
    return new Response(null, { status: 503 });
  const h = request.headers;
  let event;
  try {
    event = new Resend(process.env.RESEND_MAIL_API || process.env.RESEND_API_KEY || "webhook-only").webhooks.verify({
      payload: await request.text(),
      webhookSecret: process.env.RESEND_WEBHOOK_SECRET,
      headers: {
        id: h.get("svix-id"),
        timestamp: h.get("svix-timestamp"),
        signature: h.get("svix-signature"),
      },
    });
  } catch {
    return new Response(null, { status: 401 });
  }
  const status = {
    "email.delivered": "Delivered",
    "email.bounced": "Bounced",
    "email.complained": "Complaint",
    "email.failed": "Failed",
    "email.suppressed": "Suppressed",
  }[event.type];
  if (status && event.data.email_id) {
    await connectDB();
    const id = event.data.tags?.invitation_id;
    const filter = /^[a-f0-9]{24}$/.test(id)
      ? { _id: id }
      : { providerId: event.data.email_id };
    if (status === "Delivered")
      filter.delivery = {
        $nin: ["Complaint", "Bounced", "Failed", "Suppressed"],
      };
    await ReviewRequest.updateOne(filter, {
      $set: {
        delivery: status,
        ...(["Complaint", "Bounced", "Suppressed"].includes(status)
          ? { optedOut: true }
          : {}),
      },
    });
  }
  return new Response(null);
}
