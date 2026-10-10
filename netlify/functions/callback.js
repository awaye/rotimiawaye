// Step 2 of the editor login: GitHub sends the editor back here with a code.
// We swap the code for an access token and hand it to the editor window.
// Needs GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in the Netlify environment.

function allowedOrigins() {
  const fromEnv = (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const site = process.env.URL ? [new URL(process.env.URL).origin] : [];
  return [...new Set([...fromEnv, ...site, "https://rotimiawaye.com"])];
}

function page(status, message, token) {
  const payload = token
    ? "authorization:github:success:" + JSON.stringify({ token, provider: "github" })
    : "authorization:github:error:" + JSON.stringify({ message });
  // JSON inside a <script>: make sure nothing can close the tag early.
  const safePayload = JSON.stringify(payload).replace(/</g, "\\u003c");
  const safeOrigins = JSON.stringify(allowedOrigins()).replace(/</g, "\\u003c");
  const html = `<!doctype html><html><body><script>
(function () {
  var allowed = ${safeOrigins};
  function receive(e) {
    if (allowed.indexOf(e.origin) === -1) { return; }
    window.opener.postMessage(${safePayload}, e.origin);
    window.removeEventListener("message", receive, false);
  }
  window.addEventListener("message", receive, false);
  window.opener.postMessage("authorizing:github", "*");
})();
</script><p>${token ? "Signed in. You can close this window." : "Sign-in failed. You can close this window."}</p></body></html>`;
  return {
    statusCode: status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    body: html,
  };
}

exports.handler = async (event) => {
  const { code, state } = event.queryStringParameters || {};
  const cookie = (event.headers && (event.headers.cookie || event.headers.Cookie)) || "";
  const saved = (cookie.match(/(?:^|;\s*)oauth_state=([a-f0-9]+)/) || [])[1];

  if (!code || !state || !saved || state !== saved) {
    return page(400, "The sign-in session expired. Please close this window and try again.");
  }
  if (!process.env.GITHUB_CLIENT_ID || !process.env.GITHUB_CLIENT_SECRET) {
    return page(500, "GitHub sign-in is not set up yet.");
  }
  try {
    const res = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code,
      }),
    });
    const data = await res.json();
    if (!data.access_token) {
      return page(401, data.error_description || data.error || "GitHub did not return a token.");
    }
    return page(200, "", data.access_token);
  } catch (err) {
    return page(502, "Could not reach GitHub. Please try again.");
  }
};
