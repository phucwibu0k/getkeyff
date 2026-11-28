# Lịch sử direct deploy và hệ thống chống lấy nhiều key

> Phạm vi tài liệu: chỉ dự án `/home/phuc/getkeyff` — website `getkeyff` chạy tại `getkey.hnmod.top`.
>
> Dự án này **không chuyển sang Telegram Bot**. Mọi lịch sử, tài nguyên hoặc thiết kế thuộc `/home/phuc/botgetkey` đều không nằm trong tài liệu này.

## 1. Tóm tắt

`getkeyff` đã đi qua ba giai đoạn chính:

1. Chạy trên VPS bằng Node.js và lưu dữ liệu trong file TXT/JSON.
2. Chuyển sang Cloudflare Pages, Pages Functions và D1; lúc đầu dùng GitHub Actions để deploy.
3. Khôi phục flow lấy key trên web, chuyển hẳn sang deploy trực tiếp từ máy local bằng Wrangler, rồi bổ sung nhiều lớp hạn chế một người đổi IP, VPN/proxy hoặc trình duyệt để lấy quá số key cho phép.

Hai mốc Git chính:

- `3320115` — ngày 29/07/2026: `Restore get key flow and direct deployment`.
- `8dcc651` — ngày 30/07/2026: hoàn thiện device quota, IP reputation, migration và các kiểm tra tự động.

## 2. So sánh trước và sau

| Hạng mục | Trước | Sau |
|---|---|---|
| Hạ tầng | VPS Node.js, dữ liệu TXT/JSON | Cloudflare Pages + Pages Functions + D1 |
| Flow người dùng | Website tạo link và nhận key | Vẫn là website; flow được khôi phục và giữ nguyên bản chất web |
| Deploy | Ban đầu có GitHub Actions; push có thể kích hoạt quy trình deploy | Xóa workflow GitHub Actions; chạy `npm run deploy` từ máy local bằng Wrangler |
| Kho dữ liệu | File cục bộ, khó quản lý cạnh tranh và trạng thái | D1 quản lý config, key, token, session, log và cache reputation |
| Thời điểm giữ key | Có nguy cơ giữ key quá sớm trong flow | `create-link` chỉ tạo token; `reveal-key` mới claim một key khả dụng |
| Nhận key lặp lại | Dễ phát sinh hành vi không nhất quán | Token đã claim trả lại đúng key cũ, không lấy thêm key mới |
| Quota | Chủ yếu dựa vào IP | Kết hợp IP, cookie thiết bị, token binding và IP reputation |
| Chống đổi IP | IP mới có thể mở lại quota | Cookie thiết bị giới hạn 3 key/browser/ngày dù người dùng đổi IP |
| Chống xóa cookie | Cookie mới có thể mở lại quota thiết bị | Quota IP vẫn giới hạn 3 key/IP/ngày |
| Chia sẻ token | Token có thể bị mở từ nơi khác nếu không ràng buộc | IP và thiết bị khi reveal phải khớp lúc tạo token |
| VPN/proxy | Chưa có đánh giá tập trung | Chặn VPN/proxy/Tor được dịch vụ reputation xác nhận rõ |
| Lỗi dịch vụ reputation | Chưa áp dụng | Fail-open: API lỗi hoặc timeout vẫn cho người dùng bình thường tiếp tục |
| Reset quota | Dọn token hết hạn định kỳ | Dọn mỗi giờ và reset token/quota lúc 00:00 giờ Việt Nam |
| Kiểm tra trước deploy | Kiểm tra cú pháp cơ bản | `npm run check` kiểm tra cú pháp, giới hạn cố định và chính sách reputation |

## 3. Giai đoạn cũ: VPS và dữ liệu file

Phiên bản ban đầu chạy bằng Node.js trên VPS. Key, token, config và các dữ liệu liên quan được lưu bằng file TXT/JSON. Code cũ hiện chỉ còn trong `legacy-vps/` để tham khảo; dữ liệu và secret thật không được đưa vào Git.

Các hạn chế chính của mô hình cũ:

- Trạng thái key/token phụ thuộc file trên một máy chủ.
- Khó bảo đảm thao tác cấp key an toàn khi có request đồng thời.
- Deploy và vận hành gắn với VPS.
- Việc mở rộng quota, cache và cleanup cần tự quản lý trong tiến trình Node.js.

## 4. Chuyển sang Cloudflare Pages, Functions và D1

Ngày 13/06/2026, dự án bắt đầu migration sang Cloudflare:

- Frontend được chuyển vào `public/`.
- API được port sang các module trong `src/api/`.
- `functions/[[path]].js` làm router cho Pages Functions.
- D1 thay thế dữ liệu TXT/JSON.
- `workers/cleanup-tokens.js` dọn token hết hạn theo cron.
- Secret được chuyển sang Cloudflare Secrets thay vì chỉnh sửa qua dashboard web hoặc commit vào Git.

Migration `0001_init.sql` tạo nền tảng cho:

- config;
- kho key;
- token;
- admin session;
- debug log;
- ảnh JPEG lưu trong D1.

### Cải tiến flow cấp key

Flow mới tách hai hành động:

```text
create-link
  -> kiểm tra còn key
  -> tạo token pending, chưa giữ key
  -> tạo link rút gọn

reveal-key
  -> người dùng bấm nút lấy key
  -> kiểm tra token và quota
  -> claim đúng một key available
  -> gắn key vào token
```

Token đã có key sẽ trả lại chính key đó. Reload hoặc gọi lại không tiêu thụ thêm key.

Khi kho hết key, `create-link` trả HTTP `409`, không tạo token rác và không gọi dịch vụ rút gọn link.

## 5. Từ GitHub Actions sang direct deploy

### Trước ngày 29/07/2026

Giai đoạn Cloudflare đầu tiên có workflow `.github/workflows/deploy-pages.yml`. Workflow thực hiện:

1. `npm ci`;
2. `npm run check`;
3. deploy Pages bằng Wrangler;
4. deploy cleanup Worker.

Pages project được tạo theo kiểu `Upload assets`, không dùng `Connect to Git`, nhưng GitHub Actions vẫn là bên gọi Wrangler để phát hành. Vì vậy, "không Git integration" ở giai đoạn này chưa đồng nghĩa với "không GitHub Actions".

### Sau commit `3320115`

Commit `Restore get key flow and direct deployment` đã:

- xóa `.github/workflows/deploy-pages.yml`;
- thay tài liệu deploy cũ bằng quy trình direct deploy ngắn gọn;
- chuẩn hóa deploy production từ máy local;
- giữ Pages project, D1 và cleanup Worker hiện hữu.

Quy trình hiện tại:

```bash
npm run deploy
```

Lệnh này chạy tuần tự:

```text
npm run check
  -> npm run deploy:pages
  -> npm run deploy:cleanup
```

Tài nguyên production:

- Pages project: `getkeyff-hn`.
- Domain: `getkey.hnmod.top`.
- D1: `getkey_hnmod_prod` qua binding `DB`.
- Cleanup Worker: `getkeyff-hn-token-cleanup`.
- Deploy Pages: `wrangler pages deploy ./public --project-name=getkeyff-hn --branch=main`.
- Deploy cleanup Worker: `wrangler deploy --config wrangler.cleanup.toml`.

### Lợi ích của direct deploy

- Push Git không tự thay đổi production.
- Người vận hành chủ động chọn thời điểm phát hành.
- Không cần lưu Cloudflare API token trong GitHub.
- `npm run deploy` luôn chạy kiểm tra trước khi upload.
- Pages/Functions và cleanup Worker được phát hành trong cùng một lệnh.
- Quy trình ít thành phần hơn, dễ xác định deployment nào vừa được phát hành từ máy local.

Giới hạn được chấp nhận: đây là deploy thẳng production, không có preview deployment tự động từ Git. Thay đổi lớn cần chạy `npm run dev` trước.

## 6. Mục tiêu đúng của hệ thống chống spam

Ngày 30/07/2026, mục tiêu được xác định lại rõ ràng:

> Không tập trung vào chống bot nói chung; mục tiêu chính là hạn chế một người vượt lượt để lấy nhiều key.

Không có tín hiệu nào xác định chính xác 100% một người trên web. Vì vậy hệ thống không xây account hoặc fingerprint phức tạp, mà kết hợp bốn lớp nhỏ:

1. IP do Cloudflare cung cấp.
2. Cookie thiết bị do server cấp.
3. Ràng buộc token với IP và thiết bị.
4. Reputation của IP để chặn VPN/proxy/Tor rõ ràng.

## 7. Quota IP và token

Các giới hạn hiện tại:

- Tối đa 5 token `pending` chưa hết hạn trên mỗi IP.
- Tối đa 3 key đã claim trên mỗi IP trong ngày.
- IP reveal key phải trùng IP đã tạo token.
- Chỉ tin `CF-Connecting-IP` từ Cloudflare, không tin `X-Forwarded-For` hoặc `X-Real-IP` do client có thể tự gửi.

Mục đích:

- Không cho một IP tạo link hàng loạt.
- Không cho chuyển token sang IP khác để nhận key.
- Nếu người dùng xóa cookie hoặc đổi trình duyệt nhưng vẫn dùng cùng IP, quota IP vẫn chặn key thứ tư.

## 8. Device cookie và quota thiết bị

Migration `0002_device_quota.sql` thêm `device_hash` vào bảng `tokens` và index theo thiết bị/trạng thái.

Lần đầu tạo link, server cấp cookie:

```text
__Host-getkey-device=<giá trị ngẫu nhiên 32 byte>
```

Cookie có:

- `HttpOnly`;
- `Secure`;
- `SameSite=Lax`;
- `Path=/`;
- không có `Domain`;
- thời hạn một năm.

Server chỉ lưu SHA-256 hash của cookie trong D1, không lưu giá trị gốc. Token được gắn với hash thiết bị lúc tạo.

Khi reveal key:

- cookie hiện tại phải khớp thiết bị của token;
- thiết bị chưa được nhận quá 3 key trong ngày;
- IP vẫn đồng thời phải còn quota.

Kết quả:

- Đổi VPN nhưng giữ cùng browser không mở lại quota thiết bị.
- Xóa cookie hoặc dùng browser khác không vượt được quota IP nếu vẫn ở cùng mạng.
- Chia sẻ link sang browser/thiết bị khác bị từ chối.

Giới hạn có chủ đích: người dùng vẫn có thể đổi cả IP lẫn trình duyệt hoặc xóa cookie. Hệ thống không tuyên bố nhận diện tuyệt đối và không dùng browser fingerprint để tránh phức tạp, dễ lách và chặn nhầm.

## 9. Cấp key an toàn khi có request đồng thời

Việc kiểm tra quota và claim key nằm trong câu lệnh cập nhật có điều kiện ở D1. Câu lệnh chỉ thành công khi:

- token còn `pending`;
- token chưa hết hạn;
- token chưa có key;
- IP chưa đạt 3 key;
- thiết bị chưa đạt 3 key;
- vẫn còn một key `available`.

Điều này ngăn hai request song song cùng cấp hai key cho một token hoặc cùng vượt qua quota vừa được kiểm tra.

Nếu một request khác vừa claim token, hệ thống đọc lại trạng thái và trả key đã gắn với token thay vì lấy thêm key.

## 10. IP reputation và VPN/proxy

Migration `0003_ip_reputation_cache.sql` tạo bảng `ip_reputation_cache`. Hệ thống gọi dịch vụ reputation lúc `create-link`, trước khi ghi token và gọi shortener.

Chính sách chặn:

- Chặn khi kết quả xác nhận rõ VPN.
- Chặn khi xác nhận proxy.
- Chặn Tor exit node.
- Chặn Cloudflare WARP khi có tổ hợp ASN `AS13335` và `hosting: true`.
- Không chặn chỉ vì `hosting: true`, `anonymous: true`, ASN, quốc gia hoặc một điểm rủi ro chung chung.

Khi API reputation lỗi, timeout hoặc trả kết quả không xác định, hệ thống cho request tiếp tục. Đây là lựa chọn fail-open để một dịch vụ bên thứ ba không làm người dùng bình thường mất khả năng lấy key.

Kết quả allow/block hợp lệ được cache 24 giờ bằng hash IP:

- không lưu IP gốc trong cache;
- không lưu toàn bộ phản hồi của nhà cung cấp;
- giảm độ trễ và số lần gọi API;
- cache hết hạn được cleanup Worker dọn định kỳ.

Secret `IP_REPUTATION_API_KEY` nằm trong Cloudflare Pages Secrets, không nằm trong frontend hay Git.

## 11. Cleanup và reset quota

Cleanup Worker có hai cron:

- `0 * * * *`: mỗi giờ xóa token và cache reputation đã hết hạn.
- `0 17 * * *`: 17:00 UTC, tương ứng 00:00 giờ Việt Nam, xóa token và cache để bắt đầu quota ngày mới.

Do quota IP và thiết bị được tính từ các token `claimed`, việc xóa token lúc đầu ngày đồng thời reset quota mà không cần thêm bảng counter hằng ngày.

Đây là lựa chọn tối giản phù hợp với hệ thống hiện tại. Nếu sau này cần giữ lịch sử claim lâu dài, quota sẽ cần bảng counter hoặc bảng event riêng thay vì dựa vào việc xóa token.

## 12. Kiểm tra tự động trước deploy

`npm run check` hiện thực hiện:

1. Kiểm tra cú pháp Pages Function.
2. Kiểm tra cú pháp cleanup Worker.
3. Kiểm tra cú pháp toàn bộ module `src/api/*.js`.
4. Xác nhận `MAX_ACTIVE_TOKENS_PER_IP` vẫn là 5.
5. Xác nhận `MAX_KEYS_PER_IP` vẫn là 3.
6. Kiểm tra các quyết định quan trọng của IP reputation:
   - VPN/proxy/Tor phải bị chặn;
   - hosting hoặc anonymous đơn lẻ không bị chặn;
   - WARP chỉ bị chặn với đúng tổ hợp tín hiệu đã định.

Vì `npm run deploy` gọi `npm run check` trước, lỗi cú pháp hoặc thay đổi vô tình làm sai chính sách quota/reputation sẽ dừng quy trình trước khi upload production.

## 13. Flow hiện tại

### `create-link`

```text
Nhận CF-Connecting-IP
  -> thiếu IP: từ chối
  -> kiểm tra cache/API reputation
  -> VPN/proxy/Tor rõ ràng: từ chối
  -> API reputation lỗi/không rõ: cho tiếp tục
  -> kiểm tra tối đa 5 token pending/IP
  -> đọc hoặc tạo device cookie
  -> tạo token gắn IP + device hash
  -> rút gọn URL
  -> trả link
```

### `reveal-key`

```text
Đọc token
  -> token phải tồn tại và còn hạn
  -> IP phải khớp IP tạo token
  -> device cookie phải khớp token
  -> IP phải dưới 3 key/ngày
  -> thiết bị phải dưới 3 key/ngày
  -> claim đúng một key available
  -> gắn key vào token và trả key
```

## 14. Những gì không làm

Để tránh nhầm phạm vi, dự án `getkeyff` hiện:

- không dùng Telegram Bot;
- không có quota theo Telegram ID;
- không có Telegram webhook;
- không chuyển người dùng sang bot để tạo link;
- không dùng tài nguyên `botgetkey`, `botgetkey_prod` hoặc `botgetkey-test`;
- không dùng account/profile để nhận diện người lấy key;
- không dùng browser fingerprint;
- không hứa chặn tuyệt đối residential proxy hoặc VPN chưa có trong dữ liệu reputation.

## 15. Kết quả tổng thể

Trước đây, `getkeyff` là ứng dụng VPS dựa nhiều vào file và có quy trình deploy nhiều thành phần. Hiện tại dự án vẫn là website lấy key, nhưng đã được cải tiến thành:

```text
Website getkeyff
  -> Cloudflare Pages/Functions
  -> D1 quản lý token và key
  -> quota IP + thiết bị
  -> token binding
  -> IP reputation có cache
  -> claim key an toàn khi request đồng thời
  -> cleanup/reset quota bằng cron
  -> direct deploy có kiểm tra trước bằng Wrangler
```

Thay đổi quan trọng nhất không phải chuyển giao diện sang một nền tảng khác, mà là giữ flow web đơn giản trong khi làm cho việc đổi IP, VPN/proxy, browser hoặc chia sẻ token khó vượt quota hơn, đồng thời giảm phụ thuộc vận hành bằng Cloudflare và direct deploy.

## 16. Nguồn đối chiếu trong repo

- `docs/CODE_CHANGE_LOG.md`: lịch sử migration Cloudflare và các sửa lỗi ban đầu.
- `docs/PHASE4_DEPLOY_CHECKLIST.md`: quy trình direct deploy hiện tại.
- `docs/VPN_PROXY_PROTECTION_PLAN.md`: mục tiêu, chính sách và giới hạn chống lấy nhiều key.
- `package.json`: lệnh deploy, migration và kiểm tra tự động.
- `migrations/0001_init.sql`: schema nền tảng.
- `migrations/0002_device_quota.sql`: device binding/quota.
- `migrations/0003_ip_reputation_cache.sql`: cache reputation.
- `src/api/actions.js`: flow tạo token và reveal key.
- `src/api/http.js`: đọc IP và tạo/kiểm tra device cookie.
- `src/api/ip-reputation.js`: chính sách reputation.
- `workers/cleanup-tokens.js`: cleanup và reset quota.
- Git commit `3320115`: khôi phục web getkey và direct deploy.
- Git commit `8dcc651`: hoàn thiện chống lấy nhiều key.
