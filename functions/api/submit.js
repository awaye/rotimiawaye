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
  const firstName = (name.split(/\s+/).filter(Boolean)[0] || "there");
  const text = [
    `Hi ${firstName},`,
    "",
    "Thank you for downloading Before We Press Play (v1.0, BWPP-OP1.0:1226).",
    "",
    "Here are your direct links whenever you need them again:",
    "",
    "Download page (full ZIP bundle and individual Word and PDF files):",
    "https://rotimiawaye.com/before-we-press-play/download/",
    "",
    "Direct ZIP download (.docx + .pdf):",
    "https://rotimiawaye.com/assets/downloads/bwpp-v1.0/Before-We-Press-Play-v1.0-Editable-Toolkit.zip",
    "",
    "Permanent Zenodo record (DOI 10.5281/zenodo.24854453):",
    "https://doi.org/10.5281/zenodo.24854453",
    "",
    "Where to start:",
    "If you are assessing a simple, low-risk internal tool, begin with the One-Page Brief (15 to 20 minutes) alongside the KlaraGrid worked example. For Limited or High Risk systems, use the five-page Full Decision Record.",
    "",
    "Everything in the pack is free to use and adapt under CC BY 4.0, and your completed Decision Records remain your own confidential property.",
    "",
    "If you are working through a live AI rollout or want a second pair of eyes on a decision record, just hit reply. I read every email.",
    "",
    "Warm regards,",
    "Rotimi Awaye",
    "https://rotimiawaye.com",
  ].join("\n");

  const html = `<!doctype html><html><body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#141414;line-height:1.65;max-width:580px;margin:0 auto;padding:24px 16px;">
<p>Hi ${escHtml(firstName)},</p>
<p>Thank you for downloading Before We Press Play (v1.0, BWPP-OP1.0:1226).</p>
<p>Here are your direct links whenever you need them again:</p>
<ul style="padding-left:20px;">
  <li><a href="https://rotimiawaye.com/before-we-press-play/download/" style="color:#141414;">Download page</a> (full ZIP bundle and individual Word and PDF files)</li>
  <li><a href="https://rotimiawaye.com/assets/downloads/bwpp-v1.0/Before-We-Press-Play-v1.0-Editable-Toolkit.zip" style="color:#141414;">Direct ZIP download (.docx + .pdf)</a></li>
  <li><a href="https://doi.org/10.5281/zenodo.24854453" style="color:#141414;">Permanent Zenodo record</a> (DOI 10.5281/zenodo.24854453)</li>
</ul>
<p>Where to start: if you are assessing a simple, low-risk internal tool, begin with the One-Page Brief (15 to 20 minutes) alongside the KlaraGrid worked example. For Limited or High Risk systems, use the five-page Full Decision Record.</p>
<p>Everything in the pack is free to use and adapt under CC BY 4.0, and your completed Decision Records remain your own confidential property.</p>
<p>If you are working through a live AI rollout or want a second pair of eyes on a decision record, just hit reply. I read every email.</p>
<p>Warm regards,<br>Rotimi Awaye<br><a href="https://rotimiawaye.com" style="color:#141414;">rotimiawaye.com</a></p>
</body></html>`;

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
