import { createHmac } from "node:crypto";
import process from "node:process";
import { authenticate } from "../shopify.server.js";
import { connectDB } from "../db.server.js";
import { StoreReviews } from "../models/review.model.js";
import { ReviewRequest } from "../models/reviewRequest.model.js";
import { validEmail } from "../utils/email.server.js";

export async function action({ request }) {
  const { shop, admin, payload } = await authenticate.webhook(request);
  const email = (payload.email || payload.contact_email || "")
    .trim()
    .toLowerCase();
  const item = payload.line_items?.find((i) => i.product_id && !i.gift_card);
  if (
    !admin ||
    !item ||
    !validEmail(email) ||
    payload.cancelled_at ||
    payload.test
  )
    return new Response(null);
  await connectDB();
  if (!(await StoreReviews.exists({ shop, "mail.enabled": true })))
    return new Response(null);
  const orderId = String(payload.id);
  const token = createHmac("sha256", process.env.SHOPIFY_API_SECRET)
    .update(shop + "/" + orderId)
    .digest("hex");
  if (
    await ReviewRequest.exists({
      shop,
      $or: [{ token }, { customerEmail: email, optedOut: true }],
    })
  )
    return new Response(null);
  const productId = String(item.product_id);
  const response = await admin.graphql(
    `#graphql
    query InvitationProduct($id: ID!) { product(id: $id) { handle } }
  `,
    { variables: { id: "gid://shopify/Product/" + productId } },
  );
  const { data, errors } = await response.json();
  if (errors) throw new Error("Product lookup failed.");
  if (!data?.product?.handle) return new Response(null);
  const scheduledAt = new Date(Date.now() + 7 * 86400000);
  try {
    await ReviewRequest.updateOne(
      { token },
      {
        $setOnInsert: {
          shop,
          orderId,
          token,
          customerEmail: email,
          productId,
          productTitle: item.title,
          productHandle: data.product.handle,
          scheduledAt,
          retryAt: scheduledAt,
          status: "SCHEDULED",
        },
      },
      { upsert: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  return new Response(null);
}
