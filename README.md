# Joy Marie Vietnam Webinar Registration Relay

This flat, GitHub-ready Vercel project forwards validated, future webinar registration requests to the existing GoHighLevel inbound webhook. Your original GHL automations and custom field mappings stay unchanged. It does not replace the landing page.

## 1. Create a private GitHub repository (no Terminal)

1. Extract this ZIP on your Mac.
2. Visit https://github.com/new and create a **Private** repository, e.g. `joymarie-vietnam-webinar`.
3. In the new repository, select **uploading an existing file** (or **Add file > Upload files**).
4. Drag the extracted **contents**, not the containing folder or the ZIP, into the upload area. Your root should contain `index.js`, `register.js`, `register.test.mjs`, `package.json`, `vercel.json`, and this README. All are individual files; no folder upload is required. Keep `.gitignore` if visible; it is a convenience file only. On Mac, Command+Shift+. shows hidden files.
5. Commit the files. Never upload a real webhook URL, token, .env file, or GHL contact data.

The website TXT file is separate: paste it into GHL, not GitHub.

## 2. Import into Vercel

1. Go to https://vercel.com/new and select **Import** next to the repository. Connect GitHub and grant Vercel access to this repository if prompted.
2. Recommended settings: Framework Preset **Hono** (auto-detected or select Hono), Root Directory **./** (repository root), Node.js **24.x**, no custom build command, default Output Directory and Install Command. Vercel installs the Hono dependency automatically. If replacing the previous version, remove the old api/, public/, and tests/ folders, and clear any previous custom output directory override (public).
3. Deploy. A production HTTPS URL is created; e.g. `https://YOUR-PROJECT.vercel.app`. Open the stable production URL shown in the project's Domains/Deployment area. It should show a small service page (this alone is not proof of webhook readiness).
4. The public API route is `https://YOUR-PROJECT.vercel.app/api/register`. It is not designed to be opened directly in a browser (GET is rejected).

Vercel Hobby is limited to personal/non-commercial use; for a business webinar use a suitable commercial plan. Review Vercel's rate limit pricing and usage before enabling.

## 3. Configure rate limiting BEFORE enabling registrations

In the Vercel project dashboard, open **Firewall > Configure > + New Rule**.
- Rule name: Webinar registration limit
- IF Request Path **Equals** `/api/register`
- THEN **Rate Limit**, Fixed Window
- Time Window: 60 seconds
- Request Limit: 10 requests
- Key: IP (source IP)
- Action when exceeded: Too Many Requests (429), not Log
- Save Rule > Review Changes > Publish to production.

The rule counts matching requests, including OPTIONS preflights. The window is per Vercel region, not a global quota. The API checks the exact request path and does not claim to verify that this dashboard rule exists. Do not enable registrations until the WAF rule is active.
Docs: https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting

## 4. Environment Variables

Open Vercel **Project > Settings > Environment Variables** and add these for **Production** only:

| Name | Value |
|---|---|
| GHL_WEBHOOK_URL | Paste the exact existing LeadConnector inbound webhook URL from your GHL workflow. Use Secret visibility if offered. |
| REGISTRATION_ENABLED | true (only AFTER publishing the rate limit rule) |
| ALLOWED_ORIGINS | https://www.joymariellc.com,https://joymariellc.com |

ALLOWED_ORIGINS is optional because the two domains are already the server default.

Do not add a NEXT_PUBLIC_ prefix, store the webhook in the repo, or put it into the landing page. Redeploy production after setting variables (existing deployments do not automatically receive new values). Production should be publicly accessible to website visitors; do not enable login protection on the production API. Preview deployments may remain protected.

## 5. Update GHL landing page

Open the separate **vietnam-webinar-website-vercel.txt**. Find:
```js
const REGISTRATION_ENDPOINT = "https://YOUR-VERCEL-PROJECT.vercel.app/api/register";
```
Replace the placeholder with your actual stable Vercel production URL, ending in `/api/register`. Paste the entire TXT file into the existing GHL Custom HTML widget and publish the page.
Do not add the new code as a second widget or keep the old registration iframe.

## 6. Verify with a controlled test

Use an email and phone you control. Select a future session on the published landing page. Check the GHL contact, workflow history and confirmation email; a 2xx webhook response only means GHL accepted the request. Check all existing reminder branches and their schedule values. Avoid sending duplicate reminders from the old form.

| Vietnam schedule | UTC timestamp |
|---|---|
| 2027-01-06 at 7:00 AM | 2027-01-06T00:00:00.000Z |
| 2027-02-03 at 7:00 AM | 2027-02-03T00:00:00.000Z |
| 2027-03-03 at 7:00 AM | 2027-03-03T00:00:00.000Z |

The webinar_schedule string remains exactly `2027-01-06 | 7:00 AM Vietnam time` (and the same format for February/March). The backend also sends webinar_date, webinar_time_vietnam, webinar_datetime_utc, webinar_timezone, full_name, first_name, last_name, email, optional phone, lead_source, and registration_id. When phone is blank, the property is omitted; avoid clearing an existing phone in GHL. Phone is optional, and the registration form does not collect SMS consent.
Both the landing page and backend reject expired or unannounced dates. To add new dates, update ANNOUNCED_SESSIONS in both the landing page and register.js.
Contact-level custom fields retain the most recent session. Multiple bookings for one contact need separate booking records or appropriate workflow deduplication.

## Security and limitations

The server allows only the configured browser origins, validates the date and input, rejects the honeypot field, limits request body size, uses a fixed HTTPS LeadConnector webhook host, rejects redirects, and requires an enabled configuration. Origin checks and honeypots are not strong bot authentication; the separate WAF rule reduces abuse. Rate limiting in a WAF is approximate across regions. For larger campaigns, add verified CAPTCHA and persistent deduplication. No webhook response body or secret is sent to browsers. No contact details are logged by this code. Do not log request bodies in external tools. The registration handler was tested with mocked webhook requests; the Hono adapter was syntax-checked. Actual dependency installation, Vercel deployment, WAF, and GHL workflow behavior have not been tested live.

References:
- https://vercel.com/docs/git
- https://vercel.com/docs/frameworks/backend/hono
- https://vercel.com/docs/environment-variables
- https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting
