import { renderInvitation } from "./reviewInvitation.js";
import process from "node:process";

export async function brevo(path, method = "GET", body) {
  const key = process.env.BREVO_API_KEY;
  if (!key) throw new Error("Configure the shared Brevo API key.");
  const result = await fetch("https://api.brevo.com/v3" + path, {
    method,
    headers: {
      "api-key": key,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const text = await result.text();
  const data = text ? JSON.parse(text) : {};
  if (!result.ok)
    throw Object.assign(new Error(data.message || "Brevo request failed"), {
      status: result.status,
      code: data.code,
    });
  return data;
}

export async function removeBrevoDomain(mail) {
  if (!mail?.brevoDomain) return;
  const paths = [];
  if (mail.brevoSenderId) paths.push("/senders/" + mail.brevoSenderId);
  paths.push("/senders/domains/" + encodeURIComponent(mail.brevoDomain));
  for (const path of paths) {
    try {
      await brevo(path, "DELETE");
    } catch (error) {
      if (error.status !== 404) throw error;
    }
  }
}

export function defaultAddress() {
  const from = process.env.BREVO_SENDER_EMAIL || "";
  const address = (from.match(/<([^<>]+)>$/)?.[1] || from).trim();
  if (!validEmail(address))
    throw new Error(
      "Configure BREVO_SENDER_EMAIL with a registered Brevo sender.",
    );
  return address;
}

export function validEmail(value) {
  return (
    /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+$/i.test(
      value,
    ) && value.length <= 254
  );
}

export function invitation(row, mail) {
  const name =
    (mail.name || row.shop.split(".")[0])
      .replace(/[^\p{L}\p{N} ._-]/gu, "")
      .slice(0, 80) || "Store";
  const address =
    mail.brevoDomain &&
    mail.brevoSenderId &&
    mail.domainStatus === "verified" &&
    mail.custom
      ? mail.custom
      : defaultAddress();
  const link = new URL(
    "/products/" + encodeURIComponent(row.productHandle),
    "https://" + row.shop,
  );
  link.searchParams.set("reviora_product", row.productHandle);
  link.hash = "reviora-review-form";
  const unsubscribe = new URL("/mail/unsubscribe", process.env.SHOPIFY_APP_URL);
  unsubscribe.searchParams.set("token", row.token);

  return {
    sender: { name, email: address },
    to: [{ email: row.customerEmail }],
    ...(mail.reply ? { replyTo: { email: mail.reply } } : {}),
    ...renderInvitation(mail.template, {
      store: name,
      product: row.productTitle,
      reviewUrl: link.href,
      unsubscribeUrl: unsubscribe.href,
    }),
  };
}
