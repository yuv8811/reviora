import { parse, parseFragment } from "parse5";
import { defaultTemplate, starterLayout } from "./invitationDefaults.js";
export { defaultTemplate, layoutLimit } from "./invitationDefaults.js";
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

const layoutTags = new Set(
  "body a div span p h1 h2 h3 h4 strong b em i u br hr ul ol li table thead tbody tr td th center".split(
    " ",
  ),
);
const styleProperty =
  /^(?:display|overflow|color|background(?:-color)?|text-(?:align|decoration|transform)|font-(?:family|size|style|weight)|line-height|letter-spacing|width|max-width|height|vertical-align|border(?:-radius|-collapse|-spacing|-(?:top|bottom|left|right))?|(?:margin|padding)(?:-(?:top|bottom|left|right))?)$/i;

const tableAttributes = {
  align: /^(left|center|right)$/i,
  bgcolor: /^#[0-9a-f]{3,8}$/i,
  width: /^\d{1,4}%?$/,
  cellpadding: /^\d{1,3}$/,
  cellspacing: /^\d{1,3}$/,
  border: /^\d{1,2}$/,
};

function renderLayout(layout, tokens, urls, ratingLinks) {
  const used = new Set();
  function render(node, depth) {
    if (depth > 80) return "";
    if (node.nodeName === "#text") {
      return escape(node.value).replace(
        /\{\{(store|product|message|button|ratings|review_link|unsubscribe_link|current_year)\}\}/g,
        (_, key) => {
          used.add(key);
          return tokens[key];
        },
      );
    }
    if (!layoutTags.has(node.tagName)) return "";
    const css = node.attrs.find(({ name }) => name === "style")?.value || "";
    const styles = css.split(";").filter((declaration) => {
      const [property, value, ...extra] = declaration.split(":");
      return (
        !extra.length &&
        styleProperty.test(property.trim()) &&
        value &&
        /^[\w\s#.,%'"-]+$/.test(value)
      );
    });
    const tag = node.tagName === "body" ? "div" : node.tagName;
    let attributes = "";
    if (tag === "a") {
      const href = node.attrs.find((attr) => attr.name === "href")?.value;
      const key =
        /^\{\{(rating_[1-5]_url|review_link|unsubscribe_link)\}\}$/.exec(
          href,
        )?.[1];
      if (!key)
        return node.childNodes
          .map((child) => render(child, depth + 1))
          .join("");
      used.add(key);
      attributes = ' href="' + escape(urls[key]) + '"';
      if (key.startsWith("rating_"))
        attributes += ' aria-label="Rate ' + key[7] + ' out of 5"';
    } else if (["td", "th", "table", "tr"].includes(tag)) {
      for (const { name, value } of node.attrs) {
        if (
          Object.hasOwn(tableAttributes, name) &&
          tableAttributes[name].test(value)
        )
          attributes += " " + name + '="' + escape(value) + '"';
      }
    }
    const open =
      "<" +
      tag +
      attributes +
      (styles.length ? ' style="' + escape(styles.join(";")) + '"' : "") +
      ">";
    if (tag === "br" || tag === "hr") return open;
    return (
      open +
      node.childNodes.map((child) => render(child, depth + 1)).join("") +
      "</" +
      tag +
      ">"
    );
  }
  const nodes = /^\s*(?:<!doctype\s|<html\b|<body\b)/i.test(layout)
    ? parse(layout)
        .childNodes.find((node) => node.tagName === "html")
        .childNodes.filter((node) => node.tagName === "body")
    : parseFragment(layout).childNodes;
  const content = nodes.map((node) => render(node, 0)).join("");
  return (
    content +
    (used.has("ratings")
      ? ""
      : Object.entries(ratingLinks)
          .filter(([key]) => !used.has(key))
          .map(([, link]) => link)
          .join(" ")) +
    ["review_link", "unsubscribe_link"]
      .filter((key) => !used.has(key))
      .map((key) => "<p>" + tokens[key] + "</p>")
      .join("")
  );
}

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
  const urls = { review_link: reviewUrl, unsubscribe_link: unsubscribeUrl };
  const ratingLinks = {};
  for (const rating of [1, 2, 3, 4, 5]) {
    const url = new URL(reviewUrl);
    url.searchParams.set("rating", String(rating));
    const key = `rating_${rating}_url`;
    urls[key] = url.href;
    ratingLinks[key] =
      `<a style="display:inline-block;padding:6px;color:#384c40;font-weight:bold" href="${escape(url)}">${rating} &#9733;</a>`;
  }
  const layout = renderLayout(
    template?.layout || starterLayout,
    {
      store: escape(store),
      product: escape(product),
      message: escape(body).replace(/\r?\n/g, "<br>"),
      ratings: Object.values(ratingLinks).join(" "),
      button: escape(button),
      current_year: String(new Date().getUTCFullYear()),
      unsubscribe_link: `<a style="color:#535953" href="${escape(unsubscribeUrl)}">Stop review emails from this store</a>`,
      review_link: `<a style="display:inline-block;background-color:#293c30;color:white;padding:10px 18px;border-radius:6px;text-decoration:none" href="${escape(reviewUrl)}">${escape(button)}</a>`,
    },
    urls,
    ratingLinks,
  );
  return {
    subject,
    htmlContent: `<div style="font:16px/1.55 Arial,sans-serif;color:#222">${layout}</div>`,
    textContent: invitationText(parseFragment(layout)).trim(),
  };
}

function invitationText(node) {
  if (node.nodeName === "#text") return node.value.replace(/\s+/g, " ");
  if (node.tagName === "br") return "\n";
  const text = node.childNodes.map(invitationText).join("");
  if (node.tagName === "a") {
    const href = node.attrs.find((attr) => attr.name === "href");
    return href ? `${text.trim()}: ${href.value} ` : text;
  }
  if (["p", "div", "tr", "li", "h1", "h2", "h3", "h4"].includes(node.tagName))
    return text.trim() + "\n\n";
  return text;
}
