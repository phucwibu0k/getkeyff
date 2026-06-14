# Phase 4 Deploy Guide

Tai lieu nay huong dan ban tu deploy preview len Cloudflare Pages + D1 + Worker Cron. Uu tien thao tac bang Cloudflare Dashboard khi co the; Wrangler CLI duoc giu lam cach thay the cho cac buoc can lenh.

## 0. Trang Thai Hien Tai

Da lam trong repo:

- GitHub Actions workflow: `.github/workflows/deploy-pages.yml`
- Pages config: `wrangler.toml`
- Cleanup Worker config: `wrangler.cleanup.toml`
- D1 schema: `migrations/0001_init.sql`
- Source deploy nam trong `public/`, `functions/`, `workers/`, `src/`

Ban can tu lam:

- Tao D1 database production.
- Dien `database_id` that vao 2 file Wrangler.
- Tao Pages project.
- Gan D1 binding cho Pages project.
- Dat environment variables/secrets.
- Chay migration schema.
- Deploy preview.
- Deploy cleanup Worker va kiem tra cron.

## 1. Check Local

Trong thu muc repo:

```bash
npm ci
npm run check
```

Neu `npm ci` bao vulnerabilities cua Wrangler thi ghi nhan tam thoi. Khong can chay `npm audit fix --force` luc nay vi co the doi dependency lon.

## 2. Tao D1 Database Bang Dashboard

Vao Cloudflare Dashboard:

```text
Workers & Pages -> D1 SQL Database -> Create database
```

Nhap:

```text
Database name: getkey_hnmod_prod
```

Sau khi tao xong, vao database vua tao va copy `Database ID`.

Mo 2 file:

- `wrangler.toml`
- `wrangler.cleanup.toml`

Thay:

```toml
database_id = "PASTE_D1_DATABASE_ID"
```

bang Database ID that:

```toml
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

Cach thay the bang CLI neu muon:

```bash
npx wrangler d1 create getkey_hnmod_prod
```

## 3. Tao Pages Project Bang Dashboard

Vao:

```text
Workers & Pages -> Create application -> Pages -> Upload assets
```

Tao Pages project khong can ket noi Git vi repo da deploy bang GitHub Actions.

Cau hinh:

```text
Project name: getkeyff-hn
```

Neu Dashboard yeu cau upload file lan dau, co the upload tam mot file bat ky hoac bo qua neu project da duoc tao. Lan deploy that se do GitHub Actions chay:

```bash
wrangler pages deploy ./public --project-name=getkeyff-hn --branch=main
```

Khong chon `Connect to Git` o Cloudflare Pages cho project nay, de tranh Cloudflare tu deploy song song voi GitHub Actions.

Cach thay the bang CLI:

```bash
npx wrangler pages project create getkeyff-hn --production-branch=main
```

## 4. Gan D1 Binding Cho Pages Project Bang Dashboard

Vao:

```text
Workers & Pages -> getkeyff-hn -> Settings -> Functions -> D1 database bindings
```

Them binding:

```text
Variable name: DB
D1 database: getkey_hnmod_prod
```

Luu cho Production va Preview neu Dashboard tach rieng 2 environment.

## 5. Dat Environment Variables Va Secrets Bang Dashboard

Vao:

```text
Workers & Pages -> getkeyff-hn -> Settings -> Environment variables
```

Them variables cho Production va Preview.

Plaintext variables:

```text
SHORTENER_API_URL=https://vuotlink.net/api
SITE_DOMAIN=getkey.hnmod.top
```

Khong dat `BASE_URL` khi custom domain `getkey.hnmod.top` chua tro ve Pages. Khi khong co `BASE_URL`, backend se tu tao link token theo domain dang mo web, vi du `https://getkeyff-hn.pages.dev/k/{token}`. Sau khi custom domain hoat dong, neu muon ep tat ca link ve domain chinh thi moi them `BASE_URL=https://getkey.hnmod.top`.

Secrets:

```text
SHORTENER_API_KEY=api-key-vuotlink-cua-ban
SESSION_SECRET=chuoi-ngau-nhien-dai
```

Tao `SESSION_SECRET`:

```bash
openssl rand -hex 32
```

Neu Dashboard co tuy chon encrypt/secret, bat secret cho `SHORTENER_API_KEY` va `SESSION_SECRET`.

Luu y: `SHORTENER_API_KEY` chi quan ly trong Cloudflare Secret. Dashboard admin cua web chi hien trang thai da/chua cau hinh secret, khong hien va khong cho sua API key nay.

Cach thay the bang CLI:

```bash
npx wrangler pages secret put SHORTENER_API_KEY --project-name=getkeyff-hn
npx wrangler pages secret put SESSION_SECRET --project-name=getkeyff-hn
```

## 6. Chay Migration Schema D1

Wrangler CLI la cach nhanh nhat cho migration:

```bash
npm run db:migrate
```

Lenh nay apply:

```text
migrations/0001_init.sql
```

vao D1 remote.

Neu muon dung Dashboard:

```text
Workers & Pages -> D1 SQL Database -> getkey_hnmod_prod -> Console
```

Mo file `migrations/0001_init.sql`, copy toan bo SQL, paste vao Console va Run.

## 7. Bo Qua Import Du Lieu Cu

Ban da quyet dinh khong dung data cu, nen bo qua import.

D1 sau migrate se bat dau trong:

```bash
npx wrangler d1 execute getkey_hnmod_prod --remote --command "SELECT COUNT(*) AS count FROM keys;"
```

Ky vong ban dau:

- `keys = 0`
- `assets = 0`

Sau khi deploy, vao admin dashboard cua web de them key va upload anh bio moi.

## 8. Tao GitHub Secrets Cho Workflow

Trong GitHub repo, vao:

```text
Settings -> Secrets and variables -> Actions -> New repository secret
```

Them:

```text
CLOUDFLARE_ACCOUNT_ID
CLOUDFLARE_API_TOKEN
```

Lay `CLOUDFLARE_ACCOUNT_ID` trong Cloudflare Dashboard:

```text
Workers & Pages -> Overview
```

Tao API token trong Cloudflare Dashboard:

```text
My Profile -> API Tokens -> Create Token
```

Quyen toi thieu nen co:

- Account: Cloudflare Pages Edit
- Account: Workers Scripts Edit
- Account: D1 Edit
- Account: Account Settings Read

Token chi hien 1 lan, luu lai truoc khi dong trang.

## 9. Deploy Preview Bang GitHub Actions

Sau khi da tao GitHub secrets, co 2 cach deploy.

Cach 1: push len branch `main`.

Cach 2: chay manual:

```text
GitHub repo -> Actions -> Deploy Cloudflare Pages -> Run workflow
```

Workflow se:

1. `npm ci`
2. `npm run check`
3. Deploy Pages project `getkeyff-hn`
4. Deploy Worker `getkeyff-hn-token-cleanup`

Sau khi workflow xong, vao:

```text
Cloudflare Dashboard -> Workers & Pages -> getkeyff-hn -> Deployments
```

Lay Preview URL.

## 10. Deploy Bang Local Neu Muon

Neu muon deploy tu may local:

```bash
npx wrangler login
npx wrangler whoami
```

Deploy Pages:

```bash
npx wrangler pages deploy ./public --project-name=getkeyff-hn --branch=main
```

Deploy cleanup Worker:

```bash
npx wrangler deploy --config wrangler.cleanup.toml
```

Kiem tra dry-run Worker:

```bash
npx wrangler deploy --config wrangler.cleanup.toml --dry-run
```

## 11. Kiem Tra Worker Cron Bang Dashboard

Vao:

```text
Workers & Pages -> getkeyff-hn-token-cleanup -> Triggers
```

Can thay cron:

```text
0 * * * *
```

Neu khong thay, deploy lai Worker:

```bash
npx wrangler deploy --config wrangler.cleanup.toml
```

## 12. Verify Preview

Thay `<preview-url>` bang URL Cloudflare Pages.

Kiem tra API:

```bash
curl -s "https://<preview-url>/api.php?action=site-info"
```

Can thay JSON co:

- `siteName`
- `siteDescription`
- `bioImageUrl`
- `keysRemaining`

Kiem tra trang:

```text
https://<preview-url>/
https://<preview-url>/admin/
```

Test public flow:

1. Vao trang chu.
2. Bam `Lay Key Mien Phi`.
3. Copy/mo link rut gon hoac link `/k/{token}` fallback.
4. Vao trang token.
5. Trang token khong duoc tu dong lay key.
6. Bam `Lay key`.
7. Neu chua them key, phai bao het key.
8. Sau khi vao admin them key, bam lai flow va key phai hien ra.
9. Bam lai cung token phai tra lai cung key, khong tru key moi.

Test admin:

1. Vao `/admin/`.
2. Login bang mat khau mac dinh neu D1 moi tinh: `admin123`.
3. Doi mat khau admin ngay trong `Cai dat`.
4. Vao `Quan ly Key`, them key moi.
5. Vao `Cai dat`, dien site name/link/admin/group/API.
6. Upload anh PNG/WebP/JPG, UI phai convert thanh JPEG <2MB va upload thanh cong.

## 13. Loi Thuong Gap

### Thieu token local

Loi:

```text
In a non-interactive environment, it's necessary to set a CLOUDFLARE_API_TOKEN
```

Cach sua:

```bash
npx wrangler login
```

Hoac set env:

```bash
export CLOUDFLARE_API_TOKEN="token-cua-ban"
```

### Chua dien database_id

Kiem tra:

```bash
grep -R "PASTE_D1_DATABASE_ID" -n wrangler.toml wrangler.cleanup.toml
```

Neu con output, phai thay bang Database ID that.

### Pages Function khong thay DB

Kiem tra Dashboard:

```text
Workers & Pages -> getkeyff-hn -> Settings -> Functions -> D1 database bindings
```

Phai co:

```text
DB -> getkey_hnmod_prod
```

### API tra unauthorized o admin

Kiem tra:

- Cookie co bi chan khong.
- `SESSION_SECRET` da dat cho Pages project chua.
- D1 schema da migrate chua.

### Anh upload fail

Kiem tra:

- File sau nen phai la JPEG.
- Size phai <2MB.
- D1 co bang `assets`.
- Pages Function co D1 binding `DB`.

## 14. Sau Khi Preview On

Khi preview da on, moi sang Phase 5:

- Gan custom domain `getkey.hnmod.top`.
- Kiem tra SSL.
- Tro DNS.
- Test full flow production.
