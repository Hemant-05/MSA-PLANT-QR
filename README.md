# Mahashakti Ayurved Botanical Garden

The site uses React, Vite, Tailwind, Express and MySQL. The Home, Plants, About Us, QR plant guide and admin pages share the Mahashakti design. The Home carousel uses the supplied facility photos until an administrator uploads gallery media.

## Local setup
1. Install Node 22+ and MySQL 8. Create a database and import `schema.sql` once.
2. Copy `.env.example` to `.env`, fill credentials, set `BASE_URL=http://localhost:5173`, `NODE_ENV=development`.
3. `npm install`, `npm run build`.
4. Set ADMIN_USER and ADMIN_PASSWORD (12+ characters) as environment variables, run `npm run admin`; remove the password from environment afterward. This command resets an existing username's password.
5. Run `npm start` and in another terminal `npm run dev`. Open localhost:5173/admin.

## Add a plant or replace its PDF

1. Sign in at `/admin`. Under **Plant collection**, select **Add a plant**.
2. Enter a unique permanent ID such as `MB001` and the plant name. Upload a JPG, PNG or WebP photo and a PDF guide. Select **Save plant**.
3. Use **Preview guide** to open the QR page and test **Open plant guide (PDF)**. Use **Download SVG** for the label artwork. Generate labels with the final production `BASE_URL`.
4. To update an existing PDF, select **Edit**, upload the replacement under **Replace PDF**, then save. Leave either upload blank to keep its current file. The same printed QR code opens the updated guide.
5. To take a guide offline, edit the plant and set **Visibility** to **Archived**. Set it back to **Published** to restore the same link.

Use **Website content** to update the homepage introduction and About text. Use **Gallery media** to manage the images and MP4 clips shown in the carousel.

## Update an existing deployment

Build and deploy the updated app using the existing database, production `BASE_URL` and persistent `STORAGE_DIR`. This update requires no SQL migration. Keep the current database and uploaded files when deploying so every existing label resolves at the same address.

## Hostinger deployment
Check whether your exact shared plan supports persistent Node.js web apps, environment variables, MySQL, and persistent writable storage outside the static document root. If it does not, this chosen backend cannot run on that plan. Do not print QR codes before confirming production deployment. Set BASE_URL to the final HTTPS subdomain, NODE_ENV=production, and STORAGE_DIR to a persistent private directory outside the web root. Build using npm run build and configure startup as server/index.js (or npm start), with the host-assigned PORT. Do not expose the project directory, .env, database backups or storage/private/staging through another web server. Only /media exposes public uploads. If behind a reverse proxy, configure trusted proxy settings to match the actual host before relying on per-IP rate limits. Check plan limits for upload size, request duration and storage persistence; use small import batches. No VPS is assumed. 

## Bulk import
Upload files over SFTP into STORAGE_DIR/staging (private). CSV header: `code,name,image,pdf`. Example: `MB001,Tulsi,MB001.jpg,MB001.pdf`. Admin > Import. Use batches of 50–100 initially; results download as JSON. Existing codes are never replaced. Inspect failed rows, fix and retry. Clear staging after verification. PDF and image matching depends on source filenames; no automated extraction of names from arbitrary PDFs is implemented.

## QR and security
Public cards are non-clickable and API only returns code/name/image. QR routes contain an immutable random 192-bit token; the visible MB code is not the access secret. PDFs are served directly only after token lookup. Static QR URLs can be copied/shared and do not prove physical presence; this version does not implement geofencing or expiring PDF grants. Keep the final domain and DB mappings indefinitely. Archive rather than delete. Admin export ZIP includes private token mappings; keep it confidential. Replacing images/PDFs does not change URL. Old media remains on disk for recovery; periodic cleanup is manual. Basic file signature checks are not malware scanning; only upload trusted documents. Admin cookies are HTTP-only, strict same-site and secure in production. Write requests check Origin. Review authentication, proxy, backups, upload quotas and rate limiting before production.

## Deployment acceptance checklist
- Verify HTTPS, admin login/logout, upload and edit, import retry, public API never includes token or PDF key.
- Scan actual SVG printed samples on Android and iOS; confirm correct ID and PDF. Replace PDF and re-scan same QR. Archive and restore; confirm same URL.
- Confirm direct filesystem paths cannot be accessed; test random tokens and unauthenticated admin APIs.
- Test responsive pages, real media, 1000+ records and concurrent visitors; confirm host limits and reliable backups (MySQL dump + storage, secured off-host). Test restore.
