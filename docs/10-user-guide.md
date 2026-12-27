# 10 · Hướng dẫn sử dụng

> Đây là tài liệu duy nhất trong `docs/` viết bằng tiếng Việt, vì nó dành cho người dùng chứ
> không dành cho người sửa code. Các tài liệu kỹ thuật khác viết bằng tiếng Anh để khớp với
> tên biến, tên bảng và mã lỗi trong code.

---

## Knowledge Hub là gì

Một cuốn lịch để bàn cho việc học và làm việc. Có bốn mục:

| Mục | Dùng để |
|---|---|
| **Deadline** | Lịch thi, lịch học, lịch họp, hạn nộp bài |
| **Checklist** | Việc cần làm trong ngày, và các khối việc dài ngày (module) |
| **Notes** | Trick làm bài, hướng làm bài, cách làm việc |
| **Thống kê** | Đã xong bao nhiêu việc theo từng ngày, từng tháng |

Toàn bộ dữ liệu nằm trên máy bạn. Không có máy chủ, không cần tài khoản, rút mạng vẫn dùng được.

---

## Cài đặt

Tải bản mới nhất ở đây: **https://github.com/tiendunglaptrinh/knowledge-hub/releases/latest**

Chỉ cần **một** file: `Knowledge-Hub-Setup-<phiên bản>.exe`. File `.blockmap` và `latest.yml`
nằm cạnh nó là dành cho cơ chế tự cập nhật của ứng dụng, bạn không cần tải.

### Hai cảnh báo bạn sẽ gặp, và tại sao

Ứng dụng **chưa mua chứng chỉ ký số**, nên Windows chưa biết ai làm ra nó. Nó sẽ chặn hai lần.
Cả hai lần đều chỉ nói *"tôi chưa từng thấy file này"* — không phải *"file này có hại"*.

**Lần 1 — trình duyệt giữ file lại.** Edge hiện dòng *"… isn't commonly downloaded. Make sure
you trust … before you open it."* File **đã tải xong**, chỉ đang bị giữ.

Bấm vào dòng cảnh báo đó để mở hộp thoại. Trong hộp thoại chỉ có hai nút: **Cancel** và
**Delete ⌄**.

> **Nút cần bấm bị giấu**: bấm mũi tên **`⌄`** ngay cạnh chữ **Delete**, một menu rớt xuống,
> chọn **Keep**.

Đây là chỗ bẫy người dùng nặng nhất trong toàn bộ quá trình cài. Edge chỉ hiển thị *Cancel* và
*Delete*, nên nhìn vào thì tưởng không có cách nào giữ file — trong khi *Keep* nằm trong
dropdown của chính nút *Delete*. Người dùng thường kết luận là tải lỗi rồi tải lại nhiều lần,
sinh ra `… (1).exe`, `… (2).exe`.

Chrome nói khác chữ nhưng cùng ý: bấm mũi tên bên cạnh dòng tải → **Keep**.

Trong hộp thoại đó còn có link **Report this app as safe**. Bấm nó cũng có ích: nó gửi báo cáo
cho Microsoft, và danh tiếng của file tích luỹ dần theo số lượt báo cáo cùng số lượt tải.

**Lần 2 — Windows chặn lúc chạy.** Màn hình xanh *"Windows protected your PC"*:

> Bấm chữ **More info** ở dòng nhỏ bên dưới → nút **Run anyway** hiện ra → bấm nó.

Nút *Run anyway* chỉ xuất hiện **sau khi** bấm *More info*. Đây là chỗ nhiều người tưởng đường
cùng rồi bỏ.

### Rồi cài như thường

Bấm Next theo trình cài. Bạn chọn được thư mục cài; shortcut Desktop và Start Menu được tạo sẵn.

Dữ liệu **không** nằm trong thư mục cài — nó nằm ở thư mục riêng của tài khoản bạn, nên gỡ ứng
dụng không làm mất dữ liệu. Màn **Cài đặt** trong ứng dụng luôn hiện
đường dẫn chính xác.

### Cập nhật về sau

Ứng dụng tự kiểm tra một lần mỗi khi mở. Có bản mới thì hiện một dải thông báo ở trên cùng —
**không tự tải, không tự cài**, chờ bạn bấm. Xem [Cập nhật ứng dụng](#cập-nhật-ứng-dụng) bên dưới.

> **Lưu ý thật thà:** hai cảnh báo ở trên sẽ hiện lại ở **mỗi** bản cập nhật, không phải chỉ lần
> đầu. Chỉ chứng chỉ ký số mới dứt được chuyện này.

---

## Lên từ bản 0.2

Mở bản 0.3 lần đầu, dữ liệu cũ được chuyển sang tự động. Trước khi chuyển, ứng dụng tự chép cơ sở
dữ liệu thành `knowledge.db.bak-v4` ngay trong thư mục dữ liệu.

- **Checklist** giữ nguyên toàn bộ.
- **Ghi chú** giữ nguyên nội dung. Loại *Đoạn mã* thành *Trick*, các loại khác thành *Khác*; đổi
  lại được trong từng ghi chú.
- **Ghi chú có thời hạn** được chép thêm một bản sang mục Deadline.
- **Tài liệu và nhóm kiến thức** không còn hiện trong ứng dụng. File của bạn không bị xoá, vẫn nằm
  trong thư mục con `assets`.

Kho đã chuyển thì bản 0.2 không mở được nữa. Muốn quay lại bản cũ: đóng ứng dụng, xoá
`knowledge.db-wal` và `knowledge.db-shm` nếu có, rồi đổi tên `knowledge.db.bak-v4` thành
`knowledge.db`. Những gì nhập sau khi nâng cấp sẽ không có trong bản đó.

---

## Checklist

![Checklist trong ngày](../shots/01-checklist-day.png)

Ứng dụng mở thẳng vào checklist hôm nay. Ở mục khác, bấm ngày ở góc trên bên trái để quay về đây.

### Theo ngày

Bấm **Thêm việc** để tạo một việc cùng các việc con trong một lần: nhập tên việc, gõ từng việc con rồi
nhấn `Enter` để xuống dòng mới. Mức ưu tiên, hạn và mô tả không bắt buộc. **Thêm và nhập tiếp** lưu
việc vừa nhập và giữ khung mở để bạn nhập việc sau.

![Thêm việc](../shots/02-checklist-add-task.png)

Nút **Bảng** / **Danh sách** ở góc trên đổi cách hiển thị. Ứng dụng nhớ lựa chọn của bạn.

- **Bảng** có hai cột *Việc cần làm* và *Xong*. Kéo thẻ sang cột kia để đổi trạng thái. Kéo riêng từng
  việc con cũng được; kéo cả thẻ thì mọi việc con đi theo. Vạch màu bên trái thẻ cho biết mức ưu tiên
  (đỏ là cao, vàng là bình thường); trong module, vạch cho biết nhóm. Việc mới xong một phần hiện ở cả hai cột.
- **Danh sách** xếp mỗi việc một dòng, việc con thụt vào bên dưới, có cột ưu tiên, hạn và trạng thái.
  Tick ô vuông, hoặc bấm nhãn ở cột *Trạng thái* để chọn *Cần làm*, *Đang làm* hay *Xong*.

Ở cả hai dạng:

- **Thêm nhanh**: gõ tên việc vào ô *Thêm nhanh* rồi nhấn `Enter`. Dán nhiều dòng thì mỗi dòng thành
  một việc.
- **Sửa việc**: bấm vào tên việc để sửa tên, việc con, mức ưu tiên, hạn và mô tả.
- **Ưu tiên cao**: bấm dấu `=` trên việc, dấu sẽ đổi thành mũi tên đỏ. Việc ưu tiên cao nằm trên đầu.
- **Việc con**: tick hết việc con thì việc lớn tự xong. Tick việc lớn thì mọi việc con xong theo; bỏ
  tick việc lớn thì các việc con cũng bỏ tick.
- **Thứ tự trong ngày**: ưu tiên cao lên đầu; cùng mức ưu tiên thì việc có hạn gần hơn đứng trước, việc
  không có hạn đứng sau. Việc *Làm ngay* của module ngang với ưu tiên cao, *Lên lịch* ngang với bình thường.
- **Đổi thứ tự** các việc cùng mức và cùng hạn: kéo lên xuống, hoặc chọn tên việc rồi nhấn `Alt` + `↑` / `↓`.
- **Việc chưa xong hôm trước**: bấm **Chép sang hôm nay**. Checklist hôm trước giữ nguyên để thống
  kê vẫn đúng.
- **Ngày khác**: bấm vào dải ngày phía trên. Có thể lên việc trước cho ngày mai.

#### Việc từ module tự vào checklist ngày

Việc trong module **có hạn** (hạn của chính việc đó, hoặc hạn của cả module) tự hiện trong checklist
hôm nay, kèm tên module.

- Chưa xong thì hôm sau việc tự có mặt trong ngày mới, không cần chép tay. Quá hạn vẫn còn đó, có nhãn trễ.
- Tick ở checklist ngày hay ở module đều như nhau, vì đó là cùng một việc.
- Việc xong được tính vào ngày bạn làm xong, cả trong dải ngày và trong Thống kê.
- Việc không có hạn chỉ nằm trong module. Muốn xoá hẳn một việc thì xoá trong module.

Deadline rơi vào ngày đang xem hiện ngay phía trên các việc.

### Theo module

![Checklist module](../shots/04-module-groups.png)

Dành cho khối việc kéo dài nhiều ngày, như ôn thi một môn, một đồ án hay một dự án. Việc được chia vào
bốn nhóm: *Làm ngay*, *Lên lịch*, *Nhờ người khác*, *Để sau cùng*.

**Thêm việc**, **Bảng** và **Danh sách** dùng như ở checklist ngày. Ở dạng danh sách, mỗi nhóm có chỗ
thêm việc riêng, thu gọn được, và kéo được việc từ nhóm này sang nhóm khác.


---

## Deadline

![Danh sách deadline](../shots/05-deadlines.png)

Bấm **Thêm deadline**, nhập tên, loại và ngày. Giờ, phòng hoặc link, ghi thêm đều không bắt buộc.
Không nhập giờ thì tính là cả ngày.

- **Lịch lặp hằng tuần**: điền *Lặp hằng tuần đến hết ngày*, ví dụ lịch học cả kỳ. Khi xoá, bạn
  chọn xoá riêng một buổi hoặc cả các tuần sau.
- **Trễ hạn**: bài nộp quá hạn nằm trên cùng, màu đỏ, đến khi bạn tick xong. Buổi thi, học, họp đã
  qua thì tự vào phần đã qua, không bị tính là trễ.
- **Lịch tháng** bên phải chấm xanh những ngày có deadline. Bấm vào một ngày để xem riêng ngày đó.
- **Con số đỏ** ở menu là số deadline đã trễ và trong hôm nay.

---

## Notes

![Ghi chú](../shots/07-notes-read.png)

Bấm **Ghi chú mới**, chọn loại (*Trick*, *Hướng làm bài*, *Cách làm việc*, *Khác*) rồi viết. Ghi
chú **tự lưu** trong lúc gõ. **Đọc** và **Viết** chuyển giữa bản đã định dạng và bản gõ. Bấm ghim để
giữ ghi chú trên đầu danh sách. Ô tìm kiếm không cần gõ dấu: `tich phan` vẫn ra `tích phân`.

Viết được Markdown: `# Tiêu đề`, `- gạch đầu dòng`, `**đậm**`, bảng và khối mã.

---

## Thống kê

![Thống kê theo ngày](../shots/08-stats-month.png)

**Theo ngày** xem một tháng, **Theo tháng** xem cả năm. Bấm vào một cột hoặc một dòng để mở ngày hay
tháng đó. Việc lớn đã chia nhỏ thì tính theo các việc con. Phần **Module** ở dưới là tiến độ tính đến
hiện tại.

---

## Màn Cài đặt

Chọn nền tối (mặc định), sáng hoặc theo máy, chỉnh cỡ hiển thị (`Ctrl` `+`, `Ctrl` `−`, `Ctrl` `0`), mở thư mục
dữ liệu và xem phiên bản.

### Cập nhật ứng dụng

Bản cài bằng file Setup tự kiểm tra bản mới khi mở và hỏi trước khi tải. Bản chạy thẳng từ thư mục
không tự cập nhật.

---

## Sao lưu

Đóng ứng dụng rồi chép cả thư mục dữ liệu là đủ. Muốn chuyển kho sang ổ khác: đóng ứng dụng, di chuyển
thư mục, sửa `KB_DATA_DIR` trong file `.env` cạnh file `.exe`, rồi mở lại. Nếu Windows cũng có biến môi
trường `KB_DATA_DIR` thì biến đó được ưu tiên hơn, nên phải sửa cả ở đó.

---

## Khắc phục sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| Bấm mở mà không có cửa sổ mới | Một bản Knowledge Hub khác đang chạy. Đóng nó rồi mở lại |
| "Kho dữ liệu thuộc về phiên bản mới hơn" | Bạn đang mở bản cũ. Dùng bản 0.3 trở lên |
| "Không ghi được vào kho dữ liệu" | Kiểm tra `KB_DATA_DIR` trong `.env` và quyền ghi vào thư mục đó |

---

## Những gì chưa có

- Thông báo nhắc hạn của Windows; deadline chỉ hiện trong ứng dụng
- Hoàn tác sau khi xoá
- Đồng bộ giữa nhiều máy
