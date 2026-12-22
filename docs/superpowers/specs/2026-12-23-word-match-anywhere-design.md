# Khớp từ cấm theo ký tự

## Mục đích

Hiện từ cấm chỉ khớp khi đứng riêng, nên các kiểu viết dính như `vãilồn` lọt qua.
Cho phép bật cho từng từ:

- `anywhere`: khớp cả khi nằm trong từ khác (`vãilồn`).
- `disguised`: khớp cả khi kéo dài (`vãiiii`) hoặc chèn ký tự (`v ã i`, `v.ã.i`).

Ngoài ra sửa một lỗi cho mọi từ: chữ có dấu gửi ở dạng Unicode tách dấu (NFD) hiện không khớp.

Không làm:

- Bỏ dấu: `lồn` sẽ bắt cả `lon`, `vãi` bắt cả `vai`. Ai cần thì thêm từ không dấu thành từ riêng.
- Chỉ khớp đầu hoặc cuối từ: `anywhere` đã đủ.
- Thay ký tự kiểu `v4i`: thêm thành từ riêng.
- Regex tự viết: khó dùng, và một mẫu xấu có thể làm treo bot.
- Tính lại số đếm cho tin nhắn cũ.

## Các cách đã cân nhắc

| Cách | Được | Mất |
|---|---|---|
| **Theo từng từ (đã chọn)** | Chỉ bật cho từ cần | Thêm cột, sửa lệnh và web |
| Một công tắc cho cả server | Ít việc | Từ ngắn bắt nhầm nhiều |
| Cú pháp `*` trong từ | Không đổi database | Phải nhớ cú pháp, `*` hiện trong bảng xếp hạng |

## Thiết kế

**Database:** migration bước 5 thêm hai cột `anywhere` và `disguised`
(`INTEGER NOT NULL DEFAULT 0`) vào `banned_word`.
Từ đã có giữ cách khớp cũ.

**Khớp:** từ thường vẫn phải đứng riêng, từ `anywhere` khớp cả bên trong từ khác.
Tại cùng một vị trí, từ dài được thử trước. Các đoạn khớp không chồng lên nhau.
Số đếm và câu trả lời gắn với từ hoạt động như cũ.

**`disguised`:** mỗi chữ được lặp thêm, giữa hai chữ được có tối đa 3 ký tự không phải chữ hay số,
không qua dòng mới. Chữ lặp trong từ vẫn phải đủ số lần: cấm `good` không bắt `god`,
nhưng cấm `god` sẽ bắt `good`. Đoạn khớp không còn giống hệt từ cấm,
nên phải biết từ nào đã khớp để đếm, thay vì lấy đoạn chữ khớp được.

Chữ đứng cạnh ký hiệu hoặc dấu cách của chính từ cấm chỉ được kéo dài, không được tách khỏi chữ lặp của nó:
nếu cho tách, vài từ như `a-a-a-b` làm một tin nhắn ngắn treo cả bot.

**Bật cả hai:** `an` sẽ bắt `la nam`, chỉ nên dùng cho từ dài. Mô tả tùy chọn ghi rõ điều này.

**Unicode:** tin nhắn và từ cấm đều được chuẩn hóa NFC trước khi so.

**Lệnh:**

- `word add word:<từ> anywhere:<true|false> disguised:<true|false>`, không ghi thì là `false`.
- `word edit word:<từ> new:<từ mới> anywhere:<true|false> disguised:<true|false>`:
  `new` thành tùy chọn, phải có ít nhất một thay đổi.
- Đổi tên từ thì giữ các tùy chọn, trừ khi lệnh ghi giá trị mới.
- `word list` ghi thêm `(anywhere)`, `(disguised)` hoặc `(anywhere, disguised)` cạnh từ đang bật.

**Web panel:** ô "Match anywhere" và "Match disguised" khi thêm từ và trên từng dòng từ.
Console và web truyền tùy chọn theo thứ tự, nên khi chỉ đổi cách khớp, `new` là chính từ đó.

**Một thay đổi ở console:** hiện `word add` nhận cụm nhiều từ không cần ngoặc kép.
Khi có thêm tùy chọn phía sau, cụm từ phải đặt trong ngoặc kép. Discord và web không bị ảnh hưởng.

## Kiểm tra

- Test trước cho phần khớp: trong từ khác, lẫn hai loại, từ dài và ngắn trùng đầu,
  kéo dài, chèn ký tự, `good`/`god`, NFD, tin nhắn dài 4000 ký tự không làm chậm.
- Test đổi tên và bật/tắt giữ nguyên số đếm, câu trả lời đã gắn.
- Chạy migration trên bản sao database; thử web panel trong trình duyệt; `npm test`.
