// Step 1 of the editor login: send the editor to GitHub to sign in.
// Needs GITHUB_CLIENT_ID in Cloudflare Pages environment variables.

function randomHex(bytes) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function onRequestGet({ env }) {
  const clientId = env.GITHUB_CLIENT_ID;
  if (!clientId) {
    return new Response("GITHUB_CLIENT_ID is not set in Cloudflare Pages.", { status: 500 });
  }
  const state = randomHex(16);
  const params = new URLSearchParams({ client_id: clientId, scope: "repo,user", state });
  return new Response(null, {
    status: 302,
    headers: {
      Location: "https://github.com/login/oauth/authorize?" + params.toString(),
      "Set-Cookie": `oauth_state=${state}; HttpOnly; Secure; SameSite=Lax; Path=/api; Max-Age=600`,
      "Cache-Control": "no-store",
    },
  });
}
