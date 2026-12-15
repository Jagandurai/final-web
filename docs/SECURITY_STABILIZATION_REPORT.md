# Security and stabilisation report (15 December 2026)

Nothing was deployed, no live data or media was changed, and no credential was rotated.

## 1. Vulnerabilities
| # | Severity | Finding | New app | Live site |
|---|---|---|---|---|
| 1 | **Critical** | Database password in the **public** `shop-b` repository (`test-atlas-connection.js`, all 5 commits) | not present | **open** |
| 2 | **Critical** | Old API trusts `x-user-email`: anyone can upload, edit or delete gallery media | fixed | **open** |
| 3 | High | Development setup pointed at live data, media and inbox | fixed | n/a |
| 4 | Medium | Public gallery API returns uploader email addresses (they help exploit #2) | fixed | open |
| 5 | Medium | Email endpoints: no rate limit, spam protection or HTML escaping | fixed | open |
| 6 | Medium | Failed Cloudinary delete still removed the record (orphaned media) | fixed | open |
| 7 | Low | Upload type checked only in the browser | fixed | open |
| 8 | Low | MongoDB driver advisory | fixed (0 known in `npm audit`) | not reviewed |

**Secret scan.** Both GitHub repositories are public (16 and 5 commits). Searching their histories
for connection strings, API keys, secrets and private keys found only item 1. In the new project,
real values exist only in `.env.local`, which is git-ignored; the database password, Cloudinary
secret, Resend key and session secret appear in no other file, including the build output. Other
pattern matches are placeholders and test values. The Google client ID is public by design; no Google
client secret or JWT secret was found. The secrets were also pasted into an AI chat session, whose
transcript is stored on this computer.

## 2. Fixes implemented
- **Identity** comes only from a signed HttpOnly cookie set after Google verifies the token for your
  client ID. Every privileged route re-reads the staff record; headers, query and body are ignored.
- **Environment guard**, media and email isolation (table in the README).
- Uploader addresses removed from public `GET /api/gallery` and `/api/gallery/:id`.
- Delete keeps the record and returns 500 if Cloudinary fails, so it can be retried.
- Uploads forced to `resource_type: image`; rate limits on uploads (30 per 10 min per staff member),
  favourites (60 per minute per user), sign-in and email.
- Email: server-side format and length checks, hidden spam-trap field, Resend idempotency key
  (identical submissions within a 10-minute window are delivered once).
- `Content-Security-Policy` limited to `frame-ancestors`, `base-uri`, `object-src`, `form-action`.
- Expired session now returns the page to signed out with a message.
- Mongoose 7 to 9 (MongoDB driver 7.9).

## 3. Original backend emergency patch
See [emergency-patch/README.md](../emergency-patch/README.md). Order: change the database password,
then close the write hole.

## 4. Credential rotation checklist
| Done | Credential | How | Then update |
|---|---|---|---|
| [ ] | MongoDB password (first) | Atlas > Database Access | old backend on Vercel, `.env.local` |
| [ ] | Cloudinary API secret | Cloudinary > Settings > API Keys: create new, switch, delete old | same |
| [ ] | Resend API key | Resend > API Keys: create, switch, revoke old | same |
| [ ] | SESSION_SECRET | generate a different one for production | Vercel |

Afterwards: enable GitHub secret scanning, and use separate database users and keys per environment
(a read-only user for backups). The Google client ID needs no rotation.

## 5. Development environment
`.env.local` now sets `APP_ENV=development` and database `lovelylooks_dev` on the same cluster, with
no test email recipient, so forms send nothing. That database starts empty; fill it with the commands
in the README. It was not created or filled by me. Same cluster and credentials means this relies on
the guard; a separate Atlas project and Cloudinary account is stronger.

## 6. Production data protection
- The guard refuses to connect outside production to a database not named `_dev`, `_test` or
  `_staging` (localhost excepted). It trusts the name: never give live data such a name.
- Tests clear inherited credentials, force `APP_ENV=test` and use only in-memory MongoDB.
- Non-production deletes remove only the database record unless the asset is under `nonprod/`.
- Data scripts never update or delete, and write only with `--apply`.
- It does not protect against someone deliberately setting `APP_ENV=production` on a development
  machine, or against Atlas console access.

### Backup and recovery (prepared, not yet run against live data)
| What | How | Restore |
|---|---|---|
| Database, including gallery records | weekly and before any change: `npm run db:backup` (AES-256-GCM) | `db:restore` into a `_dev` database, check counts, then production if needed |
| Media inventory | same command, `cloudinary-inventory.json` (public URLs, unencrypted) | list only |
| Media files | enable Cloudinary > Settings > Backup (check plan limits), or download from the inventory | Cloudinary console restore |
| Configuration | keep environment values in a password manager | re-enter in Vercel |
| Deployment | Vercel keeps earlier deployments | Instant Rollback |
| Code | the new project is **not yet in Git**: create a private repository and push | clone |

`db:restore` only re-inserts missing records. To restore changed records, restore into an empty
database and switch `MONGO_URI`. Keep backups off this computer too, with the passphrase elsewhere.
For an atomic point-in-time copy, use Atlas backups; this script reads collections one after another.

## 7. Existing issues
| Issue | Result |
|---|---|
| Duplicate notifications | fixed: one `ToastContainer` for the site |
| Phone number `908799220` on Contact | **not changed**, awaiting your confirmation (footer and WhatsApp use `9087992990`) |
| Terms, Privacy, Cancellation links | **prepared, still inactive**: drafts at `/terms`, `/privacy`, `/cancellation` outside production. Replace the placeholders in `src/content/policies.ts`, set `approved: true`, rebuild |
| Lint | 0 errors; unused variables removed. Remaining warnings are `<img>` advice and gallery hook patterns, where a change could alter behaviour |
| Social icons | still link to the sites' home pages: send your profile URLs |

**Page audit** (360 and 1440 px, real gallery images, `/`, `/service`, `/gallery`, `/contact`,
`/terms`): no broken images, console errors, horizontal overflow or missing `alt`; internal links
return 200. External links were not requested.

## 8. Authentication verification
Automated: token verification (wrong client, unverified email, invalid token), cookie flags,
tampered and expired cookies, logout, expired session in the browser, staff versus normal versus
deactivated users on every write, forged headers/body/localStorage, cross-origin requests,
favourites per user, rate limit.

Limits: a copied cookie stays valid until it expires (30 days); deactivating staff takes effect at
once, changing `SESSION_SECRET` signs everyone out. Any verified Google account can sign in as a
customer. The Google popup itself is not automated.

## 9. Cloudinary verification
Automated with Cloudinary mocked: type and size validation, authorisation, upload and save failures
with cleanup, delete failure, production media protection. Stored URLs and public IDs are unchanged.
Image replacement does not exist and was not added. A function that times out between upload and save
could leave an orphan; `npm run import:cloudinary` (dry run) lists `gallery/` assets without records.
No real upload or delete was performed.

## 10. Email verification
Only Resend is used. EmailJS was an unused dependency in the old frontend and is gone. Automated with
Resend mocked: validation, escaping, provider errors, rate limit, spam trap, idempotency key,
recipient per environment. **No email was sent.**

Remaining: rate limits are per server instance; the sender `onboarding@resend.dev` normally delivers
only to the Resend account owner, so verify your domain.

## 11. Test results
| Check | Result |
|---|---|
| Type check | passed |
| Unit, API, authentication, authorisation, isolation and data-script tests | 47/47 |
| Browser tests (Edge, desktop and mobile emulation) | 24 passed, 2 skipped by design (desktop-only cases) |
| Production build | passed; drafts 404 in a production build |
| Emergency patch on in-memory database | behaves as described |
| `npm audit` | 0 known vulnerabilities |
| Original versus new API | 36/36 match (timestamps and uploader address masked) |
| Live versus new gallery API, real database, read-only | 4/4 match (uploader address masked) |
| Original versus new screenshots | see below |

Screenshots: titles matched everywhere and text on all but one capture, tablet `/service`, which
matched on rerun. Pixel differences up to 9% arise from slideshows, lazy images and header position;
some exceed the original-against-itself control. The mobile gallery and 404 outliers were inspected.

**Housekeeping:** a server I left running after the last session's smoke test (port 3300, live
settings) was found and stopped. It had received only read requests from my tests.

**Performance and caching:** API responses are `no-store`, so admin changes show immediately and no
private data is cached. The database connection is reused. Image loading was not changed.

## 12. Manual verification still needed (on staging)
- [ ] Google sign-in and logout on desktop and a real phone
- [ ] Admin upload, type change, pin, delete (check the file appears under `nonprod/gallery`)
- [ ] Booking and contact email arrive at the test recipient
- [ ] Favourites survive a reload
- [ ] Safari and Firefox; swipe; native share; offer popup; WhatsApp button
- [ ] Review policy drafts

## 13. Staging deployment
1. Push to a new **private** repository; create a Vercel project (Next.js defaults, Node 20.19+).
2. Variables: `APP_ENV=staging` (set it explicitly: a separate project's main deployment would
   otherwise count as production), `MONGO_URI` ending `/lovelylooks_staging`, its own database user,
   Cloudinary credentials, `RESEND_API_KEY`, `EMAIL_TEST_RECIPIENT`, `SESSION_SECRET`,
   `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.
3. Atlas: network access must allow Vercel.
4. Google Cloud Console > Credentials > your client: add the staging URL under **Authorised
   JavaScript origins**. The popup flow used here needs no redirect URI.
5. Cloudinary: a separate account is preferable; otherwise staging writes under `nonprod/`.
6. No custom domain needed for staging.
7. Verify: `/healthz` shows ok; gallery loads; `POST /api/gallery` without sign-in returns 401. Then
   work through section 12.
8. Rollback: Vercel Instant Rollback.

## 14. Production migration checklist
- [ ] Section 3 and 4 done
- [ ] Backup taken and a test restore checked in a `_dev` database
- [ ] Staging checks passed
- [ ] Vercel production variables: `APP_ENV=production`, `MONGO_URI` as used today (no database name
      means `test`) with the new password, new keys, new `SESSION_SECRET`,
      `NEXT_PUBLIC_SITE_URL=https://www.lovelylooks.in`
- [ ] Google origins include `https://www.lovelylooks.in` (already in use) 
- [ ] Move `www` and apex domains to the new project
- [ ] Set staff `isActive: true` again if you used option A, **only after** the old backend is off
- [ ] Watch logs; keep the old frontend project for rollback
- [ ] Check old backend logs for other callers, then delete or disable that deployment

Rollback: move the domain back. Data formats are unchanged. Keep the old backend patched: an
unpatched rollback reopens finding 2.

## 15. Remaining risks
Findings 1 and 2 stay open on the live site until you act. No script-level Content-Security-Policy.
Per-instance rate limits. No session revocation list. No CAPTCHA. Upload limit is about 4 MB on
Vercel. Nothing has yet run on Vercel or against real Google sign-in, uploads or email.
