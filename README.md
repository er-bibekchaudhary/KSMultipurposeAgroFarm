# KSMultipurposeAgroFarm
Farm site

## Cloudflare Worker activities

`wrangler.jsonc` configures the ES module Worker to serve static files from `html` and binds D1 as `DB`. The Worker in `src/index.js` serves active rows from the `services` table at `/api/services`; `html/activities.html` displays them.

Deploy from the repository root with `npx wrangler deploy`.
