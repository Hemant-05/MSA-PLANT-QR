# Mahashakti Ayurved Botanical Garden

The site uses React, Vite, Tailwind, Express and MySQL. The Home, Plants, About Us, QR plant guide and admin pages share the Mahashakti design. The Home carousel combines administrator-uploaded gallery media and featured plant photos, falling back to the supplied facility photos only when neither is available.

## Local setup
1. Install Node 22+ and MySQL 8. Create a database and import `schema.sql` once.
2. Copy `.env.example` to `.env`, fill credentials, set `BASE_URL=http://localhost:5173`, `NODE_ENV=development`.
3. `npm install`, `npm run build`.
4. Set ADMIN_USER and ADMIN_PASSWORD (12+ characters) as environment variables, run `npm run admin`; remove the password from environment afterward. This command resets an existing username's password.
5. Run `npm start` and in another terminal `npm run dev`. Open localhost:5173/admin.

## Add a plant or replace its PDF

1. Sign in at `/admin`. Under **Plant collection**, select **Add a plant**.
2. Enter a unique permanent ID such as `MB001` and the plant name. Upload a JPG, PNG or WebP photo and a PDF guide. Select **Save plant**.
3. Use **Preview guide** to open the stored PDF. Use **Download QR PDF** or **Download SVG** for the QR code and plant ID. Generate labels with the final production `BASE_URL`.
4. To update an existing PDF, select **Edit**, upload the replacement under **Replace PDF**, then save. Leave either upload blank to keep its current file. The same printed QR code opens the updated guide.
5. To take a guide offline, edit the plant and set **Visibility** to **Archived**. Set it back to **Published** to restore the same link.

Use **Website content** to update the homepage introduction, About text and top announcement banner. Enter one tagline per line (up to 120 characters in total); each appears separately in the moving banner. Leave the announcement empty to hide it. The original welcome text and the client's combined three-tagline message are automatically displayed as the three separate default taglines, without a database migration. In **Carousels**, choose **Home page**, **Garden gallery**, or **Blog** to upload and remove media for that carousel. All three accept JPG, PNG, WebP and animated GIF images; Home page and Garden gallery also accept MP4 clips. To upload a GIF, select the image media type when present and choose a `.gif` file. GIFs play in their original animated format and follow the existing slide interval. No database migration is needed for GIF support.

Under **Website content → Hero images**, choose a JPG, PNG or WebP (up to 15 MB) for the Home hero background or the About Us garden image. Preview it, then click **Save image** in that card. **Restore default** returns that image to the bundled garden photo. These controls are independent of the carousels; uploads are stored in persistent storage and responsive variants are generated on demand.

## Update an existing deployment

Apply `migrations/001-plant-names.sql` once to the existing database before deploying this release. Fresh installations use `schema.sql`, which already includes the two columns. Deploy with the existing production `BASE_URL` and persistent `STORAGE_DIR` so printed QR labels continue to resolve. The scan URL now opens the stored PDF directly.

If the app is deployed before the migration, it attempts to add the missing columns on its first plant request. When the app database user lacks `ALTER` access, the public catalog can still show plant IDs and English names. Run the migration in the app database with an account that can change its table structure to restore plant saves and multilingual search. If only one column is missing, run just that column's `ADD COLUMN` clause.

For an existing installation, apply `migrations/002-gallery-placement.sql` once to enable separate carousel media. The first carousel upload or removal also attempts this migration if the column is missing. Existing uploads are available in both Home page and Garden gallery. Removing an existing upload from one carousel keeps it in the other. Blog appears on About Us after the first Blog image is uploaded.

Apply `migrations/003-site-announcement.sql` once if the settings table does not yet have `banner_text`. Existing sites display the default announcement before migration, and saving Website content attempts to add the column automatically. If the database user cannot alter tables, use Hostinger phpMyAdmin to run the migration, then save your announcement.

Apply `migrations/004-site-hero-images.sql` to add the two editable hero image references. Run only the statements for columns that are missing; the app attempts to add a missing column automatically when saving that image. If the database user cannot alter tables, run the missing statements in Hostinger phpMyAdmin. Existing hero images remain unchanged until an administrator uploads replacements.

After deployment, open **Admin → Bulk import → Read stored PDFs** to recover missing Hindi and botanical names from the saved guides. Check the proposals against their PDFs and save the reviewed names. Existing values are protected during backfill. Edit any of the five card fields under **Plant collection → Edit**. Use **Fill from PDF** to populate a form from a new or replacement poster.

### Restore missing uploads after a Hostinger redeployment

Hostinger deploys each build in a different `hbuilds/versions/<id>/nodejs` directory. The old relative `STORAGE_DIR=./storage` therefore pointed at a different upload folder after each redeployment, even with the same database. The server now detects this deployment layout and uses `<domain directory>/herbal-garden-storage` by default. An absolute `STORAGE_DIR` outside the release directories is also supported.

Before another deployment, use SSH or File Manager to preserve any surviving `storage/public` and `storage/private` files from the older release folders, because Hostinger can remove old deployments. Copy the original files with their generated filenames into the corresponding directories of the persistent storage root. Keep private PDFs outside the web document root. Preserve original staging or source files separately if needed.

On startup the app logs its resolved upload directory and recovers generated public images/videos and private PDFs from any still-accessible legacy release folders. It also attempts recovery when an individual file is requested. Existing copies are kept, and recovery does not update database rows or QR tokens. If the releases and backups no longer contain an upload, edit the existing plant in Admin and upload its original photo or PDF again.

Hostinger's LiteSpeed deployment layout defaults to one trusted proxy hop. Set `TRUST_PROXY=1` if its single reverse-proxy topology is confirmed, or use the appropriate verified hop count for other proxy arrangements. The normal direct local connection defaults to 0. Avoid trusting arbitrary forwarded header chains.

## Hostinger deployment
Check whether your exact shared plan supports persistent Node.js web apps, environment variables, MySQL, and persistent writable storage outside the static document root. If it does not, this chosen backend cannot run on that plan. Do not print QR codes before confirming production deployment. Set BASE_URL to the final HTTPS subdomain, NODE_ENV=production, and STORAGE_DIR to a persistent private directory outside the web root. Build using npm run build and configure startup as server/index.js (or npm start), with the host-assigned PORT. Do not expose the project directory, .env, database backups or storage/private/staging through another web server. Only /media exposes public uploads. If behind a reverse proxy, configure trusted proxy settings to match the actual host before relying on per-IP rate limits. Check plan limits for upload size, request duration and storage persistence; use small import batches. No VPS is assumed. 

## Bulk import
For Mahashakti's two-page plant posters, open **Admin → Bulk import**, then select individual PDFs or one PDFs ZIP and choose **Review plants**. The browser reads the printed plant ID and display name from page two and extracts the first embedded gallery photo. Review the photo and edit the display name before selecting **Import plants**. Each record stores the ID, name, extracted photo reference and original PDF reference through the existing private-guide workflow. Rows with an unreadable heading, missing photo or duplicate ID in the selection are marked for review.

Open **Admin → Bulk import** and select a photos ZIP and a PDFs ZIP, or select individual photos and PDFs. Use regular, unencrypted ZIP files. The browser reads the archives and sends matching files in batches through the existing API. A PDF named `MB015-Fiddle-leaf-Fig-Poster-2page.pdf` supplies the plant ID `MB015` and name `Fiddle leaf Fig`. Select a photo such as `MB015.jpg` or `MB015-Fiddle-leaf-Fig.webp`. Choose **Review matches**, edit the display names, and select **Import plants**. A CSV is optional when both files begin with the plant ID. Matching ignores case for the ID and requires a separator so that `MB015` will not match `MB0150`.

Supply a CSV with `code,name` to set the display names yourself. Optional `image,pdf` columns identify exact filenames when the assets use different names or multiple files could match the same plant. Exact filenames take priority. The import report identifies missing or ambiguous files, and retries skip existing plant IDs so the original QR URLs are preserved. The browser sends batches of up to 10 plants. Each media file can be up to 20 MiB, subject to the host's request limit.

For API clients, send multipart `POST /api/admin/import` with the existing admin session cookie, the site's `Origin` header, `source=upload`, and repeated file fields named `files`. An optional `csv` file can specify plant names or exact filenames. Direct requests accept up to 10 plants, 20 media files, a 2 MiB CSV and a 44 MiB total request. The response is an array of import results with `code` and `status`. Legacy CSV-only requests still use the private staging directory with the original four CSV columns.

## Prioritize rare species in Plant collection

- For an existing database, apply `migrations/006-rare-plants.sql` once if the rare column is missing. Fresh installs include the column. The application also attempts this migration automatically if its database user has ALTER privileges.
- In **Admin → Plant collection**, click **Mark rare** in a plant's Rare species column, or select records and use **Mark selected as rare**. Click the active tag or use **Remove rare tags from selected** to undo the marking. Use the Species tag filter to review rare or unmarked plants.
- The public Plants page shows marked, published plants first, sorted by their plant ID within each group. Search and pagination follow this priority. Rare plants have a visible Rare badge. Archived plants stay hidden and QR scan links are unchanged.
- Home's Featured plants section displays up to four published rare plants, followed by up to four published nonrare plants marked featured by the admin. Plants with both tags appear only in the rare row; empty groups are hidden. The hero carousel keeps its existing featured-photo selection.
- Existing plants and new imports default to unmarked. Only mark plants the garden has confirmed are rare.

## QR label exports and optional family details

- Download one plant's **QR PDF** or **SVG** from the plant table. The sidebar exports all QR labels in a PDF or SVG ZIP. The SVG ZIP includes a confidential private mapping file.
- The original QR-only layout shows the square QR code and plant ID below it. It does not include plant names, family, plate borders or mounting-hole guides. The existing scan URLs remain unchanged.
- Plant family details are still available in the admin panel. Existing installations can apply `migrations/005-plant-family.sql` once, if the column is missing; no database migration is necessary for QR exports. Existing values are retained.
- **Admin → Bulk import → Read stored PDFs** reviews missing plant names and family details. Missing family details can be entered manually; they are not required for QR label export.

## QR and security
Public cards are non-clickable and API only returns code/name/image. QR routes contain an immutable random 192-bit token; the visible MB code is not the access secret. PDFs are served directly only after token lookup. Static QR URLs can be copied/shared and do not prove physical presence; this version does not implement geofencing or expiring PDF grants. Keep the final domain and DB mappings indefinitely. Archive rather than delete. The SVG export ZIP includes private token mappings; keep it confidential. Replacing images/PDFs does not change URL. Old media remains on disk for recovery; periodic cleanup is manual. Basic file signature checks are not malware scanning; only upload trusted documents. Admin cookies are HTTP-only, strict same-site and secure in production. Write requests check Origin. Review authentication, proxy, backups, upload quotas and rate limiting before production.

## Deployment acceptance checklist
- Verify HTTPS, admin login/logout, upload and edit, import retry, public API never includes token or PDF key.
- Scan actual SVG printed samples on Android and iOS; confirm correct ID and PDF. Replace PDF and re-scan same QR. Archive and restore; confirm same URL.
- Confirm direct filesystem paths cannot be accessed; test random tokens and unauthenticated admin APIs.
- Test responsive pages, real media, 1000+ records and concurrent visitors; confirm host limits and reliable backups (MySQL dump + storage, secured off-host). Test restore.
