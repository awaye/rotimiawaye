// Step 1 of the editor login: send the editor to GitHub to sign in.
// Needs GITHUB_CLIENT_ID in the Netlify environment (see SETUP-CMS.md).
const crypto = require("crypto");

exports.handler = async () => {
  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId) {
    return { statusCode: 500, body: "GITHUB_CLIENT_ID is not set in Netlify." };
  }
  const state = crypto.randomBytes(16).toString("hex");
  const params = new URLSearchParams({ client_id: clientId, scope: "repo,user", state });
  return {
    statusCode: 302,
    headers: {
      Location: "https://github.com/login/oauth/authorize?" + params.toString(),
      "Set-Cookie": `oauth_state=${state}; HttpOnly; Secure; SameSite=Lax; Path=/api; Max-Age=600`,
      "Cache-Control": "no-store",
    },
    body: "",
  };
};
