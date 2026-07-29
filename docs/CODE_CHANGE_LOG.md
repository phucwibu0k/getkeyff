# Code Change Log

## 2026-06-13

- Thuc hien Phase 1 migration Cloudflare theo `CLOUDFLARE_PAGES_D1_MIGRATION.md`.
- Tao `legacy-vps/` va copy code VPS cu vao do de tham khao, khong copy `data/` vi co secret/key that.
- Tao `public/` va copy cac HTML can deploy: `index.html`, `getkey.html`, `admin/index.html`, `admin/dashboard.html`.
- Them routing static cho Pages bang `public/_redirects` va `public/_routes.json`.
- Them scaffold `functions/[[path]].js` cho Pages Functions, hien tra 501 cho API/image handler cho den Phase 2.
- Them Worker cron `workers/cleanup-tokens.js` de don token het han moi 1 tieng.
- Them `wrangler.toml` va `wrangler.cleanup.toml` voi D1 binding placeholder.
- Them migration D1 dau tien tai `migrations/0001_init.sql`, gom config, keys, tokens, sessions, debug logs va assets JPEG BLOB.
- Them `.gitignore` de chan `data/`, logs, `.wrangler/`, `.dev.vars`, `node_modules/`.
- Them `src/api/README.md` lam placeholder cho cac module backend se port o Phase 2.

## 2026-06-13 - Don Code Cu O Root

- Xoa cac file code VPS cu con nam o root vi da co ban tham khao trong `legacy-vps/` va ban deploy trong `public/`: `server.js`, `index.html`, `getkey.html`, `admin/index.html`, `admin/dashboard.html`.
- Xoa cac tai lieu/phu luc VPS cu khong con can trong root: `SECURITY_HARDENING.md`, `apivuotlinknet.txt`.
- Cap nhat `package.json` sang scaffold Cloudflare: bo `main: server.js`, bo script `node server.js`, them script Wrangler cho dev/deploy/migration/check.
- Giu `data/` vi day la du lieu/secret that va da duoc chan boi `.gitignore`, khong phai code thua.

## 2026-06-13 - Phase 2 Dang Thuc Hien

- Copy `data/` vao `legacy-vps/data/` de lam du lieu tham khao theo yeu cau, sau do xoa `data/` khoi root.
- Bat dau port backend tu scaffold `functions/[[path]].js` sang Pages Functions that.
- Them cac module backend trong `src/api/`: `constants.js`, `http.js`, `db.js`, `auth.js`, `shortener.js`, `images.js`, `actions.js`.
- Cap nhat `functions/[[path]].js` de route `/api.php`, `/api` vao `handleApi()` va `/images/*` vao image handler D1.
- Implement flow token moi tren backend: `create-link` tao token TTL 3600 giay voi `key_id/key_value` null; `reveal-key` moi claim key available va gan vao token; token da co key thi tra lai key cu.
- Implement admin API co D1: login/session cookie, check/logout, list/add/delete/clear keys, get/save config, upload anh, test shortener.
- Implement shortener API voi log vao `debug_logs` va redact API key truoc khi ghi log.
- Implement anh bio luu D1 BLOB: backend chi nhan JPEG nho hon 2MB va serve lai qua `/images/{filename}`.
- Cap nhat `public/getkey.html` de khong tu dong lay key khi load trang; user phai bam nut `Lay key` moi goi `reveal-key`.
- Cap nhat `public/admin/dashboard.html` de upload anh bang cach convert/nen tren browser sang JPEG nho hon 2MB truoc khi gui backend.
- Cap nhat thong bao loi upload anh trong admin de hien chi tiet loi nen/chon anh khi co.
- Cap nhat `package.json`: script `check` kiem tra ca `src/api/*.js`, them `wrangler` devDependency va doi `engines.node` sang `>=22`.
- Tao `package-lock.json` de cac moi truong CI dung `npm ci` duoc on dinh.
- Ghi nhan `npm install --package-lock-only` hien bao 2 high severity vulnerabilities trong dependency tree cua Wrangler; chua chay `npm audit fix --force` de tranh thay doi phien ban pha vo ngoai pham vi Phase 2.

## 2026-06-13 - Bo Import Data Cu Khoi Pipeline

- Xoa `scripts/import-legacy-data.js` vi user quyet dinh khong dung data cu nua.
- Xoa npm scripts `db:import:generate` va `db:import:apply`.
- Cap nhat script `check` de khong kiem tra script import da xoa.
- Xoa file sinh tam `.tmp/legacy-import.sql` va se xoa thu muc `.tmp/` neu rong.
- Cap nhat `PHASE4_DEPLOY_CHECKLIST.md`: bo buoc import data cu, D1 sau migrate se bat dau trong, user se them key/upload anh moi qua admin dashboard.
- Cap nhat `CLOUDFLARE_PAGES_D1_MIGRATION.md` de khong con mo ta `scripts/` la noi chua script import data cu.
- Giu `legacy-vps/data/` chi lam tham khao local va tiep tuc chan bang `.gitignore`.

## 2026-06-13 - Phase 4 Deploy Preview

- Them GitHub Actions workflow `.github/workflows/deploy-pages.yml`.
- Workflow chay `npm ci`, `npm run check`, deploy Cloudflare Pages bang `wrangler pages deploy ./public --project-name=getkeyff-hn --branch=main`, sau do deploy cleanup Worker bang `wrangler deploy --config wrangler.cleanup.toml`.
- Them `PHASE4_DEPLOY_CHECKLIST.md` gom cac buoc tao D1, dien `database_id`, tao Pages project, apply schema, dat secrets va verify preview.
- Da chay `npm ci` thanh cong; npm van bao 2 high severity vulnerabilities trong dependency tree cua Wrangler.
- Da chay `npm run check` thanh cong.
- Da chay `npx wrangler --version`, Wrangler hien la `4.100.0`.
- Da chay `npx wrangler whoami`, ket qua local chua authenticate va can `wrangler login` hoac `CLOUDFLARE_API_TOKEN`.
- Da chay `npx wrangler deploy --config wrangler.cleanup.toml --dry-run` thanh cong; Worker cleanup build duoc va nhan D1 binding `DB`.
- Da thu `npx wrangler pages deploy ./public --project-name=getkeyff-hn --branch=main`; lenh bi chan vi moi truong local chua co `CLOUDFLARE_API_TOKEN`.
- Chua deploy preview Cloudflare that vi thieu Cloudflare auth/token va `database_id` that trong `wrangler.toml`/`wrangler.cleanup.toml`.
- Viet lai `PHASE4_DEPLOY_CHECKLIST.md` thanh huong dan deploy tung buoc de user tu thuc hien: tao API token, tao D1, dien `database_id`, tao Pages project, migrate schema, dat secrets, deploy local/GitHub Actions, verify preview va xu ly loi thuong gap.
- Cap nhat `PHASE4_DEPLOY_CHECKLIST.md` de uu tien thao tac bang Cloudflare Dashboard: tao D1, tao Pages project, gan D1 binding, dat environment variables/secrets, xem deployment preview va kiem tra Worker cron; giu Wrangler CLI lam cach thay the khi can.
- Doi Pages project name sang `getkeyff-hn` trong `.github/workflows/deploy-pages.yml`, `package.json`, `wrangler.toml`, `PHASE4_DEPLOY_CHECKLIST.md` va `CLOUDFLARE_PAGES_D1_MIGRATION.md`.
- Doi cleanup Worker name sang `getkeyff-hn-token-cleanup` trong `wrangler.cleanup.toml` va tai lieu.
- Sua `PHASE4_DEPLOY_CHECKLIST.md`: Pages project duoc tao bang Dashboard theo kieu `Upload assets`/manual direct upload, khong dung `Connect to Git`, vi GitHub Actions da phu trach deploy.

## 2026-06-13 - Bao Ve Secret Vuotlink

- Sua `admin-config-get` de khong tra `adminPassword`, `sessionSecret` va `shortenerApiKey` ve frontend.
- Sua `admin-config-save` de khong nhan/lưu `shortenerApiKey` tu dashboard admin; API key chi doc tu Cloudflare Secret `SHORTENER_API_KEY`.
- Sua `public/admin/dashboard.html`: bo o nhap API Key co the sua, thay bang trang thai readonly da/chua cau hinh Cloudflare Secret.
- Cap nhat `PHASE4_DEPLOY_CHECKLIST.md` de ghi ro `SHORTENER_API_KEY` duoc quan ly trong Cloudflare Secret, khong sua trong dashboard web.

## 2026-06-14 - Sua Route Token Tren Cloudflare Pages

- Xoa rewrite `/k/* -> /getkey.html` trong `public/_redirects` vi Cloudflare Pages canonical `.html` thanh `/getkey` bang 308, lam mat token tren path.
- Them `/k/*` va `/getkey.php` vao `public/_routes.json` de Pages Functions xu ly cac route token.
- Cap nhat `functions/[[path]].js` de serve asset clean URL `/getkey` qua `env.ASSETS` cho `/k/{token}` ma van giu nguyen URL token tren thanh dia chi.
- Sua `public/getkey.html` de chi doc token tu path khi URL dung mau `/k/{token}`, tranh nham `/getkey` thanh token.

## 2026-06-14 - Bo Domain Token Co Dinh Khi Chua Tro Custom Domain

- Xoa `BASE_URL=https://getkey.hnmod.top` khoi `wrangler.toml` de backend mac dinh tao link token theo domain dang nhan request.
- Cap nhat `PHASE4_DEPLOY_CHECKLIST.md`: khong dat `BASE_URL` truoc khi custom domain `getkey.hnmod.top` tro ve Pages; chi them lai neu muon ep domain chinh sau khi DNS hoat dong.
- Cap nhat `CLOUDFLARE_PAGES_D1_MIGRATION.md` de mo ta `BASE_URL` la override tuy chon, fallback la request origin.

## 2026-06-14 - Sua Xoa Key Va Hien Thi Anh D1

- Sua `handleAdminKeysList` tra ve ca `id` va `value` de dashboard co the xoa key theo `id` on dinh.
- Sua `handleAdminKeysDelete` de xoa theo `id` neu co, fallback theo `value`, va tra ve `deleted/message` khi khong xoa duoc.
- Sua `public/admin/dashboard.html` de gui `id` khi xoa tung key, hien loi neu backend khong xoa duoc, va escape text key khi render bang.
- Sua `handleImage` de ep BLOB D1 thanh `Uint8Array`, them `Content-Length`, khong tra `200` neu body anh rong, va dung `no-store` de tranh cache anh loi.
- Sua nut xoa tung key trong `public/admin/dashboard.html` de dung `data-*` va event listener thay cho inline `onclick`, tranh loi vo attribute khi key co dau nhay.

## 2026-06-14 - Chan Tao Token Khi Het Key

- Them kiem tra `countAvailableKeys` trong `handleCreateLink`; neu kho key available bang 0 thi tra loi `409` voi thong bao het key.
- Khong tao row `tokens` va khong goi shortener khi khong con key trong kho, tranh lang phi token pending.
