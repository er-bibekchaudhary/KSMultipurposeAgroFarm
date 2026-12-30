# KSMultipurposeAgroFarm
Farm site

## Cloudflare Pages activities

Use the repository root as the Cloudflare Pages project root and `html` as the build output directory. The repository-level `functions/api/services.js` serves `/api/services`.
Add a D1 binding named `DB` for database `db_ks_farm` (`a6d76170-7cb3-4c83-8ad4-e768569e0b7c`). The `Activity1.html` page fetches active rows from the `services` table through this endpoint.
