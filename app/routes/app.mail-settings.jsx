import { useState } from "react";
import {
  defaultTemplate,
  templateLimits,
  renderInvitation,
} from "../utils/reviewInvitation.js";
import {
  Form,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";
import { authenticate } from "../shopify.server.js";
import { connectDB } from "../db.server.js";
import { StoreReviews } from "../models/review.model.js";
import { updateMail } from "../services/mailSettings.server.js";
import { brevo } from "../utils/email.server.js";
import { checkProPlanActive } from "../utils/billing.server.js";

export async function loader({ request }) {
  const {
    session: { shop },
  } = await authenticate.admin(request);
  await connectDB();
  const mail =
    (await StoreReviews.findOne({ shop }, "mail").lean())?.mail || {};
  let records = [],
    lookupError = false;
  if (mail.brevoDomain) {
    try {
      const domain = await brevo(
        "/senders/domains/" + encodeURIComponent(mail.brevoDomain),
      );
      records = Object.values(domain.dns_records || {}).flat();
    } catch {
      lookupError = true;
    }
  }
  return {
    name: mail.name || shop.split(".")[0],
    template: { ...defaultTemplate, ...mail.template },
    enabled: !!mail.enabled,
    reply: mail.reply,
    pending: mail.pendingReply,
    custom: mail.custom,
    candidate: mail.candidate,
    proof: mail.dnsToken,
    active: mail.brevoSenderId && mail.domainStatus === "verified",
    records,
    lookupError,
  };
}
export async function action({ request }) {
  const {
    session: { shop },
    admin,
    billing,
  } = await authenticate.admin(request);
  const form = await request.formData();
  await connectDB();
  if (
    form.has("enabled") &&
    !(await checkProPlanActive({ admin, billing, shop })).hasActivePayment
  )
    return {
      error: "Reviora Pro is required to enable automated invitations.",
    };
  try {
    return { message: await updateMail(shop, form) };
  } catch (error) {
    return { error: error.message };
  }
}
function SettingForm({ intent, label, children }) {
  const busy = useNavigation().state !== "idle";
  return (
    <Form method="post">
      <input type="hidden" name="intent" value={intent} />
      <s-stack gap="base">
        {children}
        <s-box>
          <s-button
            type="submit"
            variant="primary"
            disabled={busy || undefined}
          >
            {label}
          </s-button>
        </s-box>
      </s-stack>
    </Form>
  );
}
function TemplateEditor({ mail }) {
  const [draft, setDraft] = useState(mail.template);
  const preview = renderInvitation(draft, {
    store: mail.name,
    product: "Ceramic mug",
    reviewUrl: "https://example.invalid/products/mug",
    unsubscribeUrl: "https://example.invalid/unsubscribe",
  });
  function field(key) {
    return {
      name: key,
      value: draft[key],
      maxLength: templateLimits[key],
      required: true,
      onInput: (event) =>
        setDraft({ ...draft, [key]: event.currentTarget.value }),
    };
  }
  return (
    <div className="reviora-mail-editor">
      <s-section heading="Review invitation">
        <SettingForm intent="template" label="Save template">
          <s-paragraph>
            This email is used for manual requests and automatic invitations.
          </s-paragraph>
          <s-text-field label="Subject line" {...field("subject")} />
          <s-text-area label="Message" rows={6} {...field("body")} />
          <s-text-field label="Review link text" {...field("button")} />
          <s-paragraph>
            Use {"{{store}}"} for your store name and {"{{product}}"} for the
            purchased product. Rating and unsubscribe links are included
            automatically.
          </s-paragraph>
        </SettingForm>
      </s-section>
      <s-section heading="Email preview">
        <s-stack gap="base">
          <s-text>From {mail.name}</s-text>
          {mail.reply && <s-text>Reply to {mail.reply}</s-text>}
          <s-heading>{preview.subject}</s-heading>
          <s-divider />
          <div className="reviora-mail-preview" inert="">
            <div dangerouslySetInnerHTML={{ __html: preview.htmlContent }} />
          </div>
        </s-stack>
      </s-section>
    </div>
  );
}

export default function MailSettings() {
  const m = useLoaderData(),
    feedback = useActionData();
  const [section, setSection] = useState("sender");
  return (
    <s-page heading="Email settings">
      <s-link slot="breadcrumb-actions" href="/app/requests">
        Review emails
      </s-link>
      {feedback && (
        <s-banner tone={feedback.error ? "critical" : "success"}>
          {feedback.error || feedback.message}
        </s-banner>
      )}
      <s-stack gap="base">
        <s-stack
          direction="inline"
          gap="small"
          accessibilityLabel="Email settings views"
        >
          <s-button
            variant={section === "sender" ? "primary" : "secondary"}
            onClick={() => setSection("sender")}
          >
            Sender settings
          </s-button>
          <s-button
            variant={section === "template" ? "primary" : "secondary"}
            onClick={() => setSection("template")}
          >
            Invitation template
          </s-button>
        </s-stack>
        <div hidden={section !== "sender"}>
          <div className="reviora-mail-editor">
            <div>
              <s-section heading="Sender and automation">
                <SettingForm intent="settings" label="Save settings">
                  <s-text-field
                    label="Store display name"
                    name="name"
                    value={m.name}
                    maxLength={80}
                    required
                  />
                  <s-checkbox
                    name="enabled"
                    checked={m.enabled || undefined}
                    label="Send an invitation seven days after fulfillment"
                  />
                </SettingForm>
              </s-section>
              <s-section heading="Reply-to email">
                <s-stack gap="base">
                  <s-paragraph>
                    {m.reply ||
                      "Replies go to the sending address until you confirm a reply-to email."}
                  </s-paragraph>
                  <SettingForm intent="reply" label="Send confirmation code">
                    <s-email-field
                      name="address"
                      label="Reply-to email"
                      required
                    />
                  </SettingForm>
                  <SettingForm intent="confirm" label="Confirm address">
                    <s-text-field
                      name="code"
                      label="Confirmation code"
                      details={m.pending
                        ? `Enter the latest code sent to ${m.pending}.`
                        : "Paste the code from your confirmation email within 15 minutes."}
                      required
                    />
                  </SettingForm>
                </s-stack>
              </s-section>
            </div>
            <s-section heading="Custom sending domain">
              <s-stack gap="base">
                <s-paragraph>
                  Active sender:{" "}
                  {m.active ? m.custom : "Reviora’s shared Brevo sender"}
                </s-paragraph>
                <SettingForm intent="custom" label="Set sender">
                  <s-email-field
                    name="address"
                    label="Custom From address"
                    value={m.candidate || m.custom || ""}
                    required
                  />
                </SettingForm>
                {m.proof && m.candidate && (
                  <s-paragraph>
                    Add a TXT record at _reviora.{m.candidate.split("@")[1]}{" "}
                    with value {m.proof}.
                  </s-paragraph>
                )}
                {m.lookupError && (
                  <s-banner tone="warning">
                    DNS records are temporarily unavailable.
                  </s-banner>
                )}
                {!!m.records.length && (
                  <s-table accessibilityLabel="Domain DNS records">
                    <s-table-header-row>
                      {["Type", "Name", "Value"].map((h) => (
                        <s-table-header key={h}>{h}</s-table-header>
                      ))}
                    </s-table-header-row>
                    <s-table-body>
                      {m.records.map((r) => (
                        <s-table-row key={r.type + r.host_name + r.value}>
                          <s-table-cell>{r.type}</s-table-cell>
                          <s-table-cell>{r.host_name || "@"}</s-table-cell>
                          <s-table-cell>{r.value}</s-table-cell>
                        </s-table-row>
                      ))}
                    </s-table-body>
                  </s-table>
                )}
                {(m.custom || m.candidate) && (
                  <s-stack direction="inline" gap="base">
                    <SettingForm
                      intent="verify"
                      label="Check DNS verification"
                    />
                    <SettingForm intent="remove" label="Use default sender" />
                  </s-stack>
                )}
              </s-stack>
            </s-section>
          </div>
        </div>
        <div hidden={section !== "template"}>
          <TemplateEditor mail={m} />
        </div>
      </s-stack>
    </s-page>
  );
}
