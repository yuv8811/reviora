import process from "node:process";
import { connectDB } from "../db.server.js";
import { StoreReviews } from "../models/review.model.js";
import { ReviewRequest } from "../models/reviewRequest.model.js";
import { brevo, invitation } from "../utils/email.server.js";

export async function dispatch(row) {
  const update = (fields) =>
    ReviewRequest.updateOne(
      { _id: row._id, status: "SCHEDULED", retryAt: row.retryAt },
      { $set: fields },
    );
  const [store, optOut] = await Promise.all([
    StoreReviews.findOne({ shop: row.shop }, "mail").lean(),
    ReviewRequest.exists({
      shop: row.shop,
      customerEmail: row.customerEmail,
      optedOut: true,
    }),
  ]);
  if (!store || (!row.manual && !store.mail?.enabled) || optOut) return update({ status: "CANCELLED" });
  if (row.firstAttempt)
    return update({
      status: "FAILED",
      errorMessage:
        "Previous send has an uncertain outcome. Check provider activity before resending.",
    });
  const payload = {
    ...invitation(row, store.mail || {}),
    tags: ["reviora-" + row._id],
  };
  const claimed = await update({
    provider: "brevo",
    firstAttempt: new Date(),
    payload,
  });
  if (!claimed.matchedCount) return;
  try {
    const result = await brevo("/smtp/email", "POST", payload);
    if (!result.messageId) throw new Error("Brevo returned no message ID.");
    return update({
      providerId: result.messageId,
      status: "SENT",
      sentAt: new Date(),
      errorMessage: "",
    });
  } catch (error) {
    if (
      error.status === 429 ||
      error.status === 402 ||
      error.code === "not_enough_credits"
    )
      return update({
        retryAt: new Date(Date.now() + 3600000),
        errorMessage: "Waiting for Brevo sending capacity",
        firstAttempt: null,
      });
    return update({
      status: "FAILED",
      errorMessage:
        !error.status || error.status >= 500
          ? "Delivery uncertain. Check Brevo activity before resending."
          : error.message,
    });
  }
}

export async function dispatchDue() {
  await connectDB();

  let processed = 0;
  for (; processed < 25; processed++) {
    const row = await ReviewRequest.findOneAndUpdate(
      {
        status: "SCHEDULED",
        retryAt: { $lte: new Date() },
        productHandle: { $exists: true },
      },
      { $set: { retryAt: new Date(Date.now() + 300000) } },
      { sort: { retryAt: 1 }, new: true },
    ).lean();
    if (!row) break;
    await dispatch(row);
  }
  return processed;
}

let timer;
export function startMailDispatch() {
  if (
    timer ||
    process.env.NODE_ENV !== "production" ||
    !process.env.BREVO_API_KEY
  )
    return;
  let running = false;
  timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await dispatchDue();
    } catch (error) {
      console.error("Review email dispatch failed:", error.message);
    } finally {
      running = false;
    }
  }, 60000);
  timer.unref();
}
