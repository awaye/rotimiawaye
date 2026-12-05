// Step 2 of the editor login: GitHub sends the editor back here with a code.
// We swap the code for an access token and hand it to the editor window.
// Needs GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in Cloudflare Pages environment variables.

function allowedOrigins(env, requestUrl) {
  const fromEnv = (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const current = requestUrl ? [new URL(requestUrl).origin] : [];
  return [...new Set([...fromEnv, ...current, "https://rotimiawaye.com"])];
}

function page(status, message, token, origins) {
  const payload = token
    ? "authorization:github:success:" + JSON.stringify({ token, provider: "github" })
    : "authorization:github:error:" + JSON.stringify({ message });
  // JSON inside a <script>: make sure nothing can close the tag early.
  const safePayload = JSON.stringify(payload).replace(/</g, "\\u003c");
  const safeOrigins = JSON.stringify(origins).replace(/</g, "\\u003c");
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
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function onRequestGet({ request, env }) {
  const origins = allowedOrigins(env, request.url);
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookie = request.headers.get("cookie") || "";
  const saved = (cookie.match(/(?:^|;\s*)oauth_state=([a-f0-9]+)/) || [])[1];

  if (!code || !state || !saved || state !== saved) {
    return page(400, "The sign-in session expired. Please close this window and try again.", "", origins);
  }
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    return page(500, "GitHub sign-in is not set up yet.", "", origins);
  }
  try {
    const res = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "rotimiawaye-cms",
      },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
      }),
    });
    const data = await res.json();
    if (!data.access_token) {
      return page(401, data.error_description || data.error || "GitHub did not return a token.", "", origins);
    }
    return page(200, "", data.access_token, origins);
  } catch (err) {
    return page(502, "Could not reach GitHub. Please try again.", "", origins);
  }
}
