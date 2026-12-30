# KSMultipurposeAgroFarm
Farm site

## Cloudflare Worker activities

`wrangler.jsonc` configures the ES module Worker to serve static files from `html` and binds D1 as `DB`. The Worker in `src/index.js` serves active rows from the `services` table at `/api/services`; `html/activities.html` displays them.

Deploy from the repository root with `npx wrangler deploy`.

## Activity admin

The unlinked admin page is `/AdminPanel.html`. It lists activities in a table and supports adding, editing, activating/deactivating, and deleting them. The admin API uses D1's `rowid` as the record identity and lets D1 assign it for new rows. Its API requires a signed, HTTP-only session cookie and same-origin write requests; Cloudflare Access is not required. The login page itself is reachable by URL, but database reads and changes through the admin API require authentication.

Deploy the Worker, then set two secrets with `npx wrangler secret put ADMIN_PASSWORD` and `npx wrangler secret put ADMIN_SESSION_SECRET`. Use a unique, high-entropy password (at least 16 characters) and a random session secret of at least 32 characters; do not commit either value. Redeploy with `npx wrangler deploy` after changing the Worker source.
