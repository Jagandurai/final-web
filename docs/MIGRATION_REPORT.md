# Lovely Looks migration report (15 December 2026)

> Later hardening changed some behaviour and the deployment steps. Where they differ,
> [SECURITY_STABILIZATION_REPORT.md](SECURITY_STABILIZATION_REPORT.md) is current.

## 1. Status
Code complete and verified locally. **Not deployed.** Not yet verified: real Google sign-in, a real
upload/delete against Cloudinary, real email delivery, and a Vercel build (section 12).

## 2. Urgent: the current live backend is open to anyone
The Express API believes whatever email the caller puts in the `x-user-email` header. An admin
address is printed in the site footer, so anyone can upload to or **delete the whole gallery**, and
read or change any user's favourites. (Found by reading the code; not attempted against live.)
The new app fixes this, but **the hole stays open while `lovelylooks-backend.vercel.app` is running.**

Also rotate the MongoDB password, Cloudinary secret and Resend key: they have been shared in chat,
and `Backend/test-atlas-connection.js` contains the database password in source code.

## 3. Audit of the original projects
**Frontend** (Next 16.1.6, React 19; JavaScript and some TypeScript; Tailwind 4 and SCSS modules)
- Pages: `/`, `/service`, `/gallery`, `/contact`, `/look/[slug]`.
- Global: header with mobile sidebar, footer, booking dialog, timed offer popup (service and
  gallery), WhatsApp and back-to-top buttons, scroll to top.
- Animations: framer-motion, Swiper, CSS.
- Gallery: type filters, sort, 30 per page (button on desktop, infinite scroll on mobile), preview
  with swipe/keys/back button, favourites, share, deep link, admin upload with compression, type, pin,
  delete.
- Existing admin functionality is this in-gallery toolbar; there is no admin section.

**Backend** (Express 4, ESM): no controller or service layer; logic sat in three route files. Error
handler middleware, in-memory Multer, compression, CORS for one origin. Jest was configured but
there were no test suites, only manual scripts.

**Database** (`test`; read-only inspection, no documents printed)
| Collection | Documents | Indexes besides _id |
|---|---|---|
| images | 254 | image_url; public_id (unique); type; type+createdAt (legacy, not in code); isPinned; pinnedAt; two sort compounds |
| allowedusers | 2 (active admins) | email (unique); isActive |
| favorites | 16 | userId; imageId; userId+imageId (unique) |

**Integrations:** MongoDB Atlas, Cloudinary, Resend, Google OAuth (implicit token flow), WhatsApp
link, icons8 images. **Not present despite appearances:** EmailJS (dependency only), stored bookings
(booking is an email only), search, analytics, sitemap, robots.txt.

**Authentication before:** browser fetched the email from Google, saved it in localStorage and sent
it as a header. No session, token or server verification.

**Other findings:** hardcoded admin and inbox emails; client-only upload type check; unescaped HTML
in emails; raw error detail in some responses.

## 4. Approach and risks
Keep UI components as they are and move only the server side. Main risks: API shape drift (checked
against the original), data compatibility (identical schemas, no migration), auth change (below),
Vercel's ~4.5 MB request limit (client already compresses to 4 MB).

**Dependencies.** Replaced: Express, cors, compression, multer, dotenv, nodemon, jest (by Next
features and Vitest); axios stays. Removed as unused: @emailjs/browser, jwt-decode, primeicons.
Upgraded: next 16.5.1, react 19.2.x, cloudinary 2. Reused: mongoose 7, resend, all UI libraries.

## 5. Frontend changes
- Pages moved into `app/(site)/`; URLs unchanged. Header/footer moved to `SiteChrome`.
- API calls are same-origin; `NEXT_PUBLIC_API_URL` is gone.
- `AuthContext` sends the Google token to the server; `x-user-email` headers removed.
- Not copied: unused `providers.jsx`, two fully commented-out hooks, a stray notes file `Home/txt`.
- No styling or markup changes to components. New TypeScript is used for server code; existing JSX
  was left as is.

## 6. API mapping (same paths)
| Endpoint | Access before → now |
|---|---|
| GET /healthz | public |
| GET /api/gallery, /api/gallery/:id, /api/gallery/types/list | public |
| POST /api/gallery; DELETE /api/gallery/:id; PATCH /:id/type, /:id/pin | header email in allow list → session + allow list |
| GET /api/gallery/favorites; POST, DELETE /api/gallery/:id/favorite | any header email → session |
| POST /api/gallery/check-admin | anyone, any email → session, own email only |
| GET /api/auth/me | header → session |
| POST /api/auth/google, /api/auth/logout | new |
| POST /api/email/booking, /api/email/contact | public → public, same origin, 5 per 10 min per IP |

**Intentional differences:** state-changing calls reject other origins; uploads must be JPEG, PNG,
GIF, WebP, BMP, AVIF or HEIC (SVG and PDF now refused) with a valid type (400 before upload);
oversize file is 413 (was 500); request bodies limited to 1 MB (was 10 MB); stack traces and
`details` are no longer returned; CORS headers and the Express request log are gone.

## 7. Authentication impact
Same Google popup and screens. The server now verifies the token was issued to your client ID for a
verified email, then sets an HttpOnly, SameSite=Lax cookie (30 days). Roles are re-read on every
request. **Every signed-in visitor is signed out once** and signs in again; favourites are kept
(still keyed by email). Kept as before: an `editor` sees admin tools right after sign-in but not
after a reload (server permissions are the same either way).
Limit: a session cannot be revoked individually; deactivate the staff record, or rotate
`SESSION_SECRET` to sign everyone out.

## 8. Database and Cloudinary
Same collection names, fields, validation, indexes and IDs. No migration or rollback script is
needed. Cloudinary folder, public IDs, URLs, delete and failed-save cleanup are unchanged; secrets
stay on the server. Image replacement did not exist before and was not added. Signed direct upload
was not added because the client keeps files under 4 MB.

## 9. SEO
Titles, descriptions, icons, `/look` Open Graph and canonical, ALT text and URLs are unchanged.
Added `robots.txt` (blocks `/admin` only) and `sitemap.xml` for the four pages.
Existing flaw, kept: `/look` canonical and share links use `lovelylooks.in`, which redirects to
`www`. Set `NEXT_PUBLIC_SITE_URL=https://www.lovelylooks.in` to correct it.

## 10. Security and performance review
Done: verified sessions, server-side authorisation, CSRF origin check, upload signature and size
checks, HTML escaping in email, safe errors, security headers, `no-store` on API, cached DB
connection. Query parameters are read as plain strings, so operator injection is not possible there.
Open:
- No Content-Security-Policy (needs testing against Google, Cloudinary and icons8).
- Rate limiting is per server instance.
- `npm audit`: MongoDB driver advisory on SRV records, through mongoose 7. Your URI is not SRV. The
  fix requires a mongoose major upgrade.
- No new server caching or image-component conversion, to avoid changing behaviour.

## 11. Test results (15 December 2026)
| Check | Result |
|---|---|
| Type check | passed |
| Lint | 0 errors, 26 warnings (existing UI code; three hook rules downgraded for BodyImage) |
| Unit + API tests (Vitest, in-memory MongoDB) | 30/30 |
| Browser tests (Playwright, Edge, desktop and mobile emulation) | 19 passed, 1 skipped by design |
| Production build | passed |
| Original Express vs new API, same seeded data | 36/36 status and body identical (timestamps masked; auth sent each app's way; email success not compared) |
| Live API vs new app, real database, read-only | 4/4 gallery requests byte-identical |
| Original vs new frontend screenshots, 5 pages × 3 sizes | visible text and titles identical; pixel differences from slideshows, media loading and fixed-header scroll position (worst cases inspected) |
| Cloudinary credentials | ping ok |

Mocked or not run: Google popup (server verification is unit tested), Cloudinary upload/delete,
Resend delivery, real devices, Safari/Firefox, Vercel runtime.

### Feature parity checklist
Automated in a browser: pages load, filters, load more / infinite scroll, preview and keyboard
navigation, deep link, share (copy fallback), favourites and Liked filter, logout, admin pin and
delete, booking and contact forms (email intercepted), metadata.
Automated at API level only: upload, change type, sign-in, email content.
**Check by hand on staging:** Google sign-in (desktop and phone), upload, delete, one booking and one
contact email, swipe, native share sheet, offer popup, WhatsApp button, animations.

## 12. Deployment (staging first)
1. Put the project in a new repository (`.env.local` is ignored).
2. New Vercel project, framework Next.js, no custom build settings.
3. Set the variables from the README. Staging: separate database (for a realistic test, copy the
   three collections), its own `SESSION_SECRET`, and preferably a separate Cloudinary account, because
   **deleting a copied record on staging deletes the real image**.
4. In Google Cloud Console add the staging URL to the OAuth client's authorised JavaScript origins.
5. Atlas network access must allow Vercel (the current backend already connects from Vercel).
6. Work through the manual checklist above.
7. Production: same project with production values (`MONGO_URI` as today), then move
   `www.lovelylooks.in` and the apex redirect to it.
8. Before retiring the old backend, check its Vercel logs for callers other than the website. This
   repository shows none. Outside callers that write would need to move to cookie sign-in.
9. Then retire the old backend (section 2).

## 13. Rollback
Move the domain back to the old frontend project and keep (or re-enable) the old backend. No data
changes are needed: both read and write the same format. Rolling back reopens the hole in section 2.

## 14. Remaining issues (existing, deliberately unchanged)
- Contact page shows the phone as `908799220`, one digit short of the footer's `9087992990`.
- Toasts appear twice because more than one `ToastContainer` is mounted.
- Social icons link to the sites' home pages; the Terms, Privacy and Cancellation links go nowhere.
- Email is sent from `onboarding@resend.dev`; verify your own domain in Resend for reliable delivery.

## 15. Suggested next steps
Content-Security-Policy; verified sending domain; `next/image` for gallery pages; per-page titles and
local business structured data; admin section; store bookings in the database.
