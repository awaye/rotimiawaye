// Handles both website forms ('enquiry' and 'bwpp-download') via Resend.
// Environment variables in Cloudflare Pages:
//   RESEND_API_KEY     (required)
//   RESEND_FROM        (optional, default: "Rotimi Awaye <me@rotimiawaye.com>")
//   NOTIFY_EMAIL       (optional, default: "me@rotimiawaye.com")
//   RESEND_SEGMENT_ID  (optional, segment ID for BWPP v1.1 opt-in contacts)

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(form, key, max = 500) {
  const val = form.get(key);
  if (typeof val !== "string") return "";
  return val.trim().slice(0, max);
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function redirect(request, path) {
  return Response.redirect(new URL(path, request.url).toString(), 303);
}

function errorPage(status, title, body) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escHtml(title)} | Rotimi Awaye</title><style>body{font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:12vh auto;padding:0 24px;color:#111;line-height:1.6}a{color:#111}</style></head><body><h1>${escHtml(title)}</h1><p>${body}</p><p><a href="javascript:history.back()">Go back</a> &middot; <a href="/">Home</a></p></body></html>`;
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function sendResendEmail(apiKey, payload) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Resend email failed (${res.status}): ${errText}`);
  }
  return res.json();
}

async function addOptInContact(apiKey, segmentId, { email, name }) {
  if (!segmentId) return;
  const parts = name.split(/\s+/).filter(Boolean);
  const firstName = parts[0] || "";
  const lastName = parts.slice(1).join(" ");

  const createRes = await fetch("https://api.resend.com/contacts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      first_name: firstName,
      last_name: lastName,
      unsubscribed: false,
      segments: [{ id: segmentId }],
    }),
  });

  if (createRes.ok) return;

  // If the contact already exists, ensure they are added to the v1.1 segment.
  await fetch(
    `https://api.resend.com/contacts/${encodeURIComponent(email)}/segments/${encodeURIComponent(segmentId)}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
    }
  );
}

function buildBwppAutoReply(name) {
  const firstName = name.split(/\s+/).filter(Boolean)[0] || "there";
  const zipUrl =
    "https://rotimiawaye.com/assets/downloads/bwpp-v1.0/Before-We-Press-Play-v1.0-Editable-Toolkit.zip";
  const zenodoUrl = "https://doi.org/10.5281/zenodo.24854453";
  const siteUrl = "https://rotimiawaye.com";
  const letsTalkUrl = "https://rotimiawaye.com/lets-talk/";
  const linkedinUrl = "https://www.linkedin.com/in/awayerotimiadeniyi";

  const text = [
    `Hi ${firstName},`,
    "",
    "Thank you for downloading Before We Press Play (v1.0, BWPP-OP1.0:1226). Here is a direct copy of the editable toolkit so you always have it to hand.",
    "",
    "Download the editable v1.0 ZIP toolkit (.docx and .pdf, hosted on rotimiawaye.com):",
    zipUrl,
    "",
    "Permanent archive and citation record on Zenodo (DOI 10.5281/zenodo.24854453):",
    zenodoUrl,
    "",
    "Where to start:",
    "For a simple, low-risk internal tool, begin with the One-Page Brief (15 to 20 minutes) alongside the KlaraGrid worked example.",
    "For Limited or High Risk systems, work through the five-page Full Decision Record.",
    "",
    "Everything in the pack is free to use and adapt under CC BY 4.0, and your completed Decision Records remain your own confidential property.",
    "",
    "If you are working through a live AI rollout or want a second pair of eyes on a decision record, just hit reply. I read every email.",
    "",
    "Warm regards,",
    "",
    "Rotimi Awaye",
    "AI Governance, Safety and Education | Co-Founder, Kini AI",
    `Website: ${siteUrl}`,
    `LinkedIn: ${linkedinUrl}`,
    `Start a conversation: ${letsTalkUrl}`,
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#F5F5F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111111;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F5F5F5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:580px;background-color:#FFFFFF;border:1px solid #E5E5E5;border-radius:10px;">
          <tr>
            <td style="padding:36px 32px 32px 32px;font-size:15px;line-height:1.7;color:#1A1A1A;">
              <p style="margin:0 0 20px 0;font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:#666666;">Before We Press Play &middot; v1.0 (BWPP-OP1.0:1226)</p>

              <p style="margin:0 0 18px 0;">Hi ${escHtml(firstName)},</p>

              <p style="margin:0 0 24px 0;">Thank you for downloading Before We Press Play. I have kept a direct copy of the editable toolkit below so you always have it to hand.</p>

              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px 0;">
                <tr>
                  <td align="center" bgcolor="#FF9248" style="border-radius:6px;">
                    <a href="${zipUrl}" target="_blank" rel="noopener" style="display:inline-block;padding:14px 24px;font-size:15px;font-weight:600;color:#000000;text-decoration:none;">Download v1.0 ZIP toolkit (.docx + .pdf)</a>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 26px 0;font-size:13px;line-height:1.55;color:#5A6166;">Direct download from rotimiawaye.com (2.1 MB ZIP containing the Manual, Full Decision Record, One-Page Brief, and KlaraGrid Worked Example).</p>

              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 28px 0;background-color:#F2F2F2;border-radius:6px;">
                <tr>
                  <td style="padding:16px 18px;font-size:14px;line-height:1.6;color:#2A2E31;">
                    Need the permanent citation or open-access archive?<br>
                    <a href="${zenodoUrl}" target="_blank" rel="noopener" style="color:#000000;text-decoration:underline;">View the Zenodo record (DOI 10.5281/zenodo.24854453)</a>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 8px 0;font-size:13px;letter-spacing:0.06em;text-transform:uppercase;color:#5A6166;">Where to start</p>

              <p style="margin:0 0 14px 0;">For a simple, low-risk internal tool, begin with the One-Page Brief (15 to 20 minutes) alongside the KlaraGrid worked example.</p>

              <p style="margin:0 0 22px 0;">For Limited or High Risk systems, work through the five-page Full Decision Record.</p>

              <p style="margin:0 0 22px 0;">Everything in the pack is free to use and adapt under CC BY 4.0, and your completed Decision Records remain your own confidential property.</p>

              <p style="margin:0 0 28px 0;">If you are working through a live AI rollout or want a second pair of eyes on a decision record, just hit reply. I read every email.</p>

              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #E5E5E5;">
                <tr>
                  <td style="padding-top:22px;font-size:14px;line-height:1.65;color:#3A3F43;">
                    <p style="margin:0 0 10px 0;color:#1A1A1A;">Warm regards,</p>
                    <p style="margin:0 0 2px 0;font-size:15px;font-weight:600;color:#000000;">Rotimi Awaye</p>
                    <p style="margin:0 0 10px 0;font-size:13px;color:#5A6166;">AI Governance, Safety and Education &middot; Co-Founder, Kini AI</p>
                    <p style="margin:0;font-size:13px;">
                      <a href="${siteUrl}" target="_blank" rel="noopener" style="color:#111111;text-decoration:underline;">rotimiawaye.com</a>
                      &nbsp;&middot;&nbsp;
                      <a href="${linkedinUrl}" target="_blank" rel="noopener" style="color:#111111;text-decoration:underline;">LinkedIn</a>
                      &nbsp;&middot;&nbsp;
                      <a href="${letsTalkUrl}" target="_blank" rel="noopener" style="color:#111111;text-decoration:underline;">Let's Talk</a>
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { text, html };
}

export async function onRequestPost({ request, env }) {
  let form;
  try {
    form = await request.formData();
  } catch {
    return errorPage(400, "Invalid submission", "Please go back and try submitting the form again.");
  }

  const formName = clean(form, "form-name", 64);
  const botField = clean(form, "bot-field", 200);

  if (formName !== "enquiry" && formName !== "bwpp-download") {
    return errorPage(400, "Unknown form", "Please go back and submit from the website form.");
  }

  const successPath =
    formName === "bwpp-download" ? "/before-we-press-play/download/" : "/lets-talk/thanks/";

  // Honeypot triggered: silently accept without sending emails.
  if (botField) {
    return redirect(request, successPath);
  }

  const apiKey = env.RESEND_API_KEY;
  const from = env.RESEND_FROM || "Rotimi Awaye <me@rotimiawaye.com>";
  const notifyTo = env.NOTIFY_EMAIL || "me@rotimiawaye.com";

  if (formName === "enquiry") {
    const reason = clean(form, "reason", 120);
    const name = clean(form, "name", 120);
    const email = clean(form, "email", 200);
    const organisation = clean(form, "organisation", 160);
    const message = clean(form, "message", 5000);

    if (!name || !EMAIL_RE.test(email) || !message) {
      return errorPage(
        400,
        "Missing required details",
        "Please enter your name, a valid email address, and your message."
      );
    }

    if (!apiKey) {
      console.error("RESEND_API_KEY is missing.");
      return errorPage(
        503,
        "Form temporarily unavailable",
        `Please email directly at <a href="mailto:${escHtml(notifyTo)}">${escHtml(notifyTo)}</a>.`
      );
    }

    const text = [
      "New enquiry from rotimiawaye.com",
      "",
      `Reason: ${reason || "Not specified"}`,
      `Name: ${name}`,
      `Email: ${email}`,
      `Organisation: ${organisation || "Not provided"}`,
      "",
      "Message:",
      message,
    ].join("\n");

    const html = `<div style="font-family:system-ui,-apple-system,sans-serif;line-height:1.6;color:#111;">
<p><strong>New enquiry from rotimiawaye.com</strong></p>
<p><strong>Reason:</strong> ${escHtml(reason || "Not specified")}<br>
<strong>Name:</strong> ${escHtml(name)}<br>
<strong>Email:</strong> <a href="mailto:${escHtml(email)}">${escHtml(email)}</a><br>
<strong>Organisation:</strong> ${escHtml(organisation || "Not provided")}</p>
<p><strong>Message:</strong><br>${escHtml(message).replace(/\n/g, "<br>")}</p>
</div>`;

    try {
      await sendResendEmail(apiKey, {
        from,
        to: [notifyTo],
        reply_to: email,
        subject: `[rotimiawaye.com] ${reason || "Enquiry"} from ${name}`,
        text,
        html,
      });
    } catch (err) {
      console.error(err);
      return errorPage(
        502,
        "Could not send your message",
        `Something went wrong sending the form. Please email directly at <a href="mailto:${escHtml(notifyTo)}">${escHtml(notifyTo)}</a>.`
      );
    }

    return redirect(request, successPath);
  }

  // bwpp-download form
  const useCase = clean(form, "use_case", 160);
  const name = clean(form, "name", 120);
  const email = clean(form, "email", 200);
  const organisation = clean(form, "organisation", 160);
  const version = clean(form, "framework-version", 64) || "BWPP-OP1.0:1226";
  const optedIn = clean(form, "updates_opt_in", 16).toLowerCase() === "yes";

  if (!name || !EMAIL_RE.test(email)) {
    return errorPage(
      400,
      "Missing required details",
      "Please enter your name and a valid email address to unlock the toolkit."
    );
  }

  if (apiKey) {
    const adminText = [
      "New Before We Press Play toolkit download",
      "",
      `Version: ${version}`,
      `Use case: ${useCase || "Not specified"}`,
      `Name: ${name}`,
      `Email: ${email}`,
      `Organisation: ${organisation || "Not provided"}`,
      `v1.1 updates opt-in: ${optedIn ? "Yes" : "No"}`,
    ].join("\n");

    const adminHtml = `<div style="font-family:system-ui,-apple-system,sans-serif;line-height:1.6;color:#111;">
<p><strong>New Before We Press Play toolkit download</strong></p>
<p><strong>Version:</strong> ${escHtml(version)}<br>
<strong>Use case:</strong> ${escHtml(useCase || "Not specified")}<br>
<strong>Name:</strong> ${escHtml(name)}<br>
<strong>Email:</strong> <a href="mailto:${escHtml(email)}">${escHtml(email)}</a><br>
<strong>Organisation:</strong> ${escHtml(organisation || "Not provided")}<br>
<strong>v1.1 updates opt-in:</strong> ${optedIn ? "Yes" : "No"}</p>
</div>`;

    const autoReply = buildBwppAutoReply(name);

    const tasks = [
      sendResendEmail(apiKey, {
        from,
        to: [notifyTo],
        reply_to: email,
        subject: `[BWPP download] ${name}${organisation ? ` (${organisation})` : ""}`,
        text: adminText,
        html: adminHtml,
      }),
      sendResendEmail(apiKey, {
        from,
        to: [email],
        reply_to: notifyTo,
        subject: "Your Before We Press Play (v1.0) toolkit",
        text: autoReply.text,
        html: autoReply.html,
      }),
    ];

    if (optedIn && env.RESEND_SEGMENT_ID) {
      tasks.push(addOptInContact(apiKey, env.RESEND_SEGMENT_ID, { email, name }));
    }

    const results = await Promise.allSettled(tasks);
    for (const r of results) {
      if (r.status === "rejected") {
        console.error("BWPP submit task error:", r.reason);
      }
    }
  } else {
    console.error("RESEND_API_KEY is missing; skipping email dispatch for bwpp-download.");
  }

  return redirect(request, successPath);
}
