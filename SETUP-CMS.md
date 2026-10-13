# One-time setup for the editor

The editor lives at `https://rotimiawaye.com/admin/`. Content is stored in this GitHub repository and
Netlify rebuilds the site whenever it changes. Logging in uses GitHub, so three things need setting up once.

## 1. Create a GitHub OAuth app

On GitHub: **Settings, Developer settings, OAuth Apps, New OAuth App**.

| Field | Value |
|---|---|
| Application name | Rotimi Awaye website editor |
| Homepage URL | `https://rotimiawaye.com` |
| Authorization callback URL | `https://rotimiawaye.com/api/callback` |

Create it, copy the **Client ID**, then click **Generate a new client secret** and copy that too.

## 2. Add the keys to Netlify

Netlify, your site, **Site configuration, Environment variables, Add a variable**. Add two:

- `GITHUB_CLIENT_ID` = the Client ID
- `GITHUB_CLIENT_SECRET` = the client secret

Then trigger a new deploy (**Deploys, Trigger deploy, Deploy site**) so the login function picks them up.

## 3. Give the client access

1. The client creates a free GitHub account.
2. On this repository: **Settings, Collaborators, Add people**. Invite them with **Write** access.
3. They accept the email invitation.

Only people with write access can save changes, whatever they do at the login screen.

## 4. Check it

1. Open `https://rotimiawaye.com/admin/` and choose **Login with GitHub**. Allow pop-ups if the browser asks.
2. Open **Pages, Home**, change a small piece of text and click **Publish, Publish now**.
3. In Netlify, **Deploys** shows a new build. About a minute later the change is live.
4. Open `https://rotimiawaye.com/?edit`, choose **Sign in with GitHub**, change the line under the headline and
   click **Save changes**. This uses the same sign-in as step 1, so no extra setup is needed.

## Netlify settings to confirm

- **Production branch:** `main`.
- **Build command, publish directory and functions folder** come from `netlify.toml`. Leave the Netlify screen blank or matching.
- **Forms:** under **Forms, Settings and notifications**, add `me@rotimiawaye.com` for enquiry emails.

## If something goes wrong

| Symptom | Likely cause |
|---|---|
| Login window opens then closes with no sign-in | Pop-ups blocked, or the callback URL on the OAuth app does not match exactly |
| "GITHUB_CLIENT_ID is not set" | The environment variables were added after the last deploy. Redeploy |
| Login works but saving fails | The account does not have write access to the repository |
| A deploy fails with "BUILD ERROR" | The message names the file and field. A text box was probably left empty or contains a stray quote or colon |
| The site did not change | Check Netlify, Deploys. A failed deploy leaves the previous version live |

Every save is a commit in GitHub's history, so any change can be reverted.
