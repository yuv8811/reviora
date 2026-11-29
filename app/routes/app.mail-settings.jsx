import { useEffect, useRef, useState } from "react";
import {
  defaultTemplate,
  layoutLimit,
  renderInvitation,
} from "../utils/reviewInvitation.js";
import {
  Link,
  useFetcher,
  useSearchParams,
  useLoaderData,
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
    pending: mail.proof && mail.proofUntil > new Date() ? mail.pendingReply : null,
    codeExpiresAt: mail.proofUntil?.getTime(),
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
function SettingForm({ intent, label, disabled = false, showButton = true, children }) {
  const fetcher = useFetcher({ key: "mail-settings" });
  const busy = fetcher.state !== "idle";
  return (
    <fetcher.Form method="post" preventScrollReset onSubmit={(event) => {
      if (busy || disabled || !showButton) event.preventDefault();
    }}>
      <input type="hidden" name="intent" value={intent} />
      <s-stack gap="base">
        {children}
        {showButton && <s-box>
          <s-button
            type="submit"
            variant="primary"
            loading={busy && fetcher.formData?.get("intent") === intent ? true : undefined}
            disabled={busy || disabled || undefined}
          >
            {label}
          </s-button>
        </s-box>}
      </s-stack>
    </fetcher.Form>
  );
}
function AddressForm({ intent, label, fieldLabel, initial = "" }) {
  const [address, setAddress] = useState(initial);
  const unchanged = intent === "custom" && address.trim().toLowerCase() === initial.toLowerCase();
  return (
    <SettingForm intent={intent} label={label} disabled={!address.trim() || unchanged}>
      <s-email-field name="address" label={fieldLabel} value={address}
        onInput={(event) => setAddress(event.currentTarget.value)} required />
    </SettingForm>
  );
}

function ConfirmationForm({ address, expiresAt }) {
  const [code, setCode] = useState("");
  const [expired, setExpired] = useState(() => expiresAt <= Date.now());
  useEffect(() => {
    const timer = setTimeout(() => setExpired(true), Math.max(0, expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [expiresAt]);
  if (expired) return null;
  return (
    <SettingForm intent="confirm" label="Confirm address" disabled={!code.trim()}>
      <s-text-field name="code" label="Confirmation code" value={code}
        details={`Enter the latest code sent to ${address}.`}
        onInput={(event) => setCode(event.currentTarget.value)} required />
    </SettingForm>
  );
}

function SenderSettingsForm({ mail }) {
  const [name, setName] = useState(mail.name);
  const [enabled, setEnabled] = useState(mail.enabled);
  const checkbox = useRef(null);
  useEffect(() => {
    const field = checkbox.current;
    const update = () => setEnabled(field.checked);
    field.addEventListener("change", update);
    return () => field.removeEventListener("change", update);
  }, []);
  return (
    <SettingForm intent="settings" label="Save settings" disabled={!name.trim()}
      showButton={name.trim() !== mail.name || enabled !== mail.enabled}>
      <s-text-field label="Store display name" name="name" value={name} maxLength={80}
        onInput={(event) => setName(event.currentTarget.value)} required />
      <s-checkbox ref={checkbox} name="enabled" checked={enabled || undefined}
        label="Send an invitation seven days after fulfillment" />
    </SettingForm>
  );
}
function TemplateEditor({ mail }) {
  const [layout, setLayout] = useState(mail.template.layout);
  const preview = renderInvitation({ ...mail.template, layout }, {
    store: mail.name,
    product: "Ceramic mug",
    reviewUrl: "https://example.invalid/products/mug",
    unsubscribeUrl: "https://example.invalid/unsubscribe",
  });
  return (
    <div className="reviora-mail-editor">
      <s-section heading="Review invitation">
        <SettingForm intent="template" label="Save template" disabled={!layout.trim()}
          showButton={layout.trim().replace(/\r\n/g, "\n") !== mail.template.layout.trim().replace(/\r\n/g, "\n")}>
          <s-paragraph>
            This email is used for manual requests and automatic invitations.
          </s-paragraph>
          <s-text-area
            label="Invitation HTML"
            name="layout"
            rows={16}
            value={layout}
            required
            maxLength={layoutLimit}
            onInput={(event) => setLayout(event.currentTarget.value)}
            details="Paste your email HTML here. You can include inline styles."
          />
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
          <iframe
            title="Invitation email body"
            className="reviora-mail-preview"
            sandbox=""
            srcDoc={`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;overflow-wrap:anywhere}a{pointer-events:none}</style>${preview.htmlContent}`}
            tabIndex={-1}
          />
        </s-stack>
      </s-section>
    </div>
  );
}

export default function MailSettings() {
  const m = useLoaderData();
  const fetcher = useFetcher({ key: "mail-settings" });
  const feedback = fetcher.state === "idle" ? fetcher.data : undefined;
  const [params] = useSearchParams();
  const section = params.get("view") === "template" ? "template" : "sender";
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
        <nav className="reviora-mail-nav" aria-label="Email settings views">
          {Object.entries({ sender: "Sender settings", template: "Invitation template" }).map(([view, label]) => {
            const search = new URLSearchParams(params);
            search.set("view", view);
            return <Link key={view} to={{ search: search.toString() }}
              preventScrollReset aria-current={section === view ? "page" : undefined}>{label}</Link>;
          })}
        </nav>
        <div hidden={section !== "sender"}>
          <div className="reviora-mail-editor">
            <div>
              <s-section heading="Sender and automation">
                <SenderSettingsForm mail={m} />
              </s-section>
              <s-section heading="Reply-to email">
                <s-stack gap="base">
                  <s-paragraph>
                    {m.reply ||
                      "Replies go to the sending address until you confirm a reply-to email."}
                  </s-paragraph>
                  <AddressForm intent="reply" label="Send confirmation code" fieldLabel="Reply-to email" />
                  {m.pending && <ConfirmationForm key={m.codeExpiresAt} address={m.pending} expiresAt={m.codeExpiresAt} />}
                </s-stack>
              </s-section>
            </div>
            <s-section heading="Custom sending domain">
              <s-stack gap="base">
                <s-paragraph>
                  Active sender:{" "}
                  {m.active ? m.custom : "Reviora’s shared Brevo sender"}
                </s-paragraph>
                <AddressForm key={m.candidate || m.custom || ""} intent="custom" label="Set sender"
                  fieldLabel="Custom From address" initial={m.candidate || m.custom || ""} />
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
