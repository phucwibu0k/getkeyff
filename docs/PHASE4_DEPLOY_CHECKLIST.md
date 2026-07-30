# Deploy truc tiep Cloudflare Pages

Du an nay deploy **truc tiep tu may local bang Wrangler**. Khong dung GitHub Actions va push Git khong tu dong thay doi production.

## Deploy thuong ngay

Trong thu muc repo, sau khi sua code:

```bash
npm install
npx wrangler login
npm run deploy
```

`npm run deploy` tu dong thuc hien theo thu tu:

1. Kiem tra cu phap Functions, Worker va API (`npm run check`).
2. Deploy Pages + Functions trong `public/` va `functions/` len Pages project `getkeyff-hn`.
3. Deploy Worker don token het han `getkeyff-hn-token-cleanup`.

Lenh nay deploy thang len production (`getkey.hnmod.top`). Hay test bang `npm run dev` truoc neu thay doi lon.

Neu chi can deploy mot phan:

```bash
# Chi giao dien/Pages Functions
npm run deploy:pages

# Chi Worker cron cleanup
npm run deploy:cleanup
```

## Dang nhap Wrangler lan dau

Tren may dung de deploy:

```bash
npx wrangler login
npx wrangler whoami
```

Trinh duyet se mo de dang nhap Cloudflare va cap quyen cho Wrangler. Khong can tao hay luu Cloudflare API token trong GitHub.

Neu dung may chu/terminal khong mo duoc trinh duyet, tao Cloudflare API Token co quyen Pages Edit, Workers Scripts Edit va D1 Edit, sau do dat bien moi truong `CLOUDFLARE_API_TOKEN` chi tren may do. Khong ghi token vao source code hay commit len Git.

## Cau hinh production can giu nguyen

- Pages project: `getkeyff-hn`.
- D1 binding `DB`: `getkey_hnmod_prod`.
- Worker cron: quet token het han moi gio (`0 * * * *`) va xoa toan bo token luc 00:00 gio Viet Nam (`0 17 * * *`) de reset quota IP.
- Domain: `getkey.hnmod.top`.
- Secrets `SHORTENER_API_KEY` va `SESSION_SECRET` van nam trong Cloudflare; deploy truc tiep khong xoa hay thay doi chung.

## Chay local va migration

```bash
npm run dev
npm run db:migrate
```

`db:migrate` tac dong D1 production, chi chay khi co file migration moi can ap dung. Khong chay lai neu chi sua giao dien/API ma schema khong doi.

## Kiem tra sau deploy

1. Mo `https://getkey.hnmod.top/` va tao mot link.
2. Vao link token, bam nhan acc va kiem tra flow hoat dong.
3. Mo `https://getkey.hnmod.top/admin/` va kiem tra admin.
4. Trong Cloudflare Dashboard, kiem tra deployment moi cua `getkeyff-hn` va cron trigger cua `getkeyff-hn-token-cleanup` neu vua sua Worker.

## Su co thuong gap

- `Authentication error`: chay lai `npx wrangler login`, sau do `npx wrangler whoami`.
- `Project not found`: kiem tra dang dung Cloudflare account so huu project `getkeyff-hn`.
- Loi D1 binding: kiem tra `database_id` trong `wrangler.toml` va `wrangler.cleanup.toml` deu tro dung `getkey_hnmod_prod`.
- Chi muon xem truoc thay doi: chay `npm run dev`; khong co preview deploy tu Git nua.
