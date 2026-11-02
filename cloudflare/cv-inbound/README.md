# rabotka-cv-inbound

Cloudflare Email Worker for CV forwarding. Each Rabotka Business organisation has its own address, `<token>@cv.rabotka.work`. Mails sent there come here, and the Worker posts their attachments to `POST /api/v1/public/inbound-mail` on the production backend. The business then picks the CVs in « Analyse de CV ».

The root domain's mail (for example `contact@rabotka.work`) is untouched: only the `cv.rabotka.work` subdomain is routed.

## Set up once

1. **Shared secret.** Generate one, for example with `openssl rand -hex 32`. Then:
   - Put it in Vault, in the production backend secret, as `INBOUND_MAIL_SECRET`. Redeploy the backend.
   - Give the Worker the same value: `npx wrangler secret put INBOUND_SECRET`.
2. **Deploy the Worker:** `npm install`, then `npx wrangler deploy`. Run this from this folder, logged in to the Cloudflare account that holds `rabotka.work` (`npx wrangler login`).
3. **Email Routing on the subdomain.** In the Cloudflare dashboard, open `rabotka.work` → Email → Email Routing:
   - Add the subdomain `cv.rabotka.work` (Settings → Subdomains). Cloudflare adds its MX and SPF records for that subdomain only.
   - Under Routing rules, set the catch-all for `cv.rabotka.work` to « Send to a Worker » → `rabotka-cv-inbound`.
4. **Test.** Send a mail with a PDF to the address shown in Organisation, from one of your own addresses. It should appear within a minute in Analyse de CV → « Depuis vos e-mails ».

## Logs

`npx wrangler tail` shows each mail as it is handled.
