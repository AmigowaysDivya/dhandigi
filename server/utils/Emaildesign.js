// ---------------------------------------------------------------------------
// Email design (Dhan Gold & Silver) - one layout for EVERY email.
//
// Paste into otpService2.js (or require this file) and replace the old
// buildBrandedEmail. Exports:
//   buildBrandedEmail(bodyHtml, branding)   outer page: logo, card, help, social, address, footer
//   buildEmailBody({...})                   card content for any notification
//   buildOtpEmailBody({...})                card content for OTP emails
// ---------------------------------------------------------------------------

const escapeHtml = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

const FONT = "'Inter','Segoe UI',Arial,Helvetica,sans-serif";
const C = {
  page: "#fefcf0",
  card: "#fdfbf7",
  green: "#0b3d33",
  gold: "#a87c2a",
  goldLine: "#d9c48f",
  otpBg: "#f8f0de",
  noteBg: "#e8f3f0",
  noteBorder: "#cfe3dd",
  text: "#4b5563",
  border: "#eadfc0",
};

// Gold line - diamonds - gold line
const diamondDivider = (margin = "24px auto") => `
<table role="presentation" align="center" cellspacing="0" cellpadding="0" border="0" style="margin:${margin};">
  <tr>
    <td style="width:70px;border-top:1px solid ${C.goldLine};font-size:0;line-height:0;">&nbsp;</td>
    <td style="padding:0 8px;color:${C.gold};font-size:9px;line-height:1;white-space:nowrap;">&#9670;&nbsp;<span style="font-size:15px;">&#9670;</span>&nbsp;&#9670;</td>
    <td style="width:70px;border-top:1px solid ${C.goldLine};font-size:0;line-height:0;">&nbsp;</td>
  </tr>
</table>`;

// "Warm regards, Team ..." (shared by every email)
const signOff = (teamName = "Team Dhan Gold &amp; Silver") => `
${diamondDivider()}
<p style="margin:0 0 4px;text-align:center;color:#6b7280;font-size:14px;">Warm regards,</p>
<p style="margin:0;text-align:center;color:${C.green};font-size:19px;font-weight:700;">${teamName}</p>`;

// Eyebrow label per purpose. Anything not listed falls back to "NOTIFICATION".
const EMAIL_EYEBROWS = {
  login: "LOGIN VERIFICATION",
  registration_otp: "REGISTRATION VERIFICATION",
  change_number: "MOBILE NUMBER CHANGE",
  change_email: "EMAIL CHANGE",
  register_welcome: "WELCOME",
  welcome_bonus: "WELCOME BONUS",
  reward_credited: "REWARD",
  new_sale_orders: "ORDER UPDATE",
  receipt_order: "ORDER RECEIPT",
  order_receipt: "ORDER RECEIPT",
  new_chit_order: "CHIT PLAN",
  digigold_rate: "TODAY'S RATES",
  login_acknowledgement: "SECURITY ALERT",
  mpin_change_acknowledgement: "SECURITY ALERT",
};

// ---------------------------------------------------------------------------
// Generic card content: eyebrow + serif-free heading + greeting + message + sign-off
// messageHtml = the rendered billing template body (paragraphs, tables, etc.)
// ---------------------------------------------------------------------------
// Cleans the HTML that comes from the template editor so it renders the same
// in every mail client:
//  - plain-text templates keep their line breaks
//  - pasted junk is removed (--tw-* CSS variables, data-* attributes, empty style="")
//  - "[text](url)" pasted as markdown becomes a real link
//  - empty spacer paragraphs / bullets are dropped
//  - p / ul / li / a get inline styles (only when the template has no style of its own)
function cleanTemplateHtml(html) {
  let out = String(html || "")
    .replace(/\\n/g, "\n")
    .trim();

  if (!/<[a-z][\s\S]*>/i.test(out)) {
    out = escapeHtml(out).replace(/\r?\n/g, "<br>");
  }

  out = out
    .replace(/--tw-[a-z-]+\s*:[^;"]*;?\s*/gi, "")
    .replace(/\sdata-[a-z-]+="[^"]*"/gi, "")
    .replace(/\sstyle="\s*"/gi, "")
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/<li[^>]*>\s*<p[^>]*>\s*<br[^>]*>\s*<\/p>\s*<\/li>/gi, "")
    .replace(/<p[^>]*>\s*<br[^>]*>\s*<\/p>/gi, "")
    .replace(
      /<li([^>]*)>\s*<p[^>]*>([\s\S]*?)<\/p>\s*<\/li>/gi,
      "<li$1>$2</li>",
    );

  const addStyle = (tag, css) => {
    out = out.replace(
      new RegExp(`<${tag}(\\s[^>]*?)?>`, "gi"),
      (m, attrs = "") =>
        /\sstyle\s*=/i.test(attrs) ? m : `<${tag}${attrs} style="${css}">`,
    );
  };
  addStyle("p", "margin:0 0 14px;");
  addStyle("ul", "margin:0 0 14px;padding-left:22px;text-align:left;");
  addStyle("li", "margin:0 0 6px;");
  addStyle("a", `color:${C.green};font-weight:600;text-decoration:underline;`);

  return out;
}

// Template HTML -> card content.
//  Default: the template HTML is rendered exactly as written (greeting, text,
//  sign-off and contact lines all come from the template).
//  cleanTemplate: true = also remove the template's own "Dear X," line and
//  everything from "Warm regards" onward (use with name / showSignOff).
function prepareMessageHtml(html, { clean = false, sanitize = true } = {}) {
  let out = sanitize ? cleanTemplateHtml(html) : String(html || "");

  if (clean) {
    out = out.replace(
      /^\s*(?:<(?:p|div)[^>]*>)?\s*Dear\s+[^,\n<]{1,80},\s*(?:<\/(?:p|div)>)?/i,
      "",
    );
    const cut = out.search(
      /(?:(?:warm|best|kind)\s+regards\s*,?|அன்புடன்\s*,)/i,
    );
    if (cut > 0) out = out.slice(0, cut);
    out = out
      .replace(/<[^>]*$/, "")
      .replace(/(?:<(?:p|div|br)[^>]*>\s*)+$/i, "")
      .trim();
  }
  return out;
}

function buildEmailBody({
  eyebrow,
  title,
  name = null,
  messageHtml,
  showSignOff = false,
  cleanTemplate = false,
  sanitize = true,
  box = true,
  align = "center",
}) {
  const bodyHtml = prepareMessageHtml(messageHtml, {
    clean: cleanTemplate,
    sanitize,
  });
  const content = `<div style="color:${C.text};font-size:14px;line-height:26px;text-align:${align};">${bodyHtml}</div>`;
  // box = true: the whole template content sits inside the dashed gold box (like the OTP box)
  const contentHtml = box
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
  style="width:100%;background:${C.otpBg};border:1px dashed ${C.gold};border-radius:16px;">
  <tr><td style="padding:26px 28px 14px;">${content}</td></tr>
</table>`
    : content;
  return `
<p style="margin:0;text-align:center;color:${C.gold};font-size:12px;font-weight:600;letter-spacing:3px;">${escapeHtml(eyebrow || "NOTIFICATION")}</p>
<h2 style="margin:10px 0 24px;text-align:center;color:${C.green};font-size:34px;line-height:42px;font-weight:500;">${escapeHtml(title || "")}</h2>
${name ? `<p style="margin:0 0 10px;text-align:center;color:#111827;font-size:16px;font-weight:600;">Dear ${escapeHtml(name)},</p>` : ""}
${contentHtml}
${showSignOff ? signOff() : ""}`;
}

// ---------------------------------------------------------------------------
// OTP card content
// ---------------------------------------------------------------------------
function buildOtpEmailBody({
  name,
  otp,
  validity = 10,
  eyebrow = "LOGIN VERIFICATION",
  title = "Your One-Time Password",
  intro = "We received a request to log in on your Dhan Gold &amp; Silver account. Please use the One-Time Password below to continue:",
}) {
  const otpBlock = `
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
  style="width:100%;margin-top:22px;background:${C.otpBg};border:1px dashed ${C.gold};border-radius:16px;">
  <tr>
    <td align="center" style="padding:24px 12px 22px;">
      <p style="margin:0;color:${C.gold};font-size:11px;font-weight:600;letter-spacing:3px;">YOUR ONE-TIME PASSWORD</p>
      <p style="margin:16px 0;color:${C.green};font-size:46px;line-height:54px;font-weight:700;letter-spacing:14px;padding-left:14px;">${escapeHtml(otp)}</p>
      <p style="margin:0;color:${C.green};font-size:14px;font-weight:600;">&#9719;&nbsp; Valid for ${escapeHtml(validity)} minutes</p>
    </td>
  </tr>
</table>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
  style="width:100%;margin-top:16px;background:${C.noteBg};border:1px solid ${C.noteBorder};border-radius:10px;">
  <tr>
    <td style="padding:14px 18px;color:${C.green};font-size:13px;line-height:20px;text-align:center;">
      &#128737;&nbsp; For your security, never share this OTP with anyone, including Dhan Gold &amp; Silver staff.
    </td>
  </tr>
</table>`;

  return buildEmailBody({
    eyebrow,
    title,
    name: name || "Customer",
    messageHtml: `<div>${intro}</div>${otpBlock}`,
    showSignOff: true,
    sanitize: false,
    box: false,
    align: "center",
  });
}

// ---------------------------------------------------------------------------
// Outer page
// Branding fields used (all optional):
//   header.logoUrl, header.companyName
//   footer.companyName, addressLine1, addressLine2, copyrightText, helpUrl, website
//   social: { youtube, instagram, x, facebook, linkedin }
// Social icons are PNGs at EMAIL_ASSETS_URL/icons/<name>.png (48x48, white glyph).
// ---------------------------------------------------------------------------
function buildBrandedEmail(bodyHtml, branding) {
  const header = branding?.header || {};
  const footer = branding?.footer || {};
  const social = branding?.social || {};

  const company = escapeHtml(
    header.companyName || footer.companyName || "Dhan Gold & Silver",
  );
const rawLogo = header.logoImageUrl || header.logoUrl || null;
  const logoUrl = rawLogo ? escapeHtml(rawLogo) : null;
  const address = [footer.addressLine1, footer.addressLine2]
    .filter(Boolean)
    .map(escapeHtml)
    .join(", ");
  const helpUrl = escapeHtml(footer.helpUrl || footer.website || "#");
  const copyright = escapeHtml(
    footer.copyrightText ||
      `\u00A9 ${new Date().getFullYear()} ${footer.companyName || "Dhan Gold & Silver"}. All rights reserved.`,
  );
  const assets = (process.env.EMAIL_ASSETS_URL || "").replace(/\/$/, "");

  const socialItems = ["youtube", "instagram", "x", "facebook", "linkedin"]
    .filter((k) => social[k])
    .map(
      (k) => `
      <td style="padding:0 6px;">
        <a href="${escapeHtml(social[k])}" style="text-decoration:none;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
            <td align="center" valign="middle" width="40" height="40"
              style="width:40px;height:40px;background:${C.green};border-radius:20px;">
              <img src="${assets}/icons/${k}.png" width="18" height="18" alt="${k}" style="display:block;border:0;">
            </td>
          </tr></table>
        </a>
      </td>`,
    )
    .join("");

  const smallCard = (inner) => `
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
    style="width:100%;margin-top:14px;background:#ffffff;border:1px solid ${C.border};border-radius:16px;">
    <tr><td style="padding:20px 24px;">${inner}</td></tr>
  </table>`;

  // "---- Follow Us ----"
  const followTitle = `
  <table role="presentation" align="center" cellspacing="0" cellpadding="0" border="0"><tr>
    <td style="width:50px;border-top:1px solid ${C.goldLine};font-size:0;line-height:0;">&nbsp;</td>
    <td style="padding:0 14px;color:${C.green};font-size:15px;font-weight:600;">Follow Us</td>
    <td style="width:50px;border-top:1px solid ${C.goldLine};font-size:0;line-height:0;">&nbsp;</td>
  </tr></table>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light">
  <title>${company}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:${C.page};font-family:${FONT};color:#1f2937;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background:${C.page};">
  <tr>
    <td align="center" style="padding:40px 12px;">
      <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;">

        <!-- LOGO -->
        <tr>
          <td align="center" style="padding:0 0 30px;">
            ${
              logoUrl
                ? `<img src="${logoUrl}" alt="${company}" height="60" style="display:block;height:60px;width:auto;border:0;">`
                : `<span style="color:${C.green};font-size:24px;font-weight:700;letter-spacing:1px;">${company.toUpperCase()}</span>`
            }
          </td>
        </tr>

        <!-- MAIN CARD -->
        <tr>
          <td style="background:${C.card};border:1px solid ${C.goldLine};border-radius:28px;padding:48px 44px 44px;">
            ${bodyHtml || ""}
          </td>
        </tr>

        <!-- NEED ASSISTANCE -->
        <tr><td>${smallCard(`
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
            <td width="70" align="center" valign="middle" style="border-right:1px solid ${C.border};font-size:32px;color:${C.green};">&#127911;</td>
            <td style="padding-left:24px;">
              <p style="margin:0;color:${C.green};font-size:17px;font-weight:600;">Need assistance?</p>
              <p style="margin:3px 0 5px;color:#6b7280;font-size:13px;">Have questions about your Dhan account?</p>
              <a href="${helpUrl}" style="color:${C.green};font-size:13px;font-weight:600;text-decoration:underline;">Visit our Help Center &rarr;</a>
            </td>
          </tr></table>`)}</td></tr>

        <!-- FOLLOW US -->
        ${
          socialItems
            ? `<tr><td>${smallCard(`
          ${followTitle}
          <p style="margin:6px 0 14px;text-align:center;color:#6b7280;font-size:13px;">Stay connected with ${company}</p>
          <table role="presentation" align="center" cellspacing="0" cellpadding="0" border="0"><tr>${socialItems}</tr></table>`)}</td></tr>`
            : ""
        }

        <!-- ADDRESS -->
        ${
          address
            ? `<tr><td>${smallCard(`
          <p style="margin:0;text-align:center;color:${C.green};font-size:15px;font-weight:600;">${escapeHtml(footer.companyName || "Dhan Gold & Silver")}</p>
          <p style="margin:6px 0 0;text-align:center;color:#6b7280;font-size:12px;line-height:19px;">&#128205;&nbsp; ${address}</p>`)}</td></tr>`
            : ""
        }

        <!-- FOOTER -->
        <tr>
          <td align="center" style="padding:6px 10px 0;">
            ${diamondDivider("16px auto 14px")}
            <p style="margin:0;color:#111827;font-size:13px;">${copyright}</p>
          </td>
        </tr>

      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

module.exports = {
  buildBrandedEmail,
  buildEmailBody,
  buildOtpEmailBody,
  escapeHtml,
  EMAIL_EYEBROWS,
};
