# Lovely Looks (full stack)

Single Next.js (App Router) application: website, REST API, authentication, gallery and email.
Replaces the separate `shop-f` (Next.js) and `shop-b` (Express) projects.

## Setup
    npm install
    cp .env.example .env.local    # then fill in values
    npm run dev                   # http://localhost:3000

Node 20.9 or newer.

## Environments
`APP_ENV` decides what the app may touch. Unset, it follows Vercel (`production`, or `staging` for
previews) and is otherwise `development`.

| | development | test | staging | production |
|---|---|---|---|---|
| Database | name ends `_dev`, `_test` or `_staging`, or localhost | localhost only | same as development | any |
| Uploads go to | `nonprod/gallery` | `nonprod/gallery` | `nonprod/gallery` | `gallery` |
| Deletes real media | never | never | never | yes |
| Email goes to | `EMAIL_TEST_RECIPIENT`, else nowhere | same | same | the business inbox |

The live data is in the `test` database; the guard refuses it outside production.

To try the app with no real services (in-memory database, fake credentials):

    npm run build && npm run start:sandbox    # http://localhost:3200

First-time development database (both write only to your `_dev` database):

    npm run seed:users -- admin you@example.com --apply
    SOURCE_MONGO_URI=... npm run db:copy-gallery            # preview
    SOURCE_MONGO_URI=... npm run db:copy-gallery -- --apply

## Environment variables
| Variable | Scope | Purpose |
|---|---|---|
| APP_ENV | server | environment, see above |
| MONGO_URI | server | MongoDB Atlas |
| CLOUDINARY_CLOUD_NAME / _API_KEY / _API_SECRET | server | uploads and deletes |
| RESEND_API_KEY | server | booking and contact email |
| EMAIL_TEST_RECIPIENT | server | non-production mail target |
| SESSION_SECRET | server | signs login cookies, 32+ characters |
| NEXT_PUBLIC_GOOGLE_CLIENT_ID | public, also checked on the server | Google sign-in |
| NEXT_PUBLIC_SITE_URL | public, optional | canonical URLs; defaults to https://www.lovelylooks.in |
| NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME | public, optional | the default is fine |
| SOURCE_MONGO_URI, BACKUP_PASSPHRASE | scripts only | backup and copy |

`NEXT_PUBLIC_*` values and policy page visibility are fixed at build time.

## Commands
    npm run dev | build | start
    npm run lint | typecheck
    npm test                    # unit + API tests (in-memory MongoDB)
    npm run build && npm run test:e2e    # browser tests in installed Edge (E2E_CHANNEL=chrome)
    npm run seed:users -- admin you@example.com [--apply]
    npm run db:migrate-categories [-- --apply]
    npm run import:cloudinary [-- --apply]

    npm run db:backup
    npm run db:restore -- backups/<folder>/database.enc [--apply]

Scripts read `.env.local` and only change data when given `--apply`.

## Layout
    app/(site)/          customer pages (header, footer, providers via its layout)
    app/api/             route handlers (thin)
    src/components/      UI, unchanged from the old frontend
    src/context/         client auth state
    src/server/          env, db, models, services, auth, http helpers (server only)
    tests/  scripts/  docs/

## Admin panel
`/admin`, signed in with a Google account listed in `allowedusers` (`npm run seed:users`). Editors manage
the gallery and content; administrators also manage settings, accounts and permanent deletion.
Admin sessions last 7 days. Every admin API is in `src/server/admin/router.ts`.

**Before the first deployment of the admin panel**, create categories from the existing image types
(adds a field only; dry run unless `--apply`; back up first):

    npm run db:migrate-categories [-- --apply]
    # production: APP_ENV=production MONGO_URI=... npm run db:migrate-categories -- --apply

Photographs upload directly to Cloudinary with a server signature, so the Vercel body limit does not
apply (10 MB per photo).

Security, deployment and recovery: [docs/SECURITY_STABILIZATION_REPORT.md](docs/SECURITY_STABILIZATION_REPORT.md).
See [docs/MIGRATION_REPORT.md](docs/MIGRATION_REPORT.md) for the audit, deployment and rollback.

## Assistant, lookbooks, albums and availability

- **Beauty assistant** (Settings → Beauty Assistant). Guided questions come from categories and tags: give each a *dimension* (service, occasion, technique, hairstyle, style…). Set `GROQ_API_KEY` and `GROQ_MODEL` on the server so typed messages are understood; without them, or when Groq fails, simple name matching is used. Pick a current model from https://console.groq.com/docs/models.
- **Lookbook** (`/lookbook`): kept in the browser for visitors, in favourites for signed-in customers. It is stored on the server only when shared.
- **Albums and Before & After**: tabs in Gallery Management. A comparison needs the permission checkbox before it can be published.
- **Availability** (Enquiries & Appointments → Availability). Off until you switch it on. Only confirmed bookings (and, optionally, pending ones) use capacity; customers can never confirm a date themselves.
- Gallery filters are shareable links, for example `/gallery?occasion=wedding&style=traditional`.
