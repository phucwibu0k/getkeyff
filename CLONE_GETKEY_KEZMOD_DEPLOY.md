# Clone Doc Lap 100% Sang getkey.kezmod.top

Tai lieu nay chi tap trung vao mot muc tieu duy nhat: tao mot web `getkey.kezmod.top` **giong giao dien va code voi** `getkey.hnmod.top`, nhung **tat ca moi thu hoat dong rieng le**:

- Pages project rieng.
- D1 database rieng.
- Data keys/tokens/sessions/config/debug/anh rieng.
- Cleanup Worker rieng.
- Cron trigger rieng.
- Environment variables rieng.
- Secrets rieng.
- Custom domain rieng.
- Admin password/config rieng.

Khong dung phuong an alias domain. Khong bind chung D1. Khong dung chung cleanup Worker.

## 1. Kien truc muc tieu

Site HN hien tai:

```text
Domain:          getkey.hnmod.top
Pages project:   getkeyff-hn
D1 database:     getkey_hnmod_prod
Cleanup Worker:  getkeyff-hn-token-cleanup
Pages data:      keys/config/tokens/admin_sessions/assets/debug_logs cua HN
```

Site KEZ moi:

```text
Domain:          getkey.kezmod.top
Pages project:   getkeyff-kez
D1 database:     getkey_kezmod_prod
Cleanup Worker:  getkeyff-kez-token-cleanup
Pages data:      keys/config/tokens/admin_sessions/assets/debug_logs cua KEZ
```

Hai site dung chung source code trong repo:

```text
public/
functions/
src/api/
workers/
migrations/
```

Nhung khi deploy len Cloudflare, moi site chay voi project, database, env va worker rieng.

## 2. Nguyen tac bat buoc de tach biet hoan toan

1. `getkeyff-kez` phai la Pages project moi, khong phai custom domain gan vao `getkeyff-hn`.
2. `getkey_kezmod_prod` phai la D1 database moi.
3. Pages project `getkeyff-kez` phai bind `DB` vao `getkey_kezmod_prod`, khong bind vao `getkey_hnmod_prod`.
4. Cleanup Worker KEZ phai la Worker moi `getkeyff-kez-token-cleanup`.
5. Cleanup Worker KEZ phai bind `DB` vao `getkey_kezmod_prod`.
6. Secrets cua KEZ phai set tren Pages project `getkeyff-kez`.
7. `BASE_URL` cua KEZ, neu dat, phai la `https://getkey.kezmod.top`.
8. Anh bio upload tren HN khong tu dong co tren KEZ; can upload lai vao admin KEZ neu muon giong y het.
9. Key trong HN khong tu dong co trong KEZ; can import/them lai key vao admin KEZ neu muon.

## 3. File nao can sua trong repo

Neu muon van deploy ca HN va KEZ tu cung repo, can them/sua:

```text
CLONE_GETKEY_KEZMOD_DEPLOY.md       Tai lieu nay
wrangler.cleanup.kez.toml           Them moi, config cleanup Worker KEZ
package.json                        Them script KEZ neu muon chay lenh ngan gon
.github/workflows/deploy-pages.yml  Them deploy step KEZ neu muon GitHub Actions deploy ca hai
```

Khong can sua code app:

```text
public/index.html
public/getkey.html
public/admin/index.html
public/admin/dashboard.html
functions/[[path]].js
src/api/*.js
workers/cleanup-tokens.js
migrations/0001_init.sql
public/_routes.json
public/_redirects
```

Ly do: code da doc database/config/secrets tu Cloudflare environment. Chi can moi site co binding/env rieng thi data se tach rieng.

## 4. Dat ten resource

Dung dung bo ten nay de tranh nham:

```text
Pages project KEZ:      getkeyff-kez
D1 database KEZ:        getkey_kezmod_prod
Cleanup Worker KEZ:     getkeyff-kez-token-cleanup
Custom domain KEZ:      getkey.kezmod.top
D1 binding name:        DB
Production BASE_URL:    https://getkey.kezmod.top
```

Khong dung lai cac ten/ID nay cua HN:

```text
getkeyff-hn
getkey_hnmod_prod
getkeyff-hn-token-cleanup
getkey.hnmod.top
ed97e988-3beb-4ef0-a5f4-960f4d2b5c40
```

## 5. Tao Pages project KEZ

Dang nhap Wrangler neu chua login:

```bash
npx wrangler login
```

Tao Pages project moi:

```bash
npx wrangler pages project create getkeyff-kez --production-branch=main
```

Hoac tao bang Cloudflare Dashboard:

```text
Cloudflare Dashboard
-> Workers & Pages
-> Create application
-> Pages
-> Upload assets / Direct Upload
-> Project name: getkeyff-kez
```

Khong add `getkey.kezmod.top` vao project `getkeyff-hn`. Domain KEZ phai gan vao project `getkeyff-kez`.

## 6. Tao D1 database KEZ

Tao database moi:

```bash
npx wrangler d1 create getkey_kezmod_prod
```

Sau khi tao xong, copy `database_id` cua `getkey_kezmod_prod`.

Vi du:

```toml
[[d1_databases]]
binding = "DB"
database_name = "getkey_kezmod_prod"
database_id = "PASTE_KEZ_D1_DATABASE_ID"
```

Neu tao bang Dashboard:

```text
Cloudflare Dashboard
-> Workers & Pages
-> D1 SQL Database
-> Create database
-> Database name: getkey_kezmod_prod
```

## 7. Apply schema vao D1 KEZ

Chay migration cho database moi:

```bash
npx wrangler d1 execute getkey_kezmod_prod --file=./migrations/0001_init.sql --remote
```

Kiem tra cac bang da co:

```bash
npx wrangler d1 execute getkey_kezmod_prod --remote --command "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;"
```

Can thay cac bang:

```text
admin_sessions
assets
config
debug_logs
keys
tokens
```

Kiem tra database moi dang trong:

```bash
npx wrangler d1 execute getkey_kezmod_prod --remote --command "SELECT COUNT(*) AS keys_count FROM keys;"
```

Ket qua ban dau nen la:

```text
keys_count = 0
```

## 8. Bind D1 KEZ vao Pages project KEZ

Vao:

```text
Cloudflare Dashboard
-> Workers & Pages
-> getkeyff-kez
-> Settings
-> Functions / Bindings
-> D1 database bindings
```

Them binding:

```text
Variable name: DB
D1 database: getkey_kezmod_prod
```

Neu Dashboard co tach Production/Preview, set it nhat cho Production. Neu muon test preview, set ca Preview.

Day la buoc quan trong nhat. Code backend dang goi:

```js
env.DB.prepare(...)
```

Nen binding name phai dung la `DB`.

## 9. Dat env va secrets rieng cho Pages KEZ

Vao:

```text
Cloudflare Dashboard
-> Workers & Pages
-> getkeyff-kez
-> Settings
-> Environment variables
```

Them variables cho Production:

```text
SHORTENER_API_URL=https://vuotlink.net/api
SITE_DOMAIN=getkey.kezmod.top
BASE_URL=https://getkey.kezmod.top
```

Giai thich:

- `SHORTENER_API_URL` la endpoint shortener.
- `SITE_DOMAIN` dung de ghi chu/quan ly domain cua site.
- `BASE_URL` ep link token cua KEZ luon co dang `https://getkey.kezmod.top/k/{token}`.

Dat secrets rieng cho Pages project `getkeyff-kez`:

```text
SHORTENER_API_KEY=api-key-vuotlink-cua-ban
SESSION_SECRET=chuoi-ngau-nhien-dai-rieng-cho-kez
```

Tao `SESSION_SECRET` moi:

```bash
openssl rand -hex 32
```

Dat secret bang CLI:

```bash
npx wrangler pages secret put SHORTENER_API_KEY --project-name=getkeyff-kez
npx wrangler pages secret put SESSION_SECRET --project-name=getkeyff-kez
```

Luu y:

- `SESSION_SECRET` nen khac site HN.
- `SHORTENER_API_KEY` co the khac HN neu ban co API key rieng. Neu bat buoc dung chung key shortener thi data web van tach rieng, nhung shortener account se chung.
- Khong commit secret vao repo.

## 10. Them cleanup Worker config rieng

Tao file moi:

```text
wrangler.cleanup.kez.toml
```

Noi dung:

```toml
name = "getkeyff-kez-token-cleanup"
main = "workers/cleanup-tokens.js"
compatibility_date = "2026-06-13"
workers_dev = false

[[d1_databases]]
binding = "DB"
database_name = "getkey_kezmod_prod"
database_id = "PASTE_KEZ_D1_DATABASE_ID"

[triggers]
crons = ["0 * * * *"]
```

Thay:

```text
PASTE_KEZ_D1_DATABASE_ID
```

bang database ID that cua `getkey_kezmod_prod`.

Khong sua `wrangler.cleanup.toml` hien tai neu file do van dung cho HN.

Deploy cleanup Worker KEZ:

```bash
npx wrangler deploy --config wrangler.cleanup.kez.toml
```

Kiem tra:

```text
Cloudflare Dashboard
-> Workers & Pages
-> getkeyff-kez-token-cleanup
-> Settings / Bindings
```

Can thay:

```text
DB -> getkey_kezmod_prod
```

Kiem tra cron:

```text
Cloudflare Dashboard
-> Workers & Pages
-> getkeyff-kez-token-cleanup
-> Triggers
-> Cron Triggers
```

Can thay:

```text
0 * * * *
```

## 11. Them scripts KEZ vao package.json

Trong `package.json`, giu cac script HN hien co va them cac script KEZ:

```json
{
  "scripts": {
    "deploy:kez": "wrangler pages deploy ./public --project-name=getkeyff-kez --branch=main",
    "deploy:cleanup:kez": "wrangler deploy --config wrangler.cleanup.kez.toml",
    "db:migrate:kez": "wrangler d1 execute getkey_kezmod_prod --file=./migrations/0001_init.sql --remote"
  }
}
```

Sau do co the chay:

```bash
npm run db:migrate:kez
npm run deploy:kez
npm run deploy:cleanup:kez
```

Neu khong muon sua `package.json`, co the chay truc tiep cac lenh `npx wrangler ...` trong tai lieu nay.

## 12. Deploy Pages KEZ

Check code:

```bash
npm ci
npm run check
```

Deploy:

```bash
npx wrangler pages deploy ./public --project-name=getkeyff-kez --branch=main
```

Hoac neu da them script:

```bash
npm run deploy:kez
```

Sau deploy, test URL tam:

```text
https://getkeyff-kez.pages.dev/
https://getkeyff-kez.pages.dev/api.php?action=site-info
https://getkeyff-kez.pages.dev/admin/
```

Neu da dat `BASE_URL=https://getkey.kezmod.top`, link token tao tu pages.dev van se tro ve domain production `getkey.kezmod.top`. Dieu nay dung cho production clone doc lap.

## 13. Gan custom domain getkey.kezmod.top

Vao:

```text
Cloudflare Dashboard
-> Workers & Pages
-> getkeyff-kez
-> Custom domains
-> Set up a domain
-> getkey.kezmod.top
```

Neu `kezmod.top` nam trong cung Cloudflare account, Cloudflare co the tao DNS record tu dong.

Neu phai tao DNS thu cong:

```text
Type: CNAME
Name: getkey
Target: getkeyff-kez.pages.dev
```

Quan trong:

- Custom domain phai gan vao `getkeyff-kez`.
- Khong gan `getkey.kezmod.top` vao `getkeyff-hn`.
- Khong tro CNAME ve `getkeyff-hn.pages.dev`.

Sau khi DNS/SSL active, test:

```text
https://getkey.kezmod.top/
https://getkey.kezmod.top/api.php?action=site-info
https://getkey.kezmod.top/admin/
```

## 14. Cai dat admin/config rieng cho KEZ

Vao:

```text
https://getkey.kezmod.top/admin/
```

Mat khau mac dinh neu D1 moi:

```text
admin123
```

Sau khi login:

1. Doi mat khau admin KEZ.
2. Dat ten trang/mota giong HN neu muon.
3. Dat link admin rieng.
4. Dat link nhom rieng.
5. Upload anh bio lai neu muon giong HN.
6. Them keys rieng cho KEZ.
7. Test shortener.

Vi D1 KEZ moi hoan toan rieng, cac muc sau khong tu dong copy tu HN:

```text
config
keys
tokens
admin_sessions
assets
debug_logs
```

Neu muon giao dien/config giong y het HN, can xem admin HN va nhap lai vao admin KEZ, hoac export/import D1 co chon loc. Cach an toan nhat la nhap lai config va upload lai anh.

## 15. Cap nhat GitHub Actions de deploy ca hai site

File hien tai:

```text
.github/workflows/deploy-pages.yml
```

Dang deploy HN:

```yaml
      - name: Deploy Pages
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: pages deploy ./public --project-name=getkeyff-hn --branch=main

      - name: Deploy cleanup Worker
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: deploy --config wrangler.cleanup.toml
```

Them tiep 2 step KEZ:

```yaml
      - name: Deploy Pages KEZ
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: pages deploy ./public --project-name=getkeyff-kez --branch=main

      - name: Deploy cleanup Worker KEZ
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: deploy --config wrangler.cleanup.kez.toml
```

Ket qua moi lan push `main`:

```text
Deploy HN Pages              -> getkeyff-hn
Deploy HN cleanup Worker     -> getkeyff-hn-token-cleanup
Deploy KEZ Pages             -> getkeyff-kez
Deploy KEZ cleanup Worker    -> getkeyff-kez-token-cleanup
```

GitHub secrets `CLOUDFLARE_ACCOUNT_ID` va `CLOUDFLARE_API_TOKEN` co the dung chung neu hai project nam cung Cloudflare account. Token can co quyen Pages/Workers/D1 tuong ung.

## 16. Checklist deploy tu dau den cuoi

Chuan bi resource:

- [ ] Tao Pages project `getkeyff-kez`.
- [ ] Tao D1 database `getkey_kezmod_prod`.
- [ ] Luu lai D1 database ID cua KEZ.
- [ ] Apply `migrations/0001_init.sql` vao `getkey_kezmod_prod`.
- [ ] Bind Pages `getkeyff-kez`: `DB -> getkey_kezmod_prod`.
- [ ] Set env `SHORTENER_API_URL=https://vuotlink.net/api`.
- [ ] Set env `SITE_DOMAIN=getkey.kezmod.top`.
- [ ] Set env `BASE_URL=https://getkey.kezmod.top`.
- [ ] Set secret `SHORTENER_API_KEY` cho `getkeyff-kez`.
- [ ] Set secret `SESSION_SECRET` rieng cho `getkeyff-kez`.

Repo:

- [ ] Tao `wrangler.cleanup.kez.toml`.
- [ ] Dien dung `database_id` KEZ vao `wrangler.cleanup.kez.toml`.
- [ ] Them script KEZ vao `package.json` neu muon.
- [ ] Them step KEZ vao GitHub Actions neu muon auto deploy.

Deploy:

- [ ] Chay `npm run check`.
- [ ] Deploy Pages `getkeyff-kez`.
- [ ] Deploy Worker `getkeyff-kez-token-cleanup`.
- [ ] Kiem tra Worker KEZ bind `DB -> getkey_kezmod_prod`.
- [ ] Kiem tra Worker KEZ co cron `0 * * * *`.
- [ ] Add custom domain `getkey.kezmod.top` vao Pages `getkeyff-kez`.
- [ ] DNS `getkey` tro ve `getkeyff-kez.pages.dev`.

Admin:

- [ ] Login `https://getkey.kezmod.top/admin/` bang `admin123`.
- [ ] Doi password admin KEZ.
- [ ] Cai dat site name/description/link admin/link group.
- [ ] Upload lai anh bio.
- [ ] Them keys rieng cho KEZ.
- [ ] Test lay key tren public page.
- [ ] Test claim key tai `/k/{token}`.

## 17. Checklist kiem tra tach biet

Kiem tra Pages project KEZ:

```text
Workers & Pages -> getkeyff-kez -> Settings -> Bindings
```

Phai la:

```text
DB -> getkey_kezmod_prod
```

Kiem tra cleanup Worker KEZ:

```text
Workers & Pages -> getkeyff-kez-token-cleanup -> Settings -> Bindings
```

Phai la:

```text
DB -> getkey_kezmod_prod
```

Kiem tra Pages project HN van rieng:

```text
Workers & Pages -> getkeyff-hn -> Settings -> Bindings
```

Phai van la:

```text
DB -> getkey_hnmod_prod
```

Kiem tra data khong chung:

```bash
npx wrangler d1 execute getkey_hnmod_prod --remote --command "SELECT COUNT(*) AS hn_keys FROM keys;"
npx wrangler d1 execute getkey_kezmod_prod --remote --command "SELECT COUNT(*) AS kez_keys FROM keys;"
```

Hai con so co the khac nhau. Them key vao KEZ khong duoc lam tang `hn_keys`.

Kiem tra token KEZ tao dung domain:

```text
https://getkey.kezmod.top/
-> Lay Key Mien Phi
-> link cuoi phai ve https://getkey.kezmod.top/k/{token}
```

Neu link ve `getkey.hnmod.top`, `BASE_URL` cua KEZ dang sai.

## 18. Loi thuong gap

### KEZ dung chung data voi HN

Gan sai D1 binding.

Sua:

```text
getkeyff-kez -> Settings -> Bindings -> DB -> getkey_kezmod_prod
```

Va kiem tra `wrangler.cleanup.kez.toml`:

```toml
database_name = "getkey_kezmod_prod"
database_id = "ID cua getkey_kezmod_prod"
```

### Cleanup Worker KEZ xoa nham token HN

Worker KEZ dang bind nham D1 HN.

Sua `wrangler.cleanup.kez.toml`, deploy lai:

```bash
npx wrangler deploy --config wrangler.cleanup.kez.toml
```

### Link token KEZ ve domain HN

Env `BASE_URL` cua KEZ dang sai.

Sua tren Pages project `getkeyff-kez`:

```text
BASE_URL=https://getkey.kezmod.top
```

Sau do deploy lai Pages KEZ.

### API KEZ bao Internal server error

Thuong do:

- Chua bind D1.
- Binding khong ten `DB`.
- Chua migrate schema.
- Bind nham database ID.

Kiem tra:

```bash
npx wrangler d1 execute getkey_kezmod_prod --remote --command "SELECT COUNT(*) AS count FROM keys;"
```

Neu lenh OK nhung web loi, kiem tra binding trong Pages project.

### Admin KEZ khong co anh/config giong HN

Binh thuong, vi D1 KEZ moi trong. Can nhap config/upload anh lai trong admin KEZ.

### Quen password admin KEZ

Reset password ve `admin123`:

```bash
npx wrangler d1 execute getkey_kezmod_prod --remote --command "INSERT INTO config(key,value,updated_at) VALUES('adminPassword','admin123',CAST(strftime('%s','now') AS INTEGER)) ON CONFLICT(key) DO UPDATE SET value='admin123', updated_at=CAST(strftime('%s','now') AS INTEGER);"
```

## 19. Tom tat lenh CLI

Chay lan dau:

```bash
npx wrangler login
npx wrangler pages project create getkeyff-kez --production-branch=main
npx wrangler d1 create getkey_kezmod_prod
npx wrangler d1 execute getkey_kezmod_prod --file=./migrations/0001_init.sql --remote
npx wrangler pages secret put SHORTENER_API_KEY --project-name=getkeyff-kez
npx wrangler pages secret put SESSION_SECRET --project-name=getkeyff-kez
npm run check
npx wrangler pages deploy ./public --project-name=getkeyff-kez --branch=main
npx wrangler deploy --config wrangler.cleanup.kez.toml
```

Cac buoc van can lam tren Dashboard:

```text
Bind DB cho Pages project getkeyff-kez
Set env SHORTENER_API_URL/SITE_DOMAIN/BASE_URL cho getkeyff-kez
Add custom domain getkey.kezmod.top vao getkeyff-kez
Kiem tra cleanup Worker KEZ bind DB dung
```

## 20. Nguon tham khao

- Cloudflare Pages custom domains: https://developers.cloudflare.com/pages/configuration/custom-domains/
- Wrangler Pages deploy command: https://developers.cloudflare.com/workers/wrangler/commands/pages/#pages-deploy
- Wrangler Pages secrets: https://developers.cloudflare.com/workers/wrangler/commands/pages/#pages-secret-put
- Cloudflare D1 Wrangler commands: https://developers.cloudflare.com/d1/wrangler-commands/
- Cloudflare environment variables and secrets: https://developers.cloudflare.com/workers/configuration/environment-variables/
- Wrangler GitHub Action: https://github.com/cloudflare/wrangler-action
