export const defaultTemplate = {
  subject: "How was your {{product}}?",
  body: "Thanks for shopping with {{store}}.\n\nHow was your {{product}}?",
  button: "Write a review",
};

export const templateLimits = { subject: 160, body: 2000, button: 60 };

const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

export function renderInvitation(
  template,
  { store, product, reviewUrl, unsubscribeUrl },
) {
  const values = { store, product };
  const expand = (key) =>
    (template?.[key] || defaultTemplate[key]).replace(
      /\{\{(store|product)\}\}/g,
      (_, token) => values[token],
    );
  const subject = expand("subject").replace(/[\r\n]/g, " ");
  const body = expand("body");
  const button = expand("button");
  const stars = [1, 2, 3, 4, 5]
    .map((rating) => {
      const url = new URL(reviewUrl);
      url.searchParams.set("rating", String(rating));
      return '<a href="' + escape(url) + '">' + rating + " ★</a>";
    })
    .join(" &nbsp; ");
  return {
    subject,
    htmlContent:
      '<div style="font:16px/1.55 Arial,sans-serif;color:#222;max-width:560px">' +
      "<p>" +
      escape(body).replace(/\r?\n/g, "<br>") +
      "</p><p>" +
      stars +
      '</p><p><a href="' +
      escape(reviewUrl) +
      '">' +
      escape(button) +
      '</a></p><p style="font-size:13px"><a href="' +
      escape(unsubscribeUrl) +
      '">Stop review emails from this store</a></p></div>',
    textContent:
      body +
      "\n\n" +
      button +
      ": " +
      reviewUrl +
      "\nStop review emails: " +
      unsubscribeUrl,
  };
}
