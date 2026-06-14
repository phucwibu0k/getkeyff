# Dac Ta Migration GetKeyFF Len Cloudflare Pages, Functions Va D1

Tai lieu nay dac ta huong chuyen du an `getkeyff` hien dang chay tren VPS Node.js + file txt/json sang mo hinh serverless tren Cloudflare:

- Frontend: Cloudflare Pages.
- Backend: Cloudflare Pages Functions.
- Database: Cloudflare D1.
- Deploy: GitHub Actions + Wrangler.
- Domain chinh sau migration: `https://getkey.hnmod.top`.
- Web thu hai se duoc clone rieng sau nay bang cung codebase, khong dua multi-site vao ban dau.

Muc tieu quan trong nhat: giu nguyen trai nghiem user/admin chinh, dong thoi cap nhat flow lay key theo yeu cau moi: tao token truoc, chi lay key tu kho khi user that su vao trang token va bam lay key.

## 1. Hien Trang Du An

### 1.1. Thanh phan hien co

Du an hien co:

- `server.js`: Node.js HTTP server thuan.
- `index.html`: trang user bam lay link rut gon.
- `getkey.html`: trang reveal key sau khi user vuot link.
- `admin/index.html`: trang login admin.
- `admin/dashboard.html`: trang quan ly key, config, upload anh bio.
- `data/config.json`: config site, link admin/group, API rut gon, anh bio, mat khau admin.
- `data/keys.txt`: danh sach key kha dung, moi dong 1 key.
- `data/tokens.json`: token dang cho user vuot link.
- `data/images/`: anh bio upload.
- `data/debug.log`: log goi API rut gon.

### 1.2. API hien tai can giu tuong thich

Frontend dang goi API dang `api.php?action=...`. Khi migrate, nen giu y nguyen path nay de khong phai doi logic frontend lon.

Public API:

- `GET /api.php?action=site-info`
- `POST /api.php?action=create-link`
- `GET /api.php?action=reveal-key&token={token}`

Admin API:

- `POST /api.php?action=admin-login`
- `POST /api.php?action=admin-logout`
- `GET /api.php?action=admin-check`
- `GET /api.php?action=admin-keys-list`
- `POST /api.php?action=admin-keys-add`
- `POST /api.php?action=admin-keys-delete`
- `POST /api.php?action=admin-keys-clear`
- `GET /api.php?action=admin-config-get`
- `POST /api.php?action=admin-config-save`
- `POST /api.php?action=admin-image-upload`
- `GET /api.php?action=test-shortener`

Static route can giu:

- `/`
- `/index.html`
- `/getkey.html`
- `/getkey.php`
- `/k/{token}`
- `/admin/`
- `/admin/index.html`
- `/admin/dashboard.html`
- `/images/{filename}`

### 1.3. Logic nghiep vu muc tieu sau thay doi

Luot lay key:

1. User bam `Lay Key Mien Phi`.
2. Backend tao token ngau nhien va record token trong database.
3. Token luc moi tao co `key_id = null`, `key_value = null`, chua lay key tu kho.
4. Mot IP duoc phep bam lay key nhieu lan va tao nhieu token khac nhau.
5. Backend tao URL `/k/{token}`.
6. Backend goi API rut gon `vuotlink.net`.
7. Neu rut gon thanh cong thi tra link rut gon, neu fail thi tra link goc `/k/{token}`.
8. User vuot link va vao trang token.
9. Trang token hien nut `Lay key`.
10. Khi user bam `Lay key`, backend moi lay 1 key tu database.
11. Key duoc gan vao token do trong bang token de tranh spam/click lai rut them key.
12. Neu token da co key thi tra lai dung key da gan, khong lay key moi.
13. Neu token het han va chua co key thi token se bi don, khong can tra key ve kho.
14. Neu token het han nhung da co key thi token van co the bi don khoi bang token vi key da duoc su dung that su.
15. Mot Worker dinh ki chay 1 tieng/lan de don token het han.

Admin:

- Login bang mat khau admin.
- Session admin bang cookie.
- Them key, xoa key, xoa tat ca key.
- Sua config site.
- Upload anh bio.
- Test API rut gon.

Cong thuc hien thi `keysRemaining` muc tieu:

```text
so key con trong kho
```

Token pending chua giu key nen khong duoc cong vao `keysRemaining`.

## 2. Muc Tieu Sau Migration

### 2.1. Ket qua mong muon

Sau migration:

- Khong can VPS, Nginx, PM2, firewall, file data tren server.
- Code nam tren GitHub.
- Push len branch chinh thi GitHub Actions deploy len Cloudflare Pages.
- Frontend chay nhu static asset tren Cloudflare Pages.
- Backend chay bang Cloudflare Pages Functions.
- Data keys, tokens, config, session va anh bio nam trong D1.
- Anh bio upload van hien thi qua `/images/{filename}`.
- Domain chinh la `getkey.hnmod.top`.
- Web clone sau nay tao bang Pages project + D1 rieng, dung lai cung code.

### 2.2. Nguyen tac giu hanh vi va cap nhat flow

Khong doi:

- Token het han sau 3600 giay.
- API response JSON co field cu nhu `success`, `url`, `message`, `key`, `keysRemaining`.
- Frontend co the tiep tuc goi `api.php?action=...`.
- Admin UI va cac thao tac chinh.
- Link token van co dang `/k/{token}`.
- Shortener fail thi fallback ve link goc `/k/{token}`.

Cap nhat theo yeu cau moi:

- `create-link` chi tao token va link, khong lay key tu kho.
- Mot IP co the tao nhieu token.
- Key chi duoc lay khi user vao trang token va bam `Lay key`.
- Token moi tao co key null.
- Token da gan key thi cac lan bam lai tra dung key do, khong rut them key.
- Token het han duoc cleanup boi Worker chay dinh ki moi 1 tieng.
- Token het han khong can tra key ve kho; neu chua co key thi chua tung rut key, neu da co key thi key da duoc user su dung.

Duoc doi:

- Noi luu data tu file sang D1.
- Cach route backend tu Node HTTP sang Pages Functions.
- Cach cleanup token tu request-time cleanup sang Worker cron moi 1 tieng.
- Cach ky session bang Web Crypto thay cho Node `crypto`.
- Cach doc request/response theo Fetch API thay cho `http.Server`.
- Cach deploy va config moi truong.

## 3. Kien Truc De Xuat

### 3.1. Tong quan

```text
User/Admin
   |
   v
Cloudflare DNS: getkey.hnmod.top
   |
   v
Cloudflare Pages
   |-- Static assets: HTML/CSS/JS
   |-- Pages Functions: /api.php, /api, /images/*
   |
   |-- D1 binding DB: config, keys, tokens, sessions, logs, anh bio JPEG
   |
   |-- Cloudflare Worker Cron: don token het han moi 1 tieng
   |
   v
External shortener API: vuotlink.net
```

### 3.2. Anh upload luu truc tiep trong D1

Yeu cau moi la khong dung R2, toan bo data nam trong D1. Vi D1 co gioi han BLOB/row 2MB, luong upload anh phai duoc chuan hoa truoc khi luu.

Logic upload anh bio moi:

- Admin chon file PNG, JPG, JPEG, GIF hoac WebP.
- Neu file khong phai JPG/JPEG thi convert sang JPEG.
- Neu file da la JPG/JPEG thi co the giu format JPEG, nhung van can nen neu vuot 2MB.
- Anh JPEG cuoi cung phai nho hon 2MB truoc khi gui len backend.
- Neu anh con lon hon 2MB, chu dong giam chat luong JPEG, co the giam them kich thuoc pixel neu can.
- Backend Pages Function kiem tra lai magic bytes JPEG va size < 2MB truoc khi luu BLOB vao D1.
- URL public van giu dang `/images/{filename}` de frontend thay doi it nhat.

Ly do convert o admin UI:

- Cloudflare Pages Functions khong co san `sharp`/native canvas nhu Node VPS.
- Browser co Canvas/ImageBitmap de convert va nen anh ma khong them backend phuc tap.
- Backend van validate lai de tranh client upload sai.

## 4. Lua Chon Cong Nghe

### 4.1. Cloudflare Pages

Dung de host static frontend:

- `index.html`
- `getkey.html`
- `admin/index.html`
- `admin/dashboard.html`
- `_redirects`
- `_routes.json`

Ly do:

- Khong can VPS.
- CDN toan cau.
- Custom domain `getkey.hnmod.top`.
- Tich hop Pages Functions cung project.

### 4.2. Cloudflare Pages Functions

Dung lam backend thay cho `server.js`.

Ly do:

- Chay tren Workers runtime.
- Co Fetch API native.
- Co binding vao D1/secrets.
- Du de port logic hien co.
- File-based routing phu hop voi API nho.

Luu y khi port tu Node:

- Khong dung `node:http`, `fs`, `path`, `Buffer` theo cach hien tai.
- Dung `Request`, `Response`, `FormData`, `crypto.subtle`, `crypto.getRandomValues`.
- File data local se bien thanh query D1.
- Cookie duoc set bang header `Set-Cookie`.

### 4.3. Cloudflare D1

Dung thay:

- `data/config.json`
- `data/keys.txt`
- `data/tokens.json`
- mot phan `data/debug.log`
- admin sessions

Ly do:

- SQL schema ro rang.
- Co prepared statements de tranh SQL injection.
- Co batch statements de gom nhieu cau SQL trong transaction.
- Phu hop voi relational state nhu key, token, session.

### 4.4. D1 BLOB Cho Anh Bio

Dung thay:

- `data/images/`

Ly do:

- User muon khong dung R2.
- Anh bio sau khi convert/nen se la JPEG < 2MB, phu hop luu BLOB trong D1.
- Chi co mot anh bio hien hanh va mot so anh cu neu can giu, dung luong nho.
- Serve qua Function `/images/{filename}` de giu URL cu.
- Backend khong can object storage rieng.

### 4.5. GitHub Actions + Wrangler

Dung de deploy tu GitHub len Cloudflare Pages.

Ly do:

- User yeu cau deploy bang Actions.
- CI/CD ro rang, push len `main` la deploy.
- Cloudflare khuyen nghi dung Wrangler cho direct upload.
- Secret deploy nam trong GitHub Actions secrets, khong commit vao repo.

### 4.6. Cloudflare Worker Cron Trigger

Dung de don bang token dinh ki moi 1 tieng.

Ly do:

- Flow moi khong can cleanup token het han tren moi request.
- Worker cron tach rieng job nen de quan sat va it anh huong request user.
- Cron expression moi 1 tieng: `0 * * * *`.
- Reveal endpoint van phai tu kiem tra `expires_at`; cron cleanup chi la job don rac, khong phai co che bao mat duy nhat.

## 5. Cau Truc Repo Muc Tieu

De tranh deploy nham file data/secret, nen tach static output vao `public/`:

```text
getkeyff/
  public/
    index.html
    getkey.html
    _redirects
    _routes.json
    admin/
      index.html
      dashboard.html
  functions/
    [[path]].js
  workers/
    cleanup-tokens.js
  src/
    api/
      actions.js
      auth.js
      cookies.js
      crypto.js
      db.js
      http.js
      images.js
      shortener.js
  migrations/
    0001_init.sql
  legacy-vps/
    server.js
    index.html
    getkey.html
    admin/
  .github/
    workflows/
      deploy-pages.yml
  wrangler.toml
  wrangler.cleanup.toml
  package.json
  .gitignore
```

Giai thich:

- `public/`: chi chua file public duoc deploy.
- `functions/[[path]].js`: entrypoint Pages Functions, xu ly `/api.php`, `/api`, `/images/*`.
- `workers/cleanup-tokens.js`: Worker scheduled handler de don token het han moi 1 tieng.
- `src/`: logic dung chung, de code khong bi don het vao 1 file.
- `migrations/`: SQL schema D1.
- `wrangler.toml`: config Pages.
- `wrangler.cleanup.toml`: config Worker cron cleanup token.
- `legacy-vps/`: ban copy code VPS cu va data cu de tham khao khi can.
- `legacy-vps/data/`: du lieu cu chi de tham khao local, bi `.gitignore` chan.
- `server.js`: co the giu tam trong `legacy-vps/`, nhung khong deploy len Pages.

## 6. Routing Tren Cloudflare Pages

### 6.1. `_redirects`

Dat trong `public/_redirects`:

```text
/k/* /getkey.html 200
/getkey.php /getkey.html 200
/admin /admin/ 301
```

Muc tieu:

- `/k/{token}` van render `getkey.html`.
- `getkey.html` hien da doc token tu pathname, nen khong can doi.
- `/getkey.php` van ho tro neu user co link cu.

### 6.2. `_routes.json`

Dat trong `public/_routes.json`:

```json
{
  "version": 1,
  "include": ["/api.php", "/api", "/images/*"],
  "exclude": []
}
```

Muc tieu:

- Chi cac route API/anh moi invoke Function.
- Static HTML/CSS/JS khong ton Functions invocation.
- Giu `/api.php?action=...` tuong thich voi frontend hien tai.

### 6.3. Pages Function entrypoint

Dung catch-all route:

```text
functions/[[path]].js
```

Pseudo routing:

```js
export async function onRequest(context) {
  const url = new URL(context.request.url);

  if (url.pathname === "/api.php" || url.pathname === "/api") {
    return handleApi(context);
  }

  if (url.pathname.startsWith("/images/")) {
    return handleImage(context);
  }

  return new Response("Not found", { status: 404 });
}
```

### 6.4. Cap nhat hanh vi trang token

`getkey.html` hien tai dang tu dong goi `reveal-key` khi trang load. Voi flow moi, can doi thanh:

- Khi load `/k/{token}`, chi hien thong tin token va nut `Lay key`.
- Khong goi API lay key ngay luc load trang.
- Chi khi user bam nut `Lay key` moi goi `/api.php?action=reveal-key&token={token}`.
- Neu API tra key thanh cong thi hien key va nut copy.
- Neu user bam lai nut tren cung token, API phai tra lai key da gan, khong rut key moi.
- Neu token het han hoac het key thi hien message loi tu backend.

### 6.5. Nguyen tac giu giao dien

Giao dien web can giu lai cac thanh phan hien co va giam thieu thay doi:

- Khong redesign tong the.
- Giu font, mau, layout, modal, nut, card va text chinh neu khong bat buoc doi.
- Trang chu chi giu flow bam `Lay Key Mien Phi` va hien link rut gon nhu hien tai.
- Trang token chi them trang thai/nut `Lay key` de user chu dong claim key.
- Admin dashboard chi sua phan upload anh de convert JPEG <2MB truoc khi upload.
- Khong them landing page, intro, huong dan dai, hoac layout moi neu khong can cho logic.

## 7. D1 Schema De Xuat

### 7.1. `config`

Thay `data/config.json`.

```sql
CREATE TABLE IF NOT EXISTS config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;
```

Gia tri can luu:

- `adminPasswordHash` hoac `adminPassword` neu phase 1 muon giu cach cu.
- `adminLink`
- `groupLink`
- `shortenerApiUrl`
- `siteName`
- `siteDescription`
- `bioImageUrl`
- `baseUrl`
- `sessionSecretHash` hoac dung secret env rieng.

Khuyen nghi:

- Khong luu `shortenerApiKey` trong D1 neu co the dung Cloudflare secret.
- Khong tra secret ve `admin-config-get`.

### 7.2. `keys`

Thay `data/keys.txt`.

```sql
CREATE TABLE IF NOT EXISTS keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  value TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'consumed')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_keys_status_id ON keys(status, id);
```

Mapping:

- Dong co trong `keys.txt` -> `status='available'`.
- Khi token page lay key thanh cong -> key chuyen sang `status='consumed'`.
- Khong co trang thai `reserved` vi flow moi khong giu key luc tao token.

Ly do khong xoa key da dung:

- De audit va tranh add lai trung ngoai y muon.
- Neu can dashboard chi hien key available thi query `status='available'`.
- Admin list chi tra available keys.

### 7.3. `tokens`

Thay `data/tokens.json`.

```sql
CREATE TABLE IF NOT EXISTS tokens (
  token TEXT PRIMARY KEY,
  key_id INTEGER,
  key_value TEXT,
  ip TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  claimed_at INTEGER,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'claimed', 'expired')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (key_id) REFERENCES keys(id)
) STRICT;

CREATE INDEX IF NOT EXISTS idx_tokens_ip_status_expires
  ON tokens(ip, status, expires_at);

CREATE INDEX IF NOT EXISTS idx_tokens_status_expires
  ON tokens(status, expires_at);

CREATE UNIQUE INDEX IF NOT EXISTS idx_tokens_key_id_unique
  ON tokens(key_id)
  WHERE key_id IS NOT NULL;

CREATE TRIGGER IF NOT EXISTS trg_tokens_claim_key
AFTER UPDATE OF key_id ON tokens
WHEN NEW.key_id IS NOT NULL AND OLD.key_id IS NULL
BEGIN
  UPDATE keys
  SET status = 'consumed', updated_at = NEW.updated_at
  WHERE id = NEW.key_id AND status = 'available';
END;
```

Mapping:

- Token moi tao -> `status='pending'`, `key_id=NULL`, `key_value=NULL`.
- Token page lay key thanh cong -> `status='claimed'`, co `key_id`, `key_value`, `claimed_at`.
- Token het han -> `status='expired'` hoac bi xoa boi cleanup Worker.
- Token het han khong tra key ve kho. Neu chua co key thi khong co gi de tra; neu da co key thi key da duoc user lay va su dung.
- Mot IP co the co nhieu token `pending`/`claimed` cung luc.

### 7.4. `admin_sessions`

Thay cookie signed value don gian hien tai bang session server-side.

```sql
CREATE TABLE IF NOT EXISTS admin_sessions (
  session_id TEXT PRIMARY KEY,
  csrf_token TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires
  ON admin_sessions(expires_at);
```

Hanh vi UI khong doi:

- Login thanh cong set cookie.
- `admin-check` tra `{ "admin": true }`.
- Logout xoa cookie va session.

Ben trong an toan hon:

- Cookie chi chua session id da ky.
- Session het han sau 7 ngay nhu `Max-Age=604800`.
- Admin POST nen co CSRF token.

### 7.5. `debug_logs`

Thay `data/debug.log`.

```sql
CREATE TABLE IF NOT EXISTS debug_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  kind TEXT NOT NULL,
  request_url TEXT NOT NULL,
  response_text TEXT NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_debug_logs_created_at
  ON debug_logs(created_at);
```

Bat buoc redact API key truoc khi ghi log:

```text
api=***REDACTED***
```

### 7.6. `assets`

Anh bio upload sau khi da convert/nen thanh JPEG < 2MB.

```sql
CREATE TABLE IF NOT EXISTS assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  filename TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  data BLOB NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_assets_kind_created
  ON assets(kind, created_at);
```

Quy uoc:

- `kind='bio'` cho anh bio.
- `content_type='image/jpeg'`.
- `filename` nen co duoi `.jpg`.
- `size` bat buoc < 2MB.
- `data` la binary JPEG da nen.

URL public van la:

```text
/images/{filename}
```

## 8. Mapping File Data Cu Sang D1

### 8.1. `config.json`

Import vao bang `config`.

Mapping:

```text
adminPassword      -> adminPasswordHash hoac adminPassword
adminLink          -> adminLink
groupLink          -> groupLink
shortenerApiUrl    -> shortenerApiUrl
shortenerApiKey    -> Cloudflare secret SHORTENER_API_KEY
siteName           -> siteName
siteDescription    -> siteDescription
bioImageUrl        -> bioImageUrl
baseUrl            -> BASE_URL env tuy chon; neu khong co thi dung request origin
sessionSecret      -> Cloudflare secret SESSION_SECRET
```

Khong commit `data/config.json` len GitHub.

### 8.2. `keys.txt`

Moi dong khac rong:

```sql
INSERT OR IGNORE INTO keys(value, status, created_at, updated_at)
VALUES (?, 'available', ?, ?);
```

### 8.3. `tokens.json`

Neu dang co token:

- Token con han:
  - Neu token cu co key thi tao key voi `status='consumed'` neu key chua ton tai.
  - Tao record `tokens` voi `status='claimed'`, co `key_id`, `key_value`, `claimed_at` neu token cu da gan key.
  - Neu token cu khong co key thi tao record `tokens` voi `status='pending'`, `key_id=NULL`, `key_value=NULL`.
- Token het han:
  - Khong can import token.
  - Neu token cu da co key thi coi key do da dung, khong tra ve kho.

Neu muon migration gon va chap nhan huy token dang pending trong luc cutover:

- Khong import `tokens.json`.
- Import toan bo key tu `keys.txt`.
- Bao tri ngan, user lay lai link moi.

Voi flow moi, neu migration bat dau tu code cu thi can quyet dinh ro cach xu ly token cu:

- Token cu trong he VPS hien tai da gan key ngay luc tao link, nen khi import sang flow moi nen coi chung la `claimed`.
- Neu chap nhan reset pending session, co the khong import token cu va de user lay link moi sau cutover.

### 8.4. `data/images/`

Khi import anh cu:

- Doc anh hien tai tu `data/images/`.
- Convert sang JPEG neu file goc la PNG, GIF, WebP hoac dinh dang khac duoc ho tro.
- Neu file goc da la JPG/JPEG thi co the giu JPEG, nhung van nen lai neu size >= 2MB.
- Giam chat luong JPEG chu dong cho den khi size < 2MB.
- Neu giam quality van chua du, giam kich thuoc pixel roi nen lai.
- Insert JPEG vao bang `assets.data`.
- Giu `bioImageUrl` dang `/images/{filename}`.
- Filename sau import nen doi sang `.jpg`.

## 9. Logic Backend Tren D1

### 9.1. `site-info`

Output can giu:

```json
{
  "siteName": "HN MOD",
  "siteDescription": "Lay key mien phi su dung Proxy FF !!",
  "bioImageUrl": "/images/...",
  "adminLink": "https://...",
  "groupLink": "https://...",
  "keysRemaining": 123
}
```

Query:

```sql
SELECT COUNT(*) AS count FROM keys WHERE status = 'available';
```

Ket qua:

```text
keysRemaining = available_count
```

Ly do: token pending khong giu key nua, nen khong duoc tinh la key con lai.

### 9.2. `create-link`

Pseudo logic:

```text
method phai la POST
ip = lay tu CF-Connecting-IP hoac X-Forwarded-For
tao token moi moi lan user bam lay key
insert token vao DB voi key_id/key_value = null
expires_at = now + 3600
destUrl = (BASE_URL neu co, neu khong dung request origin) + "/k/" + token
shortUrl = goi shortener, fail thi fallback destUrl
tra { success: true, url: shortUrl }
```

Insert token moi:

```sql
INSERT INTO tokens(
  token,
  key_id,
  key_value,
  ip,
  expires_at,
  claimed_at,
  status,
  created_at,
  updated_at
)
VALUES (?1, NULL, NULL, ?2, ?3, NULL, 'pending', ?4, ?4);
```

Trong do:

- `?3 = nowSeconds() + 3600`.
- `?4 = nowSeconds()`.

Ghi chu:

- Khong check token cu theo IP.
- Khong lay key tu bang `keys`.
- Khong set key `reserved`.
- Neu kho key dang het, van co the tao token. Khi user vao trang token va bam lay key thi moi tra thong bao het key. Cach nay dung voi yeu cau "luc tao token chua lay key tu kho".

### 9.3. `reveal-key`

Endpoint nay duoc trang `/k/{token}` goi khi user bam nut `Lay key`.

Pseudo logic:

```text
doc token tu query hoac path /k/{token}
neu thieu token -> Token khong hop le
neu token khong ton tai -> Token khong hop le hoac da het han
neu token het han -> bao token het han, khong tra key ve kho
neu token da co key -> tra lai dung key da gan
neu token con han va chua co key -> claim 1 key available, gan key vao token, tra key
neu het key luc claim -> tra "Het key! Vui long lien he admin."
```

Kiem tra token:

```sql
SELECT token, key_id, key_value, expires_at, status
FROM tokens
WHERE token = ?1
LIMIT 1;
```

Neu token da co key:

```text
tra { success: true, key: token.key_value }
```

Claim key lan dau nen lam bang mot cau `UPDATE ... RETURNING` co dieu kien de tranh 1 token rut nhieu key. Trigger `trg_tokens_claim_key` se tu chuyen key sang `consumed` sau khi token duoc gan key.

```sql
UPDATE tokens
SET
  key_id = (
    SELECT id
    FROM keys
    WHERE status = 'available'
    ORDER BY id
    LIMIT 1
  ),
  key_value = (
    SELECT value
    FROM keys
    WHERE status = 'available'
    ORDER BY id
    LIMIT 1
  ),
  claimed_at = ?2,
  status = 'claimed',
  updated_at = ?2
WHERE token = ?1
  AND status = 'pending'
  AND expires_at > ?2
  AND key_id IS NULL
  AND EXISTS (
    SELECT 1 FROM keys WHERE status = 'available'
  )
RETURNING key_id, key_value;
```

Sau cau SQL nay:

- Neu co row tra ve -> tra `key_value` cho user.
- Neu khong co row -> doc lai token:
  - Token da co `key_value` -> tra lai key do.
  - Token het han -> bao token het han.
  - Token con pending nhung khong co key available -> bao het key.
  - Token khong ton tai -> bao token khong hop le.
- Unique index `idx_tokens_key_id_unique` bao ve viec 2 token khong the gan cung 1 key.
- Neu gap loi unique constraint trong canh tranh hiem, backend nen doc lai token va retry claim 1 lan.

### 9.4. Cleanup Worker moi 1 tieng

Worker rieng chay bang Cron Trigger `0 * * * *`.

Hanh vi:

- Chay moi 1 tieng theo UTC.
- Don token het han trong bang `tokens`.
- Khong tra key ve kho.
- Co the xoa truc tiep token het han hoac mark `expired` roi xoa sau N ngay neu can audit.

Phuong an khuyen nghi de bang gon:

```sql
DELETE FROM tokens
WHERE expires_at <= ?1;
```

Neu muon giu audit ngan han:

```sql
UPDATE tokens
SET status = 'expired', updated_at = ?1
WHERE expires_at <= ?1 AND status IN ('pending', 'claimed');

DELETE FROM tokens
WHERE status = 'expired' AND updated_at <= ?2;
```

Trong do `?2` co the la `now - 7 * 86400`.

Luu y bat buoc:

- `reveal-key` van phai check `expires_at` tai thoi diem user bam lay key.
- Khong dua logic hop le/het han phu thuoc hoan toan vao cron, vi cron co the chay tre vai phut.

### 9.5. Admin keys

List:

```sql
SELECT value FROM keys WHERE status = 'available' ORDER BY id;
```

Add:

```sql
INSERT OR IGNORE INTO keys(value, status, created_at, updated_at)
VALUES (?, 'available', ?, ?);
```

Delete:

```sql
DELETE FROM keys
WHERE value = ? AND status = 'available';
```

Clear:

```sql
DELETE FROM keys
WHERE status = 'available';
```

Giu hanh vi cu:

- Dashboard chi quan ly kho key available.
- Key da consumed khong hien trong list.

### 9.6. Admin config

Get config:

- Tra cac field public/editable.
- Khong tra secret raw.

Save config:

- Chi update allowlist field.
- Neu password rong thi giu password cu.
- Neu API key rong thi giu API key cu.
- Neu co API key moi thi luu vao secret/env theo quy trinh deploy, hoac luu D1 neu bat buoc can sua truc tiep trong dashboard.

Can can bang:

- Neu admin dashboard bat buoc sua API key online nhu hien tai, co the luu encrypted value trong D1.
- Neu uu tien bao mat, chuyen API key sang Cloudflare secret va khong sua qua dashboard.

De giu hanh vi 100%, phase 1 co the tiep tuc cho sua API key trong dashboard, nhung can mask khi get config va redact log.

### 9.7. Admin image upload

Giao dien admin giu lai form upload hien tai, chi them xu ly truoc khi gui request.

Xu ly tren admin UI:

- Co file `image`.
- Chap nhan input PNG, JPG/JPEG, GIF, WebP neu browser doc duoc.
- Doc file bang `createImageBitmap()` hoac `HTMLImageElement`.
- Ve anh vao `<canvas>`.
- Export JPEG bang `canvas.toBlob("image/jpeg", quality)`.
- Neu JPEG >= 2MB, giam quality dan, vi du `0.92 -> 0.85 -> 0.75 -> 0.65 -> 0.55`.
- Neu quality thap ma van >= 2MB, giam kich thuoc pixel, vi du scale `0.85` moi vong, roi export lai.
- File gui len backend luon la JPEG va size < 2MB.
- Ten file random co duoi `.jpg`.

Validate tren Pages Function:

- Dung `request.formData()`.
- Co file `image`.
- Size < 2MB.
- Magic bytes phai la JPEG.
- `content_type` luu la `image/jpeg`.
- Insert BLOB vao `assets.data`.
- Update `config.bioImageUrl = "/images/{filename}"`.

Serve anh:

- `GET /images/{filename}`
- Tim metadata D1.
- Lay `data` BLOB tu D1.
- Tra `Content-Type: image/jpeg`.
- Cache public, co the dung `Cache-Control: public, max-age=604800, immutable`.

Ghi chu:

- Khong dung R2.
- Khong thay doi layout admin lon; chi thay logic upload trong `admin/dashboard.html`.
- Backend khong nen nhan anh >2MB de tranh vuot gioi han D1.

## 10. Config Cloudflare

### 10.1. `wrangler.toml` mau

```toml
name = "getkeyff-hn"
pages_build_output_dir = "./public"
compatibility_date = "2026-06-13"

[[d1_databases]]
binding = "DB"
database_name = "getkey_hnmod_prod"
database_id = "PASTE_D1_DATABASE_ID"

[vars]
SHORTENER_API_URL = "https://vuotlink.net/api"
SITE_DOMAIN = "getkey.hnmod.top"
```

### 10.2. `wrangler.cleanup.toml` mau

Worker cleanup token la Worker rieng, deploy cung repo nhung dung config rieng.

```toml
name = "getkeyff-hn-token-cleanup"
main = "workers/cleanup-tokens.js"
compatibility_date = "2026-06-13"
workers_dev = false

[[d1_databases]]
binding = "DB"
database_name = "getkey_hnmod_prod"
database_id = "PASTE_D1_DATABASE_ID"

[triggers]
crons = ["0 * * * *"]
```

`workers/cleanup-tokens.js` can export scheduled handler:

```js
export default {
  async scheduled(event, env, ctx) {
    const now = Math.floor(Date.now() / 1000);
    ctx.waitUntil(
      env.DB.prepare("DELETE FROM tokens WHERE expires_at <= ?")
        .bind(now)
        .run()
    );
  }
};
```

Secrets khong dat trong `wrangler.toml`:

```text
SHORTENER_API_KEY
SESSION_SECRET
ADMIN_PASSWORD_PEPPER
```

### 10.3. Tao resource

```bash
npm install --save-dev wrangler
npx wrangler d1 create getkey_hnmod_prod
```

Sau khi tao D1, dien `database_id` vao `wrangler.toml`.

Apply schema:

```bash
npx wrangler d1 execute getkey_hnmod_prod --file=./migrations/0001_init.sql --remote
```

Deploy cleanup Worker:

```bash
npx wrangler deploy --config wrangler.cleanup.toml
```

Dat secrets:

```bash
npx wrangler pages secret put SHORTENER_API_KEY --project-name=getkeyff-hn
npx wrangler pages secret put SESSION_SECRET --project-name=getkeyff-hn
npx wrangler pages secret put ADMIN_PASSWORD_PEPPER --project-name=getkeyff-hn
```

Neu command secret thay doi theo version Wrangler, co the dat qua Cloudflare Dashboard:

```text
Workers & Pages -> getkeyff-hn -> Settings -> Environment variables
```

### 10.4. Local dev

```bash
npx wrangler pages dev ./public --d1 DB=getkey_hnmod_prod
```

Hoac dung config trong `wrangler.toml`:

```bash
npx wrangler pages dev ./public
```

## 11. GitHub Actions Deploy

### 11.1. GitHub secrets can co

Trong GitHub repo:

```text
CLOUDFLARE_ACCOUNT_ID
CLOUDFLARE_API_TOKEN
```

API token Cloudflare can co quyen deploy Pages va doc/sua resource lien quan.

Khong commit:

- `SHORTENER_API_KEY`
- `SESSION_SECRET`
- `ADMIN_PASSWORD_PEPPER`
- `data/config.json`
- `data/keys.txt`
- `data/tokens.json`
- `data/debug.log`

### 11.2. Workflow mau

File:

```text
.github/workflows/deploy-pages.yml
```

Noi dung:

```yaml
name: Deploy Cloudflare Pages

on:
  push:
    branches:
      - main
  workflow_dispatch:

jobs:
  deploy:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      deployments: write
    steps:
      - name: Checkout
        uses: actions/checkout@v6

      - name: Setup Node
        uses: actions/setup-node@v5
        with:
          node-version: 22

      - name: Install dependencies
        run: npm ci

      - name: Validate
        run: npm test --if-present

      - name: Deploy to Cloudflare Pages
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: pages deploy ./public --project-name=getkeyff-hn --branch=main

      - name: Deploy token cleanup Worker
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: deploy --config wrangler.cleanup.toml
```

Neu du an khong co build step thi `public/` la output truc tiep. Workflow deploy 2 thanh phan:

- Pages project `getkeyff-hn` de serve UI va API request-time.
- Worker `getkeyff-hn-token-cleanup` de don token het han moi 1 tieng.

## 12. Bao Mat Va Secret

### 12.1. Bat buoc lam truoc khi public GitHub

Repo hien tai co file data chua secret that. Truoc khi push len GitHub:

- Xoa `data/` khoi repo.
- Them `.gitignore`.
- Rotate mat khau admin.
- Rotate API key shortener.
- Tao `SESSION_SECRET` moi.
- Xoa/redact `debug.log`.

`.gitignore` nen co:

```gitignore
data/
*.log
.wrangler/
.dev.vars
node_modules/
```

### 12.2. Admin session

Khuyen nghi phase 1:

- Dung session id random 32 bytes.
- Ky cookie bang HMAC Web Crypto.
- Luu session trong D1.
- Cookie flags: `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, `Max-Age=604800`.
- Logout xoa session trong D1.

### 12.3. CSRF

Vi admin API dung cookie, cac admin POST nen them CSRF:

- Login tao `csrf_token`.
- `admin-check` tra csrf token neu admin hop le.
- Dashboard gui header `X-CSRF-Token`.
- Backend check header voi session.

Hanh vi nguoi dung khong doi, chi them bao ve ben trong.

### 12.4. Secret trong config API

`admin-config-get` khong nen tra:

- `adminPassword`
- `shortenerApiKey`
- `sessionSecret`
- pepper/hash raw

Thay vao do tra:

```json
{
  "hasShortenerApiKey": true,
  "shortenerApiKeyMasked": "ec11...d8"
}
```

## 13. Ke Hoach Migration Theo Giai Doan

### Phase 0: Dong bang va backup

- Backup toan bo VPS data.
- Export `config.json`, `keys.txt`, `tokens.json`, `images/`.
- Dat maintenance ngan neu muon import token chinh xac.
- Rotate secret truoc khi public repo.

### Phase 1: Chuan hoa repo

- Tao `legacy-vps/`.
- Copy code VPS cu vao `legacy-vps/` de tham khao khi can, khong xoa ngay file cu.
- Tao `public/`.
- Copy HTML can deploy vao `public/`.
- Tao `_redirects`, `_routes.json`.
- Tao `functions/[[path]].js`.
- Tao `workers/cleanup-tokens.js`.
- Tao `src/` cho logic backend.
- Tao `migrations/0001_init.sql`.
- Tao `wrangler.cleanup.toml`.
- Them `.gitignore`.

### Phase 2: Port backend sang Pages Functions

Port cac module:

- request JSON/body/form-data.
- cookie/session.
- config D1.
- keys D1.
- tokens D1.
- shortener fetch.
- image upload D1 BLOB.
- response JSON/text/image.
- cleanup Worker scheduled handler.

Giu API contract cu.

### Phase 3: Chuan bi D1 trong

- Chay migration SQL.
- Khong import data cu.
- D1 production bat dau trong.
- Sau khi deploy, them key/upload anh/cau hinh site qua admin dashboard.

### Phase 4: Deploy preview

- Tao Pages project `getkeyff-hn`.
- Project duoc tao kieu manual upload/direct upload, khong Connect to Git trong Cloudflare Pages.
- Bind D1.
- Dat env vars/secrets.
- Deploy Pages va cleanup Worker bang GitHub Actions hoac Wrangler.
- Test preview URL cua Cloudflare.
- Kiem tra Worker co cron trigger `0 * * * *`.

### Phase 5: Cutover domain

- Gan custom domain `getkey.hnmod.top`.
- Kiem tra SSL.
- Tro DNS ve Cloudflare Pages.
- Test full flow production.
- Sau khi on dinh moi tat VPS route cu.

### Phase 6: Clone web thu hai sau nay

Khong can doi code:

- Tao Pages project moi.
- Tao D1 database moi.
- Gan domain moi.
- Dat config va secrets rieng; chi dat `BASE_URL` neu can ep link ve mot domain co dinh.
- Deploy cung repo hoac fork/clone repo.

## 14. Checklist Kiem Thu Chap Nhan

Public flow:

- `GET /api.php?action=site-info` tra siteName, siteDescription, bioImageUrl, adminLink, groupLink, keysRemaining.
- User bam lay key tao token moi, nhan link rut gon hoac fallback `/k/{token}`.
- Luc tao token, DB record co `key_id=NULL` va `key_value=NULL`.
- Cung IP bam nhieu lan tao nhieu token khac nhau.
- Viec tao token khong lam giam so key available.
- Tai `/k/{token}`, user bam `Lay key` thi backend moi lay 1 key available va gan vao token.
- Bam lai `Lay key` tren cung token tra lai dung key da gan, khong tru them key.
- Het key tai luc claim tra message `Het key! Vui long lien he admin.`.
- Token het han bi tu choi khi user bam lay key.
- Cleanup Worker chay moi 1 tieng va don token het han.
- Token het han khong tra key ve kho.
- `keysRemaining` bang `available keys`.

Admin flow:

- Admin login duoc.
- Admin check redirect dung.
- Them key moi.
- Them key trung khong tao duplicate.
- Xoa key available.
- Xoa tat ca key available.
- Luu config site.
- Doi mat khau admin.
- Upload PNG/WebP/GIF/JPG, UI convert thanh JPEG <2MB va backend luu vao D1.
- Anh upload qua `/images/{filename}` tra `Content-Type: image/jpeg`.
- Anh bio hien tren trang chu va trang reveal.
- Logout xoa session.

Security/deploy:

- Repo GitHub khong co `data/config.json`, `keys.txt`, `tokens.json`, `debug.log`.
- API key rut gon khong xuat hien trong log.
- GitHub Actions deploy thanh cong.
- Cloudflare Pages binding D1 dung production.
- Cleanup Worker binding dung D1 production va co cron trigger moi 1 tieng.
- Custom domain `getkey.hnmod.top` hoat dong HTTPS.

## 15. Rui Ro Va Cach Xu Ly

### 15.1. Anh upload vuot gioi han D1

Xu ly:

- Khong luu file goc vao D1.
- Admin UI convert moi anh sang JPEG.
- Giam quality va scale pixel cho den khi JPEG <2MB.
- Backend reject neu file gui len khong phai JPEG hoac >=2MB.
- Neu anh qua lon/qua phuc tap khong nen duoc duoi 2MB, hien message yeu cau chon anh nho hon.

### 15.2. Race condition khi cap key

Xu ly:

- Khong rut key luc `create-link`.
- Claim key tai `reveal-key` bang SQL co dieu kien, `UPDATE ... RETURNING`.
- Token da co key thi luon tra key cu, khong claim key moi.
- Dung unique index `idx_tokens_key_id_unique` de chan 2 token gan cung 1 key.
- Dung trigger `trg_tokens_claim_key` de chuyen key sang `consumed`.
- Them index `idx_keys_status_id`.

### 15.3. Secret bi public

Xu ly:

- Rotate tat ca secret truoc khi push.
- Them `.gitignore`.
- Dung GitHub secrets va Cloudflare secrets.
- Redact log.

### 15.4. API shortener fail

Hanh vi giu nhu cu:

- Log response da redact.
- Fallback ve link goc `/k/{token}`.
- Van tra `{ success: true, url: destUrl }`.

### 15.5. Khac biet IP tren Cloudflare

Xu ly:

- Uu tien header `CF-Connecting-IP`.
- Fallback `X-Forwarded-For`.
- Cuoi cung la `unknown`.

## 16. Tai Lieu Cloudflare Can Doi Chieu

- Pages Functions routing: https://developers.cloudflare.com/pages/functions/routing/
- Pages Functions bindings: https://developers.cloudflare.com/pages/functions/bindings/
- Pages Wrangler configuration: https://developers.cloudflare.com/pages/functions/wrangler-configuration/
- Direct upload voi CI/GitHub Actions: https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/
- D1 getting started va bindings: https://developers.cloudflare.com/d1/get-started/
- D1 Worker Binding API: https://developers.cloudflare.com/d1/worker-api/
- D1 `batch()` transaction behavior: https://developers.cloudflare.com/d1/worker-api/d1-database/
- D1 limits: https://developers.cloudflare.com/d1/platform/limits/
- Workers Cron Triggers: https://developers.cloudflare.com/workers/configuration/cron-triggers/

## 17. Quyet Dinh Chot Cho Ban Dau

Lua chon de bat dau migration:

1. Chi lam 1 site production: `getkey.hnmod.top`.
2. Giu frontend gan nhu nguyen trang, chi chuyen file vao `public/`.
3. Giu API `api.php?action=...` de tranh doi UI nhieu.
4. Dung Pages Functions lam backend.
5. Dung D1 cho config, keys, tokens, sessions, logs va anh bio.
6. Khong dung R2.
7. Anh upload duoc convert thanh JPEG <2MB, luu vao D1 BLOB.
8. Token TTL la 3600 giay.
9. Dung Worker Cron Trigger `0 * * * *` de don token het han moi 1 tieng.
10. Flow lay key moi: `create-link` tao token key null, `reveal-key` moi claim key va gan vao token.
11. Mot IP co the tao nhieu token.
12. Token da co key thi bam lai tra key cu, khong rut them key.
13. Giao dien giu lai cac phan can thiet, chi sua toi thieu cho flow token va upload anh.
14. Phase 1 copy code cu vao `legacy-vps/` de tham khao, khong xoa ngay.
15. Deploy bang GitHub Actions voi `cloudflare/wrangler-action@v3`.
16. Khong commit data/secret len GitHub.
17. Web thu hai se clone sau bang Pages project + D1/secrets rieng.
