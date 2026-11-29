import { layoutLimit } from "../utils/invitationDefaults.js";
import { randomBytes, createHash } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import process from "node:process";
import { StoreReviews } from "../models/review.model.js";
import { ReviewRequest } from "../models/reviewRequest.model.js";
import {
  defaultAddress,
  brevo,
  removeBrevoDomain,
  validEmail,
} from "../utils/email.server.js";
import { sendSlackNotification } from "./slack.server.js";

const digest = (value) => createHash("sha256").update(value).digest("hex");
const token = () => randomBytes(18).toString("hex");

export async function updateMail(shop, form) {
  const intent = form.get("intent");
  const address = String(form.get("address") || "")
    .trim()
    .toLowerCase();
  const save = (fields) => StoreReviews.updateOne({ shop }, { $set: fields });
  if (intent === "template") {
    const layout = String(form.get("layout") || "").trim();
    if (!layout || layout.length > layoutLimit)
      throw new Error(`Enter an HTML template between 1 and ${layoutLimit} characters.`);
    if (!/<[a-z][\w:-]*(?:\s[^<>]*)?\s*\/?>/i.test(layout))
      throw new Error("Include an HTML element in your template, such as <p>Your message</p>.");
    await save({ "mail.template.layout": layout });
    return "Review invitation template saved.";
  }
  if (intent === "settings") {
    const name = String(form.get("name") || "").trim();
    if (!name) throw new Error("Enter a store display name.");
    if (form.has("enabled")) defaultAddress();
    await save({
      "mail.name": name.slice(0, 80),
      "mail.enabled": form.has("enabled"),
    });
    if (!form.has("enabled")) {
      await ReviewRequest.updateMany(
        { shop, status: "SCHEDULED", manual: { $ne: true }, productHandle: { $exists: true } },
        { $set: { status: "CANCELLED" } },
      );
    }
    return "Settings saved.";
  }
  if (intent === "confirm") {
    const code = String(form.get("code") || "").trim().toLowerCase();
    if (!code) throw new Error("Paste the code from your confirmation email.");
    const result = await StoreReviews.updateOne(
      {
        shop,
        "mail.proof": digest(code),
        "mail.pendingReply": { $type: "string" },
        "mail.proofUntil": { $gt: new Date() },
      },
      [
        { $set: { "mail.reply": "$mail.pendingReply" } },
        { $unset: ["mail.proof", "mail.proofUntil", "mail.pendingReply"] },
      ],
      { updatePipeline: true },
    );
    if (!result.modifiedCount) {
      const store = await StoreReviews.findOne({ shop }, "mail.pendingReply mail.proofUntil").lean();
      if (!store?.mail?.pendingReply)
        throw new Error("This store has no pending confirmation. Enter your reply-to email and request a new code.");
      if (!store.mail.proofUntil || store.mail.proofUntil <= new Date())
        throw new Error("The 15-minute confirmation window has ended. Request a new code.");
      throw new Error("That code does not match. Paste the latest code sent to " + store.mail.pendingReply + ".");
    }
    return "Reply address confirmed.";
  }
  if (intent === "reply") {
    if (!validEmail(address)) throw new Error("Enter a valid reply address.");
    const code = token();
    const from = defaultAddress();
    const now = Date.now();
    const saved = await StoreReviews.findOneAndUpdate(
      {
        shop,
        $or: [
          { "mail.proofUntil": { $exists: false } },
          { "mail.proofUntil": { $lte: new Date(now + 14 * 60000) } },
        ],
      },
      {
        $set: {
          "mail.proof": digest(code),
          "mail.proofUntil": new Date(now + 15 * 60000),
        },
        $unset: { "mail.pendingReply": 1 },
      },
      { returnDocument: "after", projection: { "mail.proof": 1 } },
    ).lean();
    if (!saved)
      throw new Error("Wait one minute before requesting another code.");
    if (saved.mail?.proof !== digest(code))
      throw new Error("Could not save the confirmation for this store. No code was sent.");
    const reservation = { shop, "mail.proof": digest(code) };
    try {
      await brevo("/smtp/email", "POST", {
        sender: { name: "Reviora", email: from },
        to: [{ email: address }],
        subject: "Confirm your Reviora reply address",
        textContent:
          "Paste this code into Review emails within 15 minutes: " + code,
      });
    } catch (error) {
      await StoreReviews.updateOne(reservation, { $unset: { "mail.proof": 1, "mail.proofUntil": 1 } });
      throw error;
    }
    const sent = await StoreReviews.updateOne(reservation, { $set: { "mail.pendingReply": address } });
    if (!sent.modifiedCount) throw new Error("A newer code was requested. Use the latest email.");
    return "Check your inbox for the confirmation code.";
  }
  const mail =
    (await StoreReviews.findOne({ shop }, "mail").lean())?.mail || {};
  if (intent === "custom") {
    if (!validEmail(address)) throw new Error("Enter a valid sender address.");
    if (mail.brevoDomain && mail.custom !== address)
      throw new Error("Remove the current custom sender before changing it.");
    if (!mail.brevoDomain)
      await save({ "mail.candidate": address, "mail.dnsToken": token() });
    return "Sender saved.";
  }
  if (intent === "remove") {
    await removeBrevoDomain(mail);
    await StoreReviews.updateOne(
      { shop, "mail.brevoDomain": mail.brevoDomain || null },
      {
        $unset: Object.fromEntries(
          [
            "brevoDomain",
            "brevoSenderId",
            "custom",
            "domainStatus",
            "candidate",
            "dnsToken",
          ].map((k) => ["mail." + k, 1]),
        ),
      },
    );
    return "Default sender selected.";
  }
  if (intent !== "verify") throw new Error("Unknown action.");
  if (!mail.brevoDomain) {
    if (!mail.candidate || !mail.dnsToken)
      throw new Error("Enter a custom sender first.");
    const domain = mail.candidate.split("@")[1];
    const records = await resolveTxt("_reviora." + domain).catch(() => []);
    if (!records.some((r) => r.join("") === mail.dnsToken))
      throw new Error(
        "Ownership TXT record not found yet. Check DNS and try again.",
      );
    await brevo("/senders/domains", "POST", { name: domain });
    const saved = await StoreReviews.updateOne(
      { shop, "mail.dnsToken": mail.dnsToken, "mail.brevoDomain": null },
      {
        $set: {
          "mail.brevoDomain": domain,
          "mail.custom": mail.candidate,
          "mail.domainStatus": "pending",
        },
        $unset: { "mail.candidate": 1, "mail.dnsToken": 1 },
      },
    );
    if (!saved.modifiedCount) {
      await removeBrevoDomain({ brevoDomain: domain });
      throw new Error("Sender changed. Refresh and try again.");
    }
    const limit = Number(process.env.BREVO_DOMAIN_LIMIT);
    if (limit > 0) {
      const { domains } = await brevo("/senders/domains");
      if (domains?.length >= limit - 1)
        await sendSlackNotification(
          "Review Brevo domain capacity: " +
            domains.length +
            " domains configured.",
        );
    }
    return "Domain registered. Add the sending records below.";
  }
  const path = "/senders/domains/" + encodeURIComponent(mail.brevoDomain);
  const domain = await brevo(path);
  if (!domain.authenticated) {
    await brevo(path + "/authenticate", "PUT");
    if (!(await brevo(path)).authenticated)
      return "Verification pending. Check again after DNS propagates.";
  }
  let senderId = mail.brevoSenderId;
  const findSender = async () =>
    (await brevo("/senders")).senders?.find(
      (s) => s.email.toLowerCase() === mail.custom,
    );
  let sender = await findSender();
  if (!sender) {
    const result = await brevo("/senders", "POST", {
      email: mail.custom,
      name: mail.name || shop.split(".")[0],
    });
    senderId = result.id;
    sender = await findSender();
  }
  const active = Boolean(sender?.active);
  await StoreReviews.updateOne(
    { shop, "mail.brevoDomain": mail.brevoDomain, "mail.custom": mail.custom },
    {
      $set: {
        "mail.brevoSenderId": sender?.id || senderId,
        "mail.domainStatus": active ? "verified" : "pending",
      },
    },
  );
  return active
    ? "Custom sender verified and active."
    : "Sender activation pending. Check again after verification.";
}
