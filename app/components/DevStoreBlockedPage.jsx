import { ShieldAlert, Mail } from "lucide-react";

/**
 * Displayed when a development store attempts to access the app
 * while `BLOCK_DEV_STORES` is enabled.
 */
export function DevStoreBlockedPage({ shop }) {
  const subject = encodeURIComponent(
    `Development Store Access Request${shop ? ` - ${shop}` : ""}`
  );
  const body = encodeURIComponent(
    `Hi Reviora Team,\n\nI would like to request access to Reviora for my Shopify development store.\n\nStore Domain: ${shop || "<your-store.myshopify.com>"}\nFull Name: \nCompany / Agency: \nPurpose of Testing: \n\nPlease verify my identity and enable access.\n\nThank you!`
  );
  const mailtoHref = `https://mail.google.com/mail/?view=cm&fs=1&to=yuvora9@gmail.com&su=${subject}&body=${body}`;
  return (
    <s-page heading="App Unavailable">
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: "65vh",
          padding: "24px",
        }}
      >
        <div
          style={{
            maxWidth: "480px",
            width: "100%",
            backgroundColor: "#ffffff",
            border: "1px solid #e1e3e5",
            borderRadius: "12px",
            padding: "32px",
            textAlign: "center",
            boxShadow: "0 1px 3px rgba(0, 0, 0, 0.06)",
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: "52px",
              height: "52px",
              borderRadius: "50%",
              backgroundColor: "#fff4f4",
              color: "#d72c0d",
              marginBottom: "16px",
            }}
          >
            <ShieldAlert size={26} />
          </div>

          <h2
            style={{
              margin: "0 0 10px 0",
              fontSize: "20px",
              fontWeight: 600,
              color: "#202223",
            }}
          >
            Not Available for Development Stores
          </h2>

          <p
            style={{
              margin: "0 0 16px 0",
              fontSize: "14px",
              lineHeight: 1.5,
              color: "#6d7175",
            }}
          >
            This app is only available for live, paid Shopify stores and cannot be
            previewed or used on development stores
            {shop ? ` (${shop})` : ""}.
          </p>

          <p
            style={{
              margin: "0 0 20px 0",
              fontSize: "13px",
              lineHeight: 1.5,
              color: "#6d7175",
            }}
          >
            To get access, mail us and verify your identity:
          </p>

          <a
            href={mailtoHref}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 18px",
              borderRadius: "8px",
              backgroundColor: "#008060",
              color: "#ffffff",
              fontSize: "14px",
              fontWeight: 500,
              textDecoration: "none",
            }}
          >
            <Mail size={16} />
            yuvora9@gmail.com
          </a>

          <p
            style={{
              margin: "16px 0 0 0",
              fontSize: "12px",
              lineHeight: 1.5,
              color: "#8c9196",
            }}
          >
            Support hours: Monday – Saturday, 9:00 AM to 9:00 PM.
          </p>
        </div>
      </div>
    </s-page>
  );
}
