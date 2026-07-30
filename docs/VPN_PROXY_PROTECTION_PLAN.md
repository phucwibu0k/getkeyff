# Kế hoạch chống lấy nhiều key qua VPN/Proxy

## Mục tiêu

Giảm việc một người dùng đổi VPN/proxy, IP hoặc trình duyệt để lấy nhiều key, nhưng không chặn quá chặt người dùng mạng bình thường.

Không có lớp nào nhận diện chính xác 100% một người. Hệ thống dùng 4 tín hiệu cùng lúc: IP Cloudflare, cookie thiết bị, token binding và reputation của IP.

## Quy tắc sau khi triển khai

| Lớp | Quy tắc | Mục đích |
|---|---|---|
| IP | Tối đa 3 key/IP/ngày | Chặn một IP lấy liên tục |
| Thiết bị | Tối đa 3 key/browser/ngày | Chặn đổi VPN nhưng vẫn dùng trình duyệt cũ |
| Token | IP nhận key phải trùng IP tạo token | Chặn chia sẻ link/token sang IP khác |
| Token hoạt động | Tối đa 5 token chưa hết hạn/IP | Chặn tạo link hàng loạt |
| VPN/proxy | Chỉ chặn IP bị xác nhận rõ là VPN/proxy/Tor | Giảm lạm dụng mà ít chặn nhầm |

Mọi quota được reset lúc 00:00 giờ Việt Nam. Token hết hạn vẫn được dọn mỗi giờ.

## Giai đoạn 1 — Device cookie do server cấp

**Trạng thái: đã triển khai.** Cookie thiết bị, hash D1, ràng buộc token theo thiết bị và quota 3 key/device/ngày đang chạy trên production.

### Cách hoạt động

1. Lần đầu gọi `create-link`, server tạo chuỗi ngẫu nhiên 32 byte nếu chưa có cookie thiết bị.
2. Server gửi cookie tên `__Host-getkey-device` với các thuộc tính `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, không có `Domain`.
3. Server chỉ lưu hash SHA-256 của giá trị cookie trong D1, không lưu giá trị cookie gốc.
4. Token lưu `device_hash` tại thời điểm tạo.
5. Khi nhận key, server bắt buộc cookie hiện tại khớp `device_hash` của token, đồng thời đếm số key đã claim trong ngày theo `device_hash`.
6. Nếu thiết bị đã nhận 3 key thì trả `Hết lượt lấy key.` trước khi cấp key.

### Thay đổi dữ liệu tối thiểu

- Thêm cột `device_hash` vào bảng `tokens` và index theo `device_hash`, `status`.
- Không tạo hệ thống account, profile hay fingerprint trình duyệt.
- Cron 00:00 giờ Việt Nam tiếp tục xóa `tokens`, nên cả IP và device quota tự reset cùng lúc.

### Giới hạn được chấp nhận

User có thể xóa cookie, dùng ẩn danh hoặc đổi trình duyệt để có device mới. Đây là lý do vẫn phải kết hợp quota IP và kiểm tra VPN/proxy; cookie không phải định danh tuyệt đối.

## Giai đoạn 2 — Giữ và hoàn thiện quota IP/token

Các quy tắc hiện có vẫn giữ:

1. Chỉ tin `CF-Connecting-IP` của Cloudflare, không dùng `X-Forwarded-For` hay `X-Real-IP` do client tự gửi.
2. Khi tạo token: kiểm tra tối đa 5 token `pending` chưa hết hạn cho IP.
3. Khi claim key: IP hiện tại phải trùng IP đã tạo token.
4. Trong cùng câu lệnh cấp key, kiểm tra đồng thời:
   - số key đã claim của IP < 3;
   - số key đã claim của device < 3;
   - token đúng trạng thái `pending`, còn hạn và chưa có key.

Việc kiểm tra nằm trong câu lệnh cập nhật cấp key để request song song không cùng vượt quota.

## Giai đoạn 3 — Chặn VPN/proxy mức nhẹ

**Trạng thái: đã triển khai.**

### Dịch vụ và thời điểm kiểm tra

- Dùng một dịch vụ IP reputation có dữ liệu VPN/proxy/Tor, ưu tiên ProxyCheck.
- Chỉ gọi API khi user tạo link, trước khi ghi token hoặc gọi shortener.
- API key lưu trong Cloudflare Pages Secret `IP_REPUTATION_API_KEY`, không đưa vào frontend hoặc Git.
- Lưu kết quả theo hash IP trong D1 tối đa 24 giờ để giảm độ trễ và số lần gọi API.

### Chính sách chặn ban đầu

Chỉ từ chối khi dịch vụ trả kết quả xác nhận rõ IP thuộc một trong các loại:

- VPN;
- anonymous proxy;
- Tor exit node.
- WARP của Cloudflare khi ProxyCheck xác nhận tổ hợp ASN Cloudflare (`AS13335`) và `hosting: true`.

Không chặn chỉ vì:

- điểm rủi ro cao/thấp;
- quốc gia;
- ASN;
- IP datacenter/hosting nhưng không được xác nhận là proxy/VPN;
- kết quả `unknown` hoặc API reputation đang lỗi/timeout.

Khi bị chặn, chỉ trả thông báo chung:

```text
Không hỗ trợ VPN hoặc Proxy. Vui lòng tắt VPN và thử lại.
```

Nếu dịch vụ reputation lỗi hoặc timeout, hệ thống **cho phép tiếp tục**. Kết quả API hợp lệ (cho phép hoặc chặn) được cache theo hash IP trong 24 giờ; không lưu IP gốc hay toàn bộ phản hồi của ProxyCheck. Cron giờ dọn cache hết hạn, còn cron 00:00 giờ Việt Nam xóa cache cùng các quota ngày.

Nguồn tham khảo: [ProxyCheck API](https://proxycheck.io/api/).

## Thứ tự xử lý `create-link`

```text
Cloudflare IP
  -> thiếu IP: từ chối
  -> IP reputation: chỉ chặn VPN/proxy/Tor đã xác nhận
  -> quota 5 token/IP: kiểm tra
  -> cookie thiết bị: tạo hoặc đọc
  -> tạo token gắn IP + device hash
  -> rút gọn link và trả kết quả
```

## Thứ tự xử lý `reveal-key`

```text
Token tồn tại và chưa hết hạn
  -> IP hiện tại khớp IP tạo token
  -> cookie thiết bị khớp device của token
  -> IP dưới 3 key/ngày
  -> device dưới 3 key/ngày
  -> cấp chính xác một key
```

## Kiểm thử bắt buộc

1. Cùng browser, đổi VPN nhưng giữ cookie: không nhận key thứ 4.
2. Cùng IP, xóa cookie/tạo device mới: vẫn không nhận key thứ 4 theo quota IP.
3. Khác IP nhận token: bị từ chối.
4. VPN/proxy được reputation xác nhận: không tạo token/link.
5. IP nhà mạng bình thường, IP `unknown`, hoặc API reputation timeout: vẫn tạo link được.
6. Gửi request claim song song: chỉ một key được cấp cho mỗi token và quota không vượt 3.
7. Sau 00:00 giờ Việt Nam: IP/device có thể nhận lại key theo quota ngày mới.

## Không làm trong đợt đầu

- Không dùng browser fingerprint, vì không đáng tin và dễ chặn nhầm.
- Không chặn mọi datacenter ASN hoặc mọi IP “rủi ro cao”.
- Không dùng Telegram/account ở giai đoạn này.
- Không hứa chặn tuyệt đối residential proxy hoặc VPN mới chưa có trong database reputation.

## Điều kiện bắt đầu code

Bạn cần tạo và cung cấp API key của dịch vụ IP reputation (khuyến nghị ProxyCheck). Site không cần thêm tài khoản hay thay đổi UI lớn; device cookie sẽ tự được server cấp.
