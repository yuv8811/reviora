import process from "node:process";
import { connectDB } from "../db.server.js";
import { ReviewRequest } from "../models/reviewRequest.model.js";

const deliveries = new Map([
  ["delivered", "Delivered"],
  ["hard_bounce", "Bounced"],
  ["spam", "Complaint"],
  ["blocked", "Suppressed"],
  ["invalid_email", "Suppressed"],
  ["unsubscribed", "Unsubscribed"],
  ["error", "Failed"],
  ["soft_bounce", "Delayed"],
  ["deferred", "Delayed"],
]);

export async function action({ request }) {
  const secret = process.env.BREVO_WEBHOOK_SECRET;
  if (!secret) return new Response(null, { status: 503 });
  if (request.headers.get("authorization") !== "Bearer " + secret)
    return new Response(null, { status: 401 });
  const body = await request.json();
  await connectDB();
  for (const event of Array.isArray(body) ? body : [body]) {
    const delivery = deliveries.get(event.event);
    const messageId = event["message-id"];
    if (!delivery || typeof messageId !== "string" || !messageId) continue;
    const tag = [event.tags, event.tag]
      .flat()
      .find((t) => typeof t === "string" && /^reviora-[a-f0-9]{24}$/.test(t));
    const filter = {
      provider: "brevo",
      ...(tag ? { _id: tag.slice(8) } : { providerId: messageId }),
    };
    if (delivery === "Delivered" || delivery === "Delayed") {
      filter.delivery = {
        $nin: [
          "Unsubscribed",
          "Bounced",
          "Complaint",
          "Suppressed",
          "Failed",
          ...(delivery === "Delayed" ? ["Delivered"] : []),
        ],
      };
    }
    const suppress = [
      "Unsubscribed",
      "Bounced",
      "Complaint",
      "Suppressed",
    ].includes(delivery);
    await ReviewRequest.updateOne(filter, {
      $set: {
        providerId: messageId,
        delivery,
        ...(suppress ? { optedOut: true } : {}),
      },
    });
  }
  return new Response(null);
}
