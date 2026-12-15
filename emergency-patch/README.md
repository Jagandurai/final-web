# Emergency actions for the live site

**Nothing here has been applied.** Each step needs your go-ahead and your accounts.

## Step 1 - Change the MongoDB password (most urgent)
`shop-b` is a public GitHub repository and `test-atlas-connection.js` contains the database
password, in every commit. Anyone can read or change the whole database directly, which makes every
application-level fix irrelevant until the password changes.

1. Atlas > Database Access > edit `lovelylooks` > generate a new password.
2. Vercel > old backend project > Environment Variables > update `MONGO_URI` > redeploy.
   The gallery will fail between these two actions, so do them back to back.
3. Update your local `.env.local`.
4. Atlas > `test.allowedusers`: check there are only your two records. Check Atlas access history for
   unfamiliar connections, and compare `test.images` with Cloudinary.
5. GitHub > shop-b: make the repository private. Then `git rm test-atlas-connection.js` and commit.
   Deleting the file does not remove it from history, so the password change is what protects you.

## Step 2 - Close the forged-email hole
The old API trusts the `x-user-email` header. Pick one.

**A. No deployment (a minute, fully reversible).** In Atlas, set `isActive: false` on both documents
in `test.allowedusers`. All uploads, edits and deletes are then refused. Admin tools stop working on
the old **and** new apps until you set it back to `true` (do that when the old backend is off).
Visitors are not affected. Forged favourites remain possible.

**B. Deploy the lockdown patch (blocks writes whatever the database says).**

    git clone https://github.com/Jagandurai/shop-b.git && cd shop-b
    git checkout -b security-lockdown
    git apply --ignore-whitespace path/to/backend-lockdown.patch
    git commit -am "Block unverified gallery writes"

Push the branch, check its Vercel preview, then merge to deploy.

- Gallery viewing, booking and contact email, and favourites keep working.
- Upload, delete, type change and pin return 503.
- Set `LOCKDOWN_FAVORITES=true` in Vercel to block favourites too (customers see an error).
- Undo: revert the commit, or use Vercel "Instant Rollback".

Verify without touching data: `GET /api/gallery?limit=1` returns 200, and
`POST /api/gallery` with an empty body and no headers returns 503.

Tested locally against an in-memory database: all writes 503, reads and favourites unchanged.

## Not covered by either option
The old email endpoints have no rate limit and do not escape HTML. The new app fixes both.
