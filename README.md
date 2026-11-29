# Lò Pixel

Xưởng luyện vẽ pixel art cho game 2D — trình vẽ + giáo trình, thuần HTML/CSS/JS, không build, không dependency.

👉 **Dùng ngay:** https://<tên-github>.github.io/lo-pixel/

Thanh điều hướng mở ba trang [Vẽ thường](index.html), [Ghép rối](puppet.html) và [Vẽ tile](tile.html). Vẽ thường và Ghép rối dùng chung thư viện, mỗi trang khôi phục bản nháp riêng. Atlas và Soi map nâng cao mở từ Vẽ tile. Bản nháp cũ được đọc theo loại tài nguyên, rồi lưu vào trang tương ứng khi chưa có bản nháp riêng.

## Có gì trong này

**Trình vẽ**
- Khổ chữ nhật tuỳ ý tới 256×256, 13 dụng cụ (bút, xoá, tô loang, hút màu, đường, chữ nhật, ê-líp, dịch lớp, **tô khối theo dải**, **chọn vùng**, **viền nhanh**), gương X/Y, lật ngang/dọc, **khoá alpha**.
- Nhiều lớp (đổi được thứ tự chồng), nhiều khung hình, **thời lượng riêng cho từng khung**, bóng khung trước và sau (onion skin), xem trước lặp 3×3 cho tile.
- **Soi bản đồ hang động (Map Preview 24×16)**: cửa sổ xem trước và thử nghiệm bản đồ chuẩn theo đặc tả `genesis.tileset.preview.v1`, hỗ trợ autotile blob 47 ô + đủ bộ 56 ô, **ba chế độ Natural / Coverage 56 / Recipe** để vừa soi seam liền mạch vừa kiểm độ phủ từng slot, **khay chọn & vẽ trực tiếp các tile đang có** (Atlas, Thư viện bản vẽ, Canvas) bằng thao tác kéo rê chuột (Bresenham drag), **tạm giữ mẫu (Snapshot)**, **so sánh nhấp nháy A/B (Flicker compare - phím Space)**, **bóng ma đối chiếu (Ghost overlay)** và ghim tile đối chiếu.
- Cắt / chép / dán vùng chọn giữa mọi lớp và khung; dán xong vùng chọn ôm đúng mảng vừa dán để kéo đi ngay, chưa chọn gì thì dán về đúng chỗ đã chép.
- Công cụ cho asset game: **xoay 90°** (R / Shift+R) vùng vuông, **viền nhanh (K)**: chạm một hình để viền đúng khối đó bằng màu chính, chạm chỗ trống để viền cả lớp/vùng chọn (Shift hoặc chạm giữ nút: lấy cả góc chéo), **dịch vòng** (wrap) để soi mối nối tile, phím mũi tên đẩy lớp/vùng chọn 1px khi cầm Dịch lớp (Shift: theo bước lưới đậm), **Shift+tô loang** đổi mọi ô cùng màu, **Shift+bấm** bút/tẩy kẻ thẳng từ điểm cuối nét trước, **Alt+bấm** hút màu tạm, chuột phải với ống hút lấy màu phụ.
- **Ctrl+lăn chuột** (hoặc chụm touchpad) phóng quanh con trỏ; **+ − 0** phóng/thu/vừa khung; **Ctrl+A / Ctrl+D** chọn hết / bỏ chọn.
- Hoàn tác 80 bước. Tối ưu trải nghiệm S-Pen & cảm ứng cho Galaxy S22 Ultra & Galaxy Tab S10 FE: tuỳ chọn chức năng nút bấm S-Pen (Màu phụ / Cục tẩy tức thì / Hút màu tức thì), tự động chống chạm nhầm tay (Palm Rejection) không bị khoá cứng khi bật vẽ ngón, cử chỉ 2 ngón phóng/kéo mượt mà với bộ đệm chống nét vẽ lạc (140ms cooldown), thanh màu nhanh (Quick Palette Popover) ngay trên canvas, và bố cục 3 cột chuyên nghiệp chuẩn Workstation cho Tablet landscape (1001px-1280px) cùng ngăn kéo trượt thông minh cho Tablet portrait.

**Màu**
- Panel sinh dải màu lệch tông theo **chất liệu** (kim loại, gỗ, đá, da người, lá, vải, thuỷ tinh, vàng, lửa).
- **Genesis v4** là bảng mặc định cho bản vẽ mới và Ghép rối. Bảng có **218 mã HEX**, gồm 41 dải 5 bậc, 6 màu dùng chung và 12 màu điểm nhấn (một số mã dùng ở nhiều vị trí). [Tệp HEX](palettes/genesis-v4.hex)
- Trong **Dải màu theo chất liệu**, chọn màu gốc từ các ô mẫu Genesis v4, từ màu chính hoặc bằng mã HEX, rồi chọn chất liệu. Dải sinh bằng OKLCH và giữ đúng HEX gốc ở bậc giữa. Trong **Tinh chỉnh**, mặc định 5 bậc. Gỗ dùng 1%, da và vải 6%, gốm 18%, các chất liệu còn lại 10%. Mức 10% tương ứng trung bình khoảng 6° lệch giữa hai bậc trước khi quy về không gian màu của màn hình.
- **Genesis v3** vẫn có trong danh sách. Bản vẽ đã lưu giữ bảng màu trong dự án, và chức năng Tạo nhanh Terrain tiếp tục dùng bộ công thức Genesis v3 hoặc Master. [Bảng v3](palettes/genesis-v3.md)
- **⬆ Nhập .hex** (khung Màu): nhập bảng màu từ file `.hex` của Lospec, `.gpl` của GIMP/Aseprite hoặc `.txt` có
  mã `#RRGGBB`, lưu vào “Của bạn” và dùng luôn.
- Các bảng khác gồm Master Palette 92 màu, PICO-8, DawnBringer 16, Sweetie 16, Nông trại 24, Hang động và Xám 8 bậc. Master vẫn giữ các token chất liệu cho Terrain và ⚡ Tạo nhanh.
- **Thư viện bảng màu của bạn**: lưu bảng màu vào máy và dùng lại cho dự án sau, tách khỏi file tranh.
- Sửa / bỏ / sắp xếp từng ô màu, bỏ màu thừa, rút bảng màu từ chính bức tranh hoặc từ một ảnh mẫu, thay màu hàng loạt (palette swap).
- Ô màu chưa dùng ở khung hiện tại thì mờ đi, nên nhìn ra ngay bảng màu đang thừa chỗ nào.

**Học**
- **Hai lộ trình tách biệt**, chọn ở đầu thẻ Bài tập — bộ chọn lọc cả bài tập lẫn lý thuyết:
  - **Lộ trình chung**: 53 bài / 11 chặng + 22 bài lý thuyết, từ điều khiển từng pixel tới bộ asset hoàn chỉnh.
  - **Bộ Terraria**: 17 bài / 5 phần + 3 bài lý thuyết — khối và tường vẽ thẳng ở **16×16** đúng khổ game dùng, vật phẩm 32×32, kèm bài dựng tilesheet.
- Mỗi bài có đích đến, các bước, mẹo, bẫy thường gặp, nút dựng sẵn đúng khổ / số khung / số lớp, và nút nạp mẫu để vẽ đè.
- Nút **Nạp mẫu để vẽ đè**: đổ hình mẫu của bài thành pixel mờ vào một lớp riêng.
- **Soi bài**: máy đếm số màu, màu ngoài bảng màu, pixel lạc, viền dày 2px và mốc chân lệch giữa các khung.
- **Học tiếp**: một nút mở thẳng bài chưa làm, kèm số ngày đã vẽ liên tiếp.
- Tích xong một bài thì app soi ngay và báo gọn tại chỗ.
- **Bảng liên hoàn**: xếp mọi bản vẽ trong thư viện thành một tấm PNG để soi cả bộ cùng lúc.
- Xem khung đang vẽ ở **cỡ thật ×1 và ×2**, và chọn bước lưới đậm 4/8/16/32 cho tile.

**Lưu**
- **Thư viện bản vẽ**: giữ nhiều bức cùng lúc, xem dạng lưới ảnh nhỏ, mở lại bất cứ lúc nào.
  Bấm *Dựng khung* ở một bài tập thì bức đang làm dở tự được cất vào đây thay vì bị xoá.
- Tự lưu vào trình duyệt (IndexedDB, nén RLE; trình duyệt chặn IndexedDB thì dùng localStorage) — đóng tab mở lại vẫn còn tranh, bảng màu và tiến độ bài tập. Tiến độ lưu theo tên bài nên chèn bài mới không làm lệch.
- Xuất PNG / PNG spritesheet (1 hàng, 4 cột, 8 cột hoặc lưới vuông) / PNG bảng màu, lưu & mở dự án `.json` (nén RLE).

## Master Palette 92 — quy tắc dùng màu

Bảng không có cặp màu nào gần trùng (mọi cặp cách nhau ΔE OKLab ≥ 0,035) và mọi dải đều sáng dần.

1. **Một viền duy nhất:** `#0d171f`. `#162331` và `#223344` là bóng và nền HUD.
2. **Sắc tô tối nhất của mọi dải từ L29 trở lên.** Ngoại lệ: `#1f1e1c` (Silk) là đen để tô tóc, không viền.
3. **Góc màu 195–210 ở độ sáng cao chỉ dành cho Khí** (dải Qi cyan). Nước ở 224–240, trời ở 239–265, ngọc ở 161–200.
4. **Đỏ mang nghĩa** (nguy hiểm, máu, vật nhặt được) phải lệch ít nhất 15 L so với nền lục phía sau và luôn đi
   kèm hình dạng hoặc biểu tượng: lục giữa và đỏ có cùng độ sáng nên người mù màu đỏ–lục không phân biệt được.
5. **Hai vai cần gần cùng một màu thì dùng chung một mã**, không thêm mã mới sát mã cũ. Đang dùng chung:
   sắt = Rock bậc 2/4/6 · mây, giấy, viền sáng của da = `#f4efe3` · bóng vải = `#b5aea1` ·
   cảnh báo, ô đang chọn, đồng sáng = `#f5cb53` · sương xa = `#d9efff` ·
   lụa trắng nền và cạnh trên gờ đá ấm = `#d8d1c2`.
6. **Màu thêm mới phải cách mọi màu đang có ít nhất ΔE 0,035** và nằm đúng thứ tự độ sáng trong dải.

Tranh vẽ bằng Master 88 cũ: thẻ Màu → **Tranh → Master mới** đổi 25 mã cũ sang mã mới ở mọi lớp, mọi khung.

**Warm stone** (đá xám ấm) giữ cùng bậc sáng với đá xám lạnh, chỉ đổi nhiệt độ: bóng ngả tím than để đá tối
vẫn ăn với nền navy, chỗ sáng ngả kem. Dùng Rock cho đá lạnh, Warm stone cho đá ấm; preset Terrain **Đá ấm**
tạo bộ 56 ô với nền `#7c6d6c` và cạnh `#cabcad`.

## Sprite sheet → khung hình (pixel hoá)

Thẻ **File → 🎞 Nhập sprite sheet…**. Chọn một hay nhiều ảnh sheet hoạt ảnh:

1. Mỗi tấm một thẻ. App gợi ý **số khung** từ khổ ảnh và số cụm hình đếm được (★ là gợi ý
   khớp nhất); bạn chốt số thật. Dải ảnh gốc có kẻ vạch chia khung để nhìn là biết đúng chưa.
2. **Pixel hoá** dùng chung cho cả lô: tỉ lệ (**Tự vừa khung** mặc định, 100% → 20%, hoặc tự nhập %), khung vẽ (vừa khít hoặc
   32–256), **màu** (tự rút 8–48 màu từ ảnh, hoặc ép về một bảng bất kỳ: bảng đang dùng, bảng dựng sẵn,
   bảng của bạn). Ô xem trước chạy hoạt ảnh sau pixel hoá.
3. **Nhập**: một tấm thì trải thẳng thành khung hình. Nhiều tấm thì chọn:
   - **Mỗi tấm một lớp, chung một bản vẽ** (mặc định): tấm đầu danh sách nằm lớp trên cùng, tên lớp là tên tấm.
     Hợp để vẽ lại style trên lớp riêng, so hai động tác, ghép part. Khung chung lấy cỡ lớn nhất (tấm nhỏ hơn
     đặt chân sát đáy, canh giữa); tấm ít khung hơn để trống phần đuôi — thẻ thông tin báo trước tấm nào.
   - **Mỗi tấm một bản vẽ** trong thư viện 📁, tấm đầu được mở ra.

**Đồng bộ cỡ nhân vật** (nhiều tấm, mặc định): các sheet thường vẽ ở cỡ khác nhau — ví dụ tấm chạy
nhân vật cao 190 px, tấm đánh chỉ 105 px — nên một tỉ lệ chung cho cả lô làm nhân vật ở động tác này
to gấp đôi động tác kia. App đo chiều cao nhân vật từng tấm — trung vị chiều cao từng khung,
chỉ tính các hàng "đặc" (≥ 25% hàng rộng nhất) nên sợi tóc, ruy băng, mép áo hất lên không kéo phép đo
cao lên — rồi cho mỗi tấm một tỉ lệ riêng để nhân vật cao bằng nhau. Tư thế khác nhau (chạy chúi người,
đứng thẳng) vẫn có thể lệch vài phần trăm; chỉnh bằng **Cỡ %** và so trên ô xem trước chồng mờ.
Ô **px** đặt chiều cao đích; để trống thì lấy cỡ lớn nhất mà mọi tấm vẫn vừa khung. Không phóng quá
100%: tấm có ảnh gốc nhỏ hơn cỡ đích sẽ báo thấp hơn. **Giữ tỉ lệ giữa các ảnh gốc** là cách cũ.
Mỗi thẻ có **Cỡ %** (chỉnh tay khi tóc, vũ khí làm phép đo lệch) và **Lệch ←→ / ↑↓** (dời lớp cho
chân, thân chồng khít). Ô xem trước bật **So cỡ: chồng mờ các tấm khác** để so trực tiếp.

**Nhảy tại chỗ**: sheet nhảy hay vẽ sẵn đường bay (nhân vật bay lên trong ảnh), làm hộp bao cao thêm
hàng chục pixel và kéo cả lô thu nhỏ để vừa khung. App tự nhận ra (đáy hình các khung chênh nhau quá
15% chiều cao nhân vật) và bật **Nhảy tại chỗ**: mỗi khung được hạ cho chân chạm đáy, game platformer để
engine lo độ cao. Bỏ tích nếu muốn giữ đường bay trong sprite.

Thứ tự các tấm giữ đúng thứ tự chọn file (tấm đầu là lớp trên cùng và là mốc cỡ khi chọn tỉ lệ tay).

**Căn ngang theo chân** (mặc định): chân mọi tấm luôn sát đáy, và tâm chân (trung bình các pixel
trong dải đáy của từng khung) của mọi tấm nằm trên cùng một cột — vạch xanh trong ô xem trước. Vạt áo
bay về sau hay vũ khí vươn ra trước làm hộp bao rộng lệch một phía, nên căn giữa hộp bao (cách cũ,
vẫn chọn được) sẽ làm nhân vật nhảy sang ngang khi đổi động tác trong game. Khung chung vừa đủ chứa
mọi tấm sau khi căn; nếu vượt 256 app báo trước.

**Lớp có số khung khác nhau** (ví dụ chạy 8 khung, đánh 16 khung):
- Dải khung làm mờ những khung lớp đang chọn không có hình, và ghi "Lớp “run”: 8/16 khung".
- Nút **◧** cạnh ▶ chạy riêng lớp đang chọn, đúng số khung của lớp đó.
- Thẻ File → Xuất: **Chỉ xuất lớp đang chọn** cho PNG spritesheet và Godot SpriteFrames ra đúng số
  khung của lớp, tên file thêm tên lớp — mỗi động tác một sheet riêng cho engine.

**Tự vừa khung** lấy tỉ lệ lớn nhất mà hình vẫn nằm trọn trong khung vẽ: chiều dài hơn chạm sát
mép, chiều kia dư vài pixel vì thu đều hai chiều. Không phóng quá 100%. Nhập nhiều tấm thì cả lô
dùng một tỉ lệ (của tấm có hình to nhất) để nhân vật không đổi cỡ giữa các động tác.

**Ôm sát hình** (bật sẵn) cho khung chữ nhật vừa đúng hình, cạnh dài bằng cỡ đã chọn, nên không còn
lề thừa do hình không vuông. Tắt đi để lấy khung vuông, chừa chỗ vẽ thêm part. Khung vẽ luôn phải
đủ chỗ cho tư thế rộng nhất của cả tấm; nếu một khung vươn rộng hơn hẳn, thẻ của tấm sẽ nói rõ
khung nào và các khung khác trống bao nhiêu pixel.

Cách pixel hoá: ép ảnh gốc về bảng màu trước, rồi mỗi pixel đích lấy màu xuất hiện nhiều nhất
trong ô nguồn — không lấy trung bình, nên viền tối không bị trộn thành màu bùn. Mọi khung của
một tấm cắt theo cùng một hộp bao, nên hoạt ảnh không giật. Cả lô dùng chung một bảng màu.

### Chọn bảng màu và nhóm màu (dùng chung cho sprite sheet và Ảnh mẫu → pixel)

Ô **Màu** chọn nguồn màu. Khi ép về một bảng, mục **Nâng cao: chọn nhóm màu** liệt kê các nhóm của bảng
đó (theo token: Ink, Rock, Warm stone, Grass, Skin, Silk…; màu không có token vào nhóm "Khác") để bật/tắt
từng nhóm — ví dụ chỉ bật Ink + Skin + Silk + Cinnabar của Master để pixel hoá một nhân vật, hoặc chỉ
Grass + Warm stone cho một tile. Mỗi bảng nhớ riêng các nhóm đang tắt.

**Ảnh mẫu → pixel** (thẻ File, khối Ảnh mẫu) dùng cùng bộ chọn: ép về bảng/nhóm màu đã chọn, tự rút
8–48 màu từ ảnh, hoặc **giữ màu gốc** (cách cũ: trộn trung bình, nhiều màu, chỉ để tham khảo). Khi ép
màu, ảnh được bầu màu theo ô như pixel hoá sprite sheet thay vì trộn trung bình.
Hình đặt chân sát đáy khung, canh giữa.

Vẽ lại và tách part: khoanh vùng bằng ⬚ rồi **⇪ Sang lớp…** để chuyển phần đó sang lớp mới
hoặc một lớp part đã có (ở khung đang mở). Thẻ Lớp có nhân bản, gộp, đổi thứ tự.

**Godot SpriteFrames** (thẻ File → Xuất) tải một file `.tres` và sheet PNG ×1 cùng tên; đặt
sheet vào thư mục đã khai rồi gán `.tres` cho `AnimatedSprite2D`. Thời lượng riêng từng khung,
fps và lặp đều được ghi vào.

Thư viện và bản tự lưu nằm trong **IndexedDB** (hạn mức hàng trăm MB đến vài GB tuỳ máy, thẻ Lưu tự
động ghi số MB đang dùng). Lần đầu mở bản mới, dữ liệu cũ trong localStorage được chép sang rồi mới xoá.
App xin trình duyệt giữ dữ liệu lâu dài; dù vậy vẫn nên **Xuất cả thư viện (ZIP)** định kỳ để sao lưu.

### Đưa vào game: điểm chân, mốc, gói ZIP

- **Thông số lúc nhập được lưu trong dự án**: mỗi lớp nhập từ sheet giữ tên sheet, số khung, hộp cắt,
  tỉ lệ, Cỡ %, độ lệch, nhảy tại chỗ và **điểm chân** (pivot: x là cột chân, y là mặt đất, tính bằng
  pixel trong khung). Canvas hiện **đường mặt đất** và dấu ▼ điểm chân (⋯ Thêm → ⊥ Mặt đất & điểm chân);
  đổi khổ canvas thì điểm chân dời theo.
- **Mốc có tên trên khung**: chạm giữ / chuột phải một khung → 🏷 Mốc khung này (rời đất, đỉnh, chạm đất,
  ra đòn, trúng đòn, hồi chiêu, hoặc tự gõ). Mốc gắn với lớp đang chọn, hiện trên ảnh nhỏ của khung và
  đi theo khung khi chèn, xoá, dời.
- **⬇ Gói ZIP** (thẻ File → Xuất) và **⬇ Xuất cả thư viện (ZIP)** (thư viện 📁): sheet PNG ×1, Godot
  SpriteFrames `.tres` và `manifest.json` — tên, khổ khung, số cột/hàng, số khung, fps, thời lượng từng
  khung (ms), điểm chân, chiều cao nhân vật, mốc, thông số nhập. Ba cách chia:
  - *hình đã ghép* — mỗi bản vẽ một sheet;
  - *mỗi lớp một sheet, đủ khung* — bộ phận (đầu, thân, chân, áo choàng) ghép trong game, mọi sheet cùng khổ và số khung;
  - *mỗi lớp một sheet, độ dài riêng* — mỗi lớp là một động tác (chạy 8 khung, đánh 16 khung).
  Lớp ẩn không xuất. Trong Godot: `AnimatedSprite2D.centered = false`, `offset = (-pivot.x, -pivot.y)`.
- **Bóng khung nối vòng** (⋯ Thêm, bật sẵn): khung đầu thấy bóng khung cuối và ngược lại, theo độ dài
  của lớp đang chọn — để canh mối nối clip lặp.
- **🎮 Cỡ trong game** (cạnh nút ▶): thu khung về chiều cao nhân vật trên màn hình (mặc định 56 px, có
  làm mịn như game), đứng trên hàng gạch 16 px (ô đầu của atlas nếu có).

## Ghép rối — vẽ nhân vật từng miếng, xem chạy ngay

Nhân vật 64 px của Project Genesis không vẽ từng khung. Mình vẽ **một lần** các miếng phẳng (đầu, ngực,
hông, bắp tay, cẳng tay, đùi…), app ghim miếng lên khung xương 15 xương và tự ra mọi khung của 14 động tác
(chạy, nhảy, ngồi, đấm, bay, kiếm pháp…). Mở **Ghép rối** trên thanh điều hướng để vẽ sheet và xem nhân vật trong cùng trang.

1. **Dựng khung** — **+ Sheet Đầu 109×73** (sọ + mặt, tóc sau, tóc trước, phụ kiện — riêng từng nhân vật)
   hoặc **+ Sheet Thân 88×114** (cổ, ngực, hông, tay, chân, tay chân phía xa, ba vạt áo — một bộ cho cả môn phái). Bản vẽ mới nằm luôn
   trong thư viện 📁. Trên canvas có hướng dẫn: khối mờ của dáng mẫu, khung ô kèm tên miếng, **chấm đỏ** là
   khớp miếng xoay quanh, **chấm xanh** là chỗ miếng sau gắn vào; sheet Đầu thêm mốc (crown, tie, forehead,
   ear, nape, chin) và vùng nên vẽ của tóc/phụ kiện. Hướng dẫn chỉ hiện trên màn hình, khoá sẵn, tắt/bật ở
   khối *Hướng dẫn trên sheet*, không bao giờ vào file xuất.
2. **Vẽ miếng** — vẽ ở cỡ game, màu phẳng, **không viền** (máy tự thêm viền 1 px `#251c24` sau khi ghép, viền
   cả một chi dưới mọi màu của chi đó nên khớp gối, khớp khuỷu liền một khối). Thường chỉ cần vẽ một tay, một
   chân: phía xa dùng lại, tối đi. Ngực nằm trên cả hai chân để vạt áo dài phủ được xuống.
   - **Tay, chân phía xa** (sáu ô *… xa*, cùng khổ và chỗ khớp với ô gần; trên sheet Thân, tay chân gần nằm
     bên trái thân — nhãn **Trái (gần)** — ô xa đối xứng bên phải — **Phải (xa)** — ba vạt áo ở hàng dưới; ô xa cũng có khối mờ dáng
     mẫu, tối hơn một bậc, để vẽ theo — chỉ là hướng dẫn, rối không lấy nó thay ô xa trống): để trống là phía xa dùng nét phía gần
     tối đi; ô xa có nét thì phía xa dùng đúng nét đó, không tối thêm. **⧉ Chép từ bên gần** (một ô) hoặc
     **⧉ Chép cả 6 miếng xa** chép nét bên gần sang, tối đi một bậc theo dải màu của bảng (màu ngoài bảng thì
     tối đi thường), một bước hoàn tác — chỉ còn sửa chỗ khác nhau (tay áo, giày, băng tay…).
   - **Vạt áo** (vạt sau, vạt phải, vạt trái): vẽ buông thẳng từ chấm đỏ (bản lề dưới thắt lưng) xuống; hai chấm
     xanh là chỗ máy gập vạt. Vạt không có khung khoá: máy cho nó theo đùi, khúc dưới trễ hơn khúc trên nên gấu
     rủ và kéo theo sau, nhấc đùi thì vạt ngắn lại, chạm đất thì nằm trên đất (bản chuyển của `tools/flaps.py`).
     Vạt sau nằm sau chân xa, vạt phải đè chân xa, vạt trái đè chân gần và nằm dưới ngực; vạt phải và vạt sau
     tối đi như phía xa. **Để trống ô vạt nghĩa là không mặc áo dài** — rối không thay khối mẫu vào đó.
   - Chạm tên miếng (hoặc chạm vào rối) để **tới ô** đó. **🔒 Khoá trong ô** (bật sẵn): nét bắt đầu ở ô nào
     thì chỉ vẽ trong ô đó, không lem sang miếng bên cạnh; nét bắt đầu ngoài mọi ô thì vẽ / xoá tự do, để dọn
     pixel lạc mà Soi miếng báo.
   - **Đổ bóng**: chọn hướng ánh sáng (mặc định trên-trái), **👁 Xem thử bóng** để ngó trước, **◐ Đổ bóng
     miếng này** để ghi: bóng phía khuất sáng và một viền sáng phía có sáng, lấy hai bậc kề màu nền trong
     nhóm màu của bảng (Genesis v3 xếp tối → sáng). Chỉ là điểm khởi đầu — sửa tay tiếp, Ctrl+Z để bỏ.
   - **Soi miếng**: pixel nằm ngoài ô, khớp còn trống (gập khớp sẽ hở khe), quá nhiều màu, màu ngoài bảng,
     viền vẽ tay (không cần).
3. **Xem rối** — rối nhỏ nổi ở góc canvas chạy ngay khi đặt pixel (kéo ⠿ để dời, ×1/×2/×3, ✕ để ẩn); thẻ
   Ghép rối có cỡ thật ×1, ×2 và phóng to. Chọn động tác, ▶/⏸, ◀ ▶ từng khung, thanh **Tư thế** để kéo chậm
   từng chút. Chọn bản Đầu và bản Thân nào trong thư viện ghép với nhau. **◧ Chỉ miếng này** + kéo thanh Tư
   thế để xem một miếng qua mọi góc xoay; **◌ Bóng khối** chồng mờ dáng mẫu để so khối; ô chưa vẽ tạm hiện
   khối mẫu để vẫn thấy cả người. **▢ Viền tự động** (mặc định tắt) thêm viền 1 px `#251c24` quanh từng nhóm miếng
   sau khi ghép, cả trên rối lẫn trong file xuất — bật khi miếng vẽ không có viền, để tắt khi tự vẽ viền vào miếng
   (`puppet_bake.json` ghi `outline: null` khi tắt). Dãy **Miếng hiện trên rối** chạm để ẩn / hiện từng miếng
   (cả phía gần lẫn xa), **Hiện hết** để bật lại — chỉ đổi phần xem, file xuất luôn đủ miếng.
   - **⬇ Lưu nhân vật (.json)**: sheet Đầu và sheet Thân đang ghép (kể cả nét chưa cất của bản đang vẽ) thành một
     file `<tên>.nhanvat.json` (`lo-pixel.character.v1`) — chuyển máy, gửi bạn, cất dự phòng. Khối mẫu / Không hiện
     thì file thiếu sheet đó. **📂 Mở nhân vật (.json)**: hai sheet vào thư viện 📁 thành bản mới (sheet còn tên mặc
     định thì gọi theo tên nhân vật), rối ghép luôn nhân vật đó; đang mở một sheet cùng loại thì hỏi có mở sheet của
     nhân vật mới không (bản đang vẽ được cất trước). File hỏng hay không phải nhân vật thì báo lý do, không thêm gì.
     File mẫu `data/samples/mau-de-tu-ao-lam.nhanvat.json` (Đệ tử áo lam): miếng gần tô phẳng + đổ bóng, sáu ô xa
     chép từ bên gần tối đi một bậc trong dải Genesis v3 — mở bằng 📂 Mở nhân vật để xem bộ xa nên trông thế nào.
     File này vẽ cho khung xương trước (Đầu 103×69, Thân 76×112), nên với khung chibi hiện tại trang báo cần vẽ lại.
   - Hướng dẫn trên sheet có viền tối quanh mọi chấm, nét và chữ nên thấy rõ trên ô ca-rô sáng lẫn tối và trên mọi
     màu miếng: chấm đỏ = khớp xoay, chấm xanh = chỗ gắn, chấm vàng có nhãn = mốc đầu, vòng xanh lá = sọ, khung hồng
     = vùng tóc / phụ kiện.
4. **Xuất** — **⬇ Xuất mọi động tác (ZIP)**: mỗi động tác một PNG một hàng khung, tên theo kiểu game đang đọc
   (`run_86x95_8f.png`, `skill_02_86x95_18f.png`…), kèm `puppet_bake.json` (khổ khung, điểm chân, fps, lặp).
   Khổ khung giống nhau ở mọi động tác và tính từ khung xương, nên vẽ lại miếng không làm lệch điểm chân.
   Ô chọn *Khối mẫu* cũng xuất ra khối mẫu — chọn *Không hiện* nếu chưa muốn xuất phần đó.

**Chỉnh dáng bằng tay.** Ở thẻ *Xem rối* bấm **✋ Chỉnh dáng**: rối phóng to phủ vùng canvas, đứng ở một khung khoá
của động tác đang chọn. Kéo chấm cam để đưa cổ tay / cổ chân tới chỗ mới (khuỷu, gối tự gập theo), chấm xanh lam để
xoay một xương, chấm lục để dời hông hoặc nghiêng thân (**📌 Ghim chân** giữ hai cổ chân tại chỗ).
Khung nhìn: **lăn chuột** phóng quanh con trỏ (hoặc − / +, phím `+` `-`, chụm hai ngón), **kéo chỗ trống** hay nút phải
để dời, **⤢ Vừa khung** (phím `0`) về lại; mặc định phủ cả cửa sổ, tắt **⛶ Toàn màn** để thấy lại sheet và các thẻ. Khi tay chân chụm lại các chấm nằm chồng lên
nhau: **chạm vào một bộ phận** (hoặc bấm hàng nút *Thân, đầu · Tay gần · Tay xa · Chân gần · Chân xa*, phím `1`–`6`) thì
chỉ chấm của bộ phận đó còn hiện và kéo được; chạm chỗ trống để hiện lại hết. Chấm vừa chạm là chấm đang chọn:
**phím mũi tên** nhích nó ¼ px (giữ Shift: 1 px). `,` `.` đổi khung, `Space` chạy thử, `Ctrl+Z` hoàn tác, `Esc` bỏ chọn rồi đóng. Có bóng mờ khung
trước và khung sau, chạy thử, hoàn tác, đưa một khung hoặc cả động tác về gốc. Số khung, fps và các kênh khác của
động tác không đổi. Chỗ sửa là các *ghi đè* chồng lên `data/puppet.json` (file này không bị sửa), tự lưu trong
trình duyệt; rối xem và ZIP xuất đều dùng dáng đã sửa, và trang báo nếu dáng mới làm khổ khung xuất khác bản gốc.
**⬇ Lưu file dáng** ghi ra `genesis.poses.json` (`lo-pixel.poses.v1`: mỗi khung đã sửa gồm các kênh đã đổi và giá trị
gốc của chúng). Chép file đó thành `mannequin/poses.json` trong project `character-animation`: `tools/make_clips.py`
áp lại các chỗ sửa mỗi lần sinh động tác, nên làm mới `puppet.json` không làm mất chúng. Toán nằm ở `js/poseedit.js`
(`node --test tests/poseedit.mjs`).

Dữ liệu khung xương là `data/puppet.json` (định dạng `genesis.puppet.v1`), chép từ project
`character-animation`. Khung xương hay động tác đổi bên đó thì làm mới: chạy
`PYTHONPATH=tools python tools/export_puppet.py` trong project ấy, chép `out/puppet/puppet.json` đè lên
`data/puppet.json`, rồi chạy kiểm thử (`node --test tests/puppet.mjs` soi định dạng và vị trí khớp).
**Bàn chân vẽ đè lên cẳng chân** (thứ tự đùi → cẳng chân → bàn chân trong `GROUPS` của `tools/character.py`); kiểm thử
báo nếu bản làm mới đổi lại thứ tự này.
Bản làm mới chỉ dời ô (vd. Thân 76×103, 82×109, 88×109 hay 88×113 → 88×114 khi ô tay nới hết bề ngang mỗi bên với khớp lệch về phía thân, ngực nới rộng, đùi + cẳng chân và bàn tay + bàn chân xếp thành hai hàng dưới tay, ô vạt trái/phải trượt ra ngoài) thì thêm một dòng vào `OLD_LAYOUTS` trong `js/puppet.js` (khổ cũ, khổ mới,
ô nào dời bao nhiêu): sheet vẽ theo bố cục cũ mở ra là tự đổi khổ và dời ô (một bước hoàn tác), sheet trong thư viện
ghép lên rối cũng được dời theo. Bản làm mới đổi cả tỉ lệ người (như khung chibi: Đầu 109×73, Thân 88×114; các khổ trước đó như 118×79 / 76×99, 103×69 / 76×112 đều là khung cũ) thì
không dời: sheet vẽ cho khung cũ vẫn giữ nguyên trong thư viện, mở ra trang báo rõ là vẽ cho khung cũ và cần vẽ lại.

## Trang Tile (`tile.html`) — nhiều bộ tile, nhiều khuôn, tile hoạt ảnh

Chọn **Vẽ tile** từ thanh điều hướng hoặc mở thẳng `tile.html`. Trang này tách riêng khỏi trang Vẽ; mọi việc của xưởng Terrain 56 cũ
(thẻ Terrain trên trang Vẽ, nay đã gỡ) giờ làm ở đây.

- **Bốn khuôn:**
  - **Terrain 56**: blob 47 + 9 biến thể, atlas 10×7.
  - **4×4 nối cạnh**: 16 ô cho ống, hàng rào, dây leo, bậc.
  - **4×4 nối góc**: 16 ô Wang cho nước, cỏ chuyển vùng.
  - **Lưới tự do**: decor, đồ vật.
- **Nhiều bộ tile:** tạo mới (có thể dựng sẵn khối mẫu theo một nhóm màu Genesis v3), nhân bản, đổi tên, xoá. Các bộ lưu trong IndexedDB, dùng chung với trang Vẽ.
- **Vẽ nhanh:**
  - *Hàng xóm*: ô đang vẽ nằm giữa, 8 ô sẽ đứng cạnh nó trong map nằm quanh. Chạm một ô hàng xóm để sang vẽ ô đó. Pixel mép không khớp ô hàng xóm hiện vạch đỏ.
  - *Lặp 3×3*: vẽ ở bản sao nào cũng ghi vào ô giữa.
  - *Một ô*: khung mặc định để vẽ. Dùng **− / + / Vừa khung** để soi pixel và **Kéo** để di chuyển bằng ngón tay. Trên PC, giữ chuột giữa để kéo hoặc Ctrl+lăn để phóng.
  - Bút quấn mép (W), gương ngang, gợi ý vai pixel (H), hoàn tác theo ô.
- **Tile hoạt ảnh:** mỗi ô có khung riêng và thời lượng riêng, có bóng khung trước, chạy thử ngay trong khung vẽ và trên Soi map.
- **Bảng bên cạnh hoặc dưới khung vẽ:** **Bộ ô** (lưới mọi ô theo đúng chỗ trong atlas, chạm để vẽ) · **Soi map** ·
  **Soi lỗi** · **Chi tiết** · **Tạo nhanh**. Xem
  [Terrain 56](#terrain-56--template-có-hướng-dẫn-pixel) bên dưới.
- **Soi map 16×10:** vẽ vật liệu lên map, ô tự chọn theo khuôn. Chạm một ô trên map để mở ô đó.
- **⬇ Godot:** ZIP gồm `tileset.png`, `tileset.tres` và `layout.json`.
  - Ảnh xếp khung theo khối: khối k chứa khung k của mọi ô.
  - `.tres` đặt terrain mode theo khuôn (0 góc + cạnh, 1 góc, 2 cạnh), có peering bit, va chạm và `animation_*` cho ô hoạt ảnh.
- **Menu ⋯ (nhập / xuất):** nhân bản, đổi tên, xoá bộ; ⬇ PNG atlas (mọi khung); 💾 lưu và
  📂 mở `.tileset.json`; 🖼 nạp PNG atlas vào bộ đang mở. Với bộ Terrain 56 có thêm các bản xuất
  của xưởng cũ (xem dưới). **🧩 Nhập Terrain 56 từ trang Vẽ** chép atlas Terrain đang có ở trang
  Vẽ thành một bộ (bản ở trang Vẽ giữ nguyên).
- **Cảnh báo tab cũ:** một tab Lò Pixel cũ còn giữ kho lưu thì trang Tile nhắc tải lại tab đó.

### Terrain 56 — template có hướng dẫn pixel

Tạo bằng **＋ Bộ mới → Terrain 56** (16 hoặc 32 px, dáng mép, preset màu), bằng **⚡ Tạo nhanh**,
hoặc mở file cũ. Năm thẻ của Trang Tile, mỗi thẻ một việc:

- **Bộ ô** — 56 ô theo atlas 10×7; chạm một ô để vẽ. Khi vẽ, **Dẫn** bật gợi ý vai pixel
  (phím **H** đổi Khung viền → Phủ mờ → Tắt; chỉ hiện trên màn hình, không vào file xuất),
  **🔒 Khoá nối** (phím **K**) giữ nguyên pixel connector đã có ở mép để khỏi vô tình khoét thủng.
- **Soi map** — vẽ vật liệu lên map, ô tự chọn theo mask và biến thể.
- **Soi lỗi** — soi mối nối (alpha / màu-vân / cả hai), **◎ Ô cần sửa**, và cách làm 13 ô lõi:
  **⚙ Ghép 34 ô**, **⧉ Biến thể ← ô gốc**.
- **Chi tiết** — vai trò từng pixel của ô đang mở, công thức mép, các ô nối được theo N/E/S/W;
  bấm một ô nối để xem hai ô ghép cạnh nhau.
- **⚡ Tạo nhanh** — dựng cả bộ từ công thức (dưới đây).

Xuất nằm trong menu **⋯** (chỉ hiện với bộ Terrain 56): **Atlas PNG sạch**, **PNG có chú thích**,
**Godot 4 mapping (.json)**, **JSON layout**, **Cả bộ một file** (`terrain56-pack.json`) và **Dự án
Terrain** (`terrain56-project.json`). **📂 Mở bộ .json / dự án Terrain** mở lại cả project lẫn pack
xuất từ trang Vẽ trước đây, kể cả atlas bố cục cũ 8×7. **⬇ Godot** trên thanh trên xuất ZIP như mọi khuôn.

#### ⚡ Tạo nhanh từ công thức

Dựng cả bộ 56 ô bằng thuật toán trong vài giây, đẹp sẵn để chỉnh tiếp bằng tay.
Bản đồ xem trước (**Bậc thang · Hang · Đảo bay · Cắt lớp 6 tầng**) có trang trí và nhân vật
cao theo **🎮 Cỡ trong game** đã chọn ở trang Vẽ. Các thẻ chỉnh làm theo ba bước:

1. **Công thức** — sáu kiểu **đá khối sạch** (khối đá xếp so le, mạch vữa rõ, mặt phẳng — kiểu
   tile sạch): **· cỏ**, **rêu · rễ** (đá nâu đất, dây rêu rủ, rễ luồn mạch vữa), **sâu · mạch
   ngọc**, **mạch lam**, **hang tinh thể**, **linh thạch tím** (mạch vữa sáng linh khí, tinh thể
   **mọc xiên**); cùng các kiểu cũ Đá ấm · cỏ, Cuội rêu · rễ, Hang tinh thể lam, Băng tuyết,
   Đường làng lát đá, Đá sâu · mạch lam, Linh thạch tím. Màu lấy từ **bảng màu của bộ đang mở**:
   bộ dùng Master thì theo Master; mọi bảng khác (kể cả nhóm Genesis v3) dùng bảng tổng **Genesis v3**.
   Mở bộ khác thì công thức đổi màu theo. Mỗi công thức có sẵn bảng **màu theo vai trò** (viền, nền, đá, mặt
   trên, lớp phủ, linh khí, rễ, hoa) lấy đúng mã trong bảng đó; màu anh đổi tay chỉ giữ khi bảng mới
   cũng có màu ấy.
2. **Chỉnh** — 5 thanh chính: **Cỡ đá, Mật độ đá, Lớp phủ, Rủ xuống, Linh khí**; chọn kiểu
   phủ (cỏ, rêu, tuyết, tinh thể) và kiểu rủ (dây rêu, nhũ băng). **🎲** đổi cả bộ, hoặc
   chỉ một phần: Đá trong · Mặt trên · Phủ & rủ · Linh khí. **Nâng cao**: độ dày mặt trên,
   vết nứt, sỏi, rễ, kiểu ruột (đá khối xếp so le / tảng đá trong nền tối / cuội xếp kín),
   kiểu mặt (không viền — khối đá chạy thẳng lên mặt / cuội bo tròn / đá phiến), hướng nắng,
   và đổi màu từng vai trò (chỉ chọn được màu của bảng gốc).
3. **Đưa vào bộ** — xem thử công thức trước khi tạo bộ đầu tiên. Thanh dưới bản đồ cho biết đích ghi và số ô sẽ cập nhật. Để thử một phương án riêng với cùng kích thước, chọn **Đích → Luôn tạo bộ mới**.
   **Ghi** cho chọn phạm vi (cả 56 ô, chỉ ô có mặt trên, chỉ 4 ô ruột, ô có trần, ô có
   tường). **Giữ ô đã sửa tay** bảo vệ cả ô vẽ từ đầu, ô đã sửa sau lần tạo trước và ô có hoạt ảnh.
   **🔒 Khoá ô** giữ riêng ô đang mở. Mỗi bộ nhớ các ô khoá của mình khi anh chuyển qua lại.
   Ghi xong app soi lại mối nối của cả bộ.

Vì sao ghép đâu cũng liền: phần ruột là một tấm vân **lặp vòng** đúng bằng một ô, nên đá
được vắt qua mép ô mà không lộ lưới; mặt trên, tường và trần là dải cuội tính theo
khoảng cách tới khoảng trống, hai ô kề nhau luôn thấy cùng một dải; biến thể giữ nguyên
vành 1 px ngoài của ô gốc. Khổ 32 được vẽ thật ở 32 px, không phóng từ 16. Dưới bản đồ
có các chip soi: màu chỉ từ Master, viền một màu, không pixel lơ lửng, 56 ô nối liền.

**Sáu tầng đất**: tầng 1 là mặt đất, tầng 6 sâu nhất; mỗi tầng một công thức và bộ thông
số riêng (bấm tầng để chỉnh). Mặc định cả sáu tầng là đá khối sạch: Mặt đất (cỏ) → Tầng rễ
(rêu · rễ) → Đá sâu (mạch ngọc) → Mạch linh thạch (lam) → Hang tinh thể → Linh thạch tím.
Biến thể của đá khối khác nhau ở cách xếp viên, viên sứt góc, vết nứt, rêu/dây rủ, mạch vữa
sáng linh khí và cụm tinh thể xiên. **↕ Nội suy tầng 2–5** cho các thanh trượt chuyển đều từ
tầng 1 xuống tầng 6. Bản đồ **Cắt lớp 6 tầng** xếp chồng cả sáu để xem chỗ chuyển tầng.

Xuất: **Trang trí rời** (`decor.png`: cỏ, hoa, mầm, tinh thể, sỏi, nhũ… mỗi thứ một ô) và
**Cả 6 tầng (ZIP)**, giải nén thẳng vào thư mục Godot (thư mục hỏi khi bấm **⬇ Godot**, dùng chung với ô
“Thư mục Godot” ở thẻ File của trang Vẽ).
ZIP chỉ có sáu thư mục, mỗi thư mục đúng bốn file:

```
layer_1/ … layer_6/        (tầng 1 là mặt đất, tầng 6 sâu nhất)
  blob_tileset.png         atlas 10×7: lưới cr31 blob 7×7 + khối 3×3 biến thể
  decor.png                trang trí của tầng
  macro.png                vân lớn 3×3 (48×48 ở khổ 16)
  tileset.tres             Godot 4 TileSet dùng ngay
```

`tileset.tres`: nguồn 0 là atlas có terrain set *Match Corners and Sides*, đủ 8 peering bit, xác suất
biến thể, hộp va chạm thu theo dáng mép; nguồn 100 là vân lớn. Vân lớn: ô đặc lấy ô con theo toạ độ,
hết nhịp lặp mỗi ô; vành từng ô con trùng ô #46 nên ghép với ô có mép không lộ mối. Bộ đọc phía game
(GDScript, có test chạy trên Godot 4.3, kèm `layout.json` mô tả atlas) ở
[`godot/terrain56/`](godot/terrain56/README.md).
Công tắc **Vân lớn 3×3** trên bản đồ xem trước cho thấy đúng cách game sẽ đặt. PNG được mã hoá ngay trong lúc bấm nên trình duyệt trên máy tính bảng không
chặn lượt tải; dưới nút luôn có link tải lại. Cài đặt của thẻ được nhớ trong trình duyệt.

**Dáng mép**, chọn khi tạo bộ (không đổi được sau đó):

- **Thụt mép** — mặc định. Mép hở chừa `khổ/8` px trong suốt (16px → 2px) để vẽ cỏ rủ,
  mép gồ ghề. Đất nhìn thấy nhỏ hơn ô, nên trong game phải thu hộp va chạm vào chừng đó.
- **Kín sát mép** — đất phủ kín cả ô, khớp hộp va chạm vuông. Sàn/trần/tường thành một
  dải màu dày `khổ/8` px nằm bên trong ô; góc lõm là một ô vuông nhỏ ở góc.

File xuất (JSON layout, Godot, pack, project) ghi `edgeShape` và gợi ý `collision`.

**Hai cách làm**:

- **Vẽ tay cả 56 ô** — mặc định.
- **Vẽ 13 ô lõi, app ghép phần còn lại** — 13 ô lõi là khối 3×3 cơ bản và 4 ô lõm một góc;
  chúng phủ hơn 99% bản đồ thường gặp. Mỗi ô blob là bốn góc phần tư, mỗi góc chỉ có 5
  trạng thái, nên 34 ô còn lại dựng được từ 13 ô này. App **chỉ ghép khi bấm ⚙ Ghép 34 ô**
  (thẻ Soi lỗi) và có hỏi lại; ô lõi và biến thể không bị đụng. **⧉ Biến thể ← ô gốc** chép
  ô gốc vào 9 ô biến thể để chỉ còn việc sửa cho khác đi.

1. **＋ Bộ mới → Terrain 56**, chọn 16×16 hoặc 32×32. Preset **Đá lạnh / Đá ấm / Đất / Nước + Khí /
   Khí xanh / Trời + nước / Khí tím** dựng sẵn khối nền đá để vẽ tiếp, hoặc **Tự chọn màu** cho
   **Nền** và **Cạnh** từ bảng gốc (Genesis v3 mặc định; Master giữ bảng Master). Các bậc sáng/tối
   của khối nền được bắt về màu gần nhất trong bảng.
2. Mở một ô ở thẻ **Bộ ô**, đọc vai trò pixel, cạnh hở, góc lồi/lõm và các ô nối hợp lệ theo
   N/E/S/W ở thẻ **Chi tiết**. Bấm ô nối để sang ô đó và xem hai ô ghép cạnh nhau.
3. Vẽ thẳng trong khung vẽ của Trang Tile (bút, S-Pen, hàng xóm thật quanh ô); mỗi nét lưu
   ngay vào bộ, không có bước “ghi lại”.
4. **🔒 Khoá nối** (bật sẵn) giữ nguyên các pixel connector đã có để tránh vô tình khoét thủng
   mép. Tắt khoá chỉ khi cần sửa connector rồi soi lại.
5. **Soi mối nối** có 3 chế độ: alpha bắt buộc, màu/vân, hoặc cả hai. Màu/vân so mỗi ô
   với các ô **cùng dáng cạnh** (cùng dãy vai trò pixel dọc cạnh, cùng hướng nối): những ô
   ấy phải vẽ cạnh đó y hệt nhau thì vân mới chạy liền dù ô nào đứng cạnh ô nào. Ô lệch số
   đông bị báo. **◎ Ô cần sửa** nhảy thẳng đến cặp lỗi gần nhất; cảnh báo màu/vân là gợi ý
   mềm, không ép style của artist.
6. Xuất từ menu **⋯**: **Atlas PNG sạch**, **PNG có chú thích**, **JSON layout**, **Godot 4
   mapping**, **Cả bộ một file** (`terrain56-pack.json`) và **Dự án Terrain**
   (`terrain56-project.json`, chứa atlas PNG và mapping). Chú thích/overlay không được ghi vào
   tranh. PNG sạch chỉ xoá pixel ở hàng/cột biên của vùng "để trong suốt" (chỗ mối nối alpha
   đòi trống); cỏ mọc, nhũ rủ trong phần thụt được giữ.

Atlas Terrain 56 còn nằm ở trang Vẽ (bảng Atlas) vẫn mở, xem, soi map và sửa từng ô như atlas thường;
tạo bộ mới và các công cụ riêng của Terrain chỉ còn ở Trang Tile.

Ảnh atlas 10 cột × 7 hàng (layout 3): bên trái là **lưới 7×7 chuẩn cr31 “blob”** chứa 47 ô
(xếp như [template của cr31](https://opengameart.org/content/seamless-tileset-template-ii), vẽ
vào là ghép được thành hình liền), bên phải hàng 0–2 là **khối 3×3** chứa 9 biến thể:

```
cột  7   8   9
     #47 #48 #49   ← biến thể ruột
     #50 #51 #52   ← biến thể sàn
     #53 #54 #55   ← trần · tường trái · tường phải
```

Ô trống (mask 0) có mặt ở ba góc như template cr31: ô gốc ở (0,0), hai bản sao ở (6,0) và
(0,6); vẽ một ô thì app chép sang các bản sao. Ô chú thích và thẻ Bộ ô hiện số cr31 (N=1,
NE=2, E=4, SE=8, S=16, SW=32, W=64, NW=128) cạnh số slot. Số slot (dùng trong JSON, Godot
mapping, project) giữ nguyên:

| Slot | Vai trò |
| --- | --- |
| 00–46 | 47 mask blob hợp lệ, sắp theo giá trị tăng dần; #46 là ruột gốc |
| 47–49 | 3 biến thể ruột (gốc #46); giữ nguyên pixel sát biên |
| 50–52 | 3 biến thể sàn (gốc #31) — mặt sàn là thứ người chơi nhìn nhiều nhất |
| 53–55 | Biến thể trần (#38), tường trái (#24), tường phải (#42) |

Đây là layout 3: nghĩa slot như layout 2, chỉ đổi chỗ đặt trong ảnh. Atlas cũ 8×7 (slot xếp
theo thứ tự) tự chuyển sang 10×7 khi mở, khi nhập vào Trang Tile hoặc khi mở project; bộ layout 1 (5 ruột + 4 mép)
còn được chép ô sàn gốc #31 vào #50, #51 như trước. `layout.json` ghi `atlas_cells`
(slot → [cột, hàng]) và `atlas_copies` để game không phải viết cứng vị trí.

Ô có nhiều biến thể thì chia đều với ô gốc; ô chỉ có một biến thể thì biến thể chiếm 1/3.
Vị trí chọn bằng phép băm có bước trộn, nên không lặp theo nhịp dọc mặt sàn.
**Godot mapping** xuất đủ 8 bit góc và cạnh (Terrain Set mode *Match Corners and Sides*).

Bit N=1, E=2, S=4, W=8, NE=16, SE=32, SW=64, NW=128. Góc chéo chỉ xét khi hai
cạnh kề đều có đất. Đây là **47 topology + 9 biến thể hình ảnh**, không phải 56
topology độc lập. Không giả định cùng thứ tự với tileset của engine khác; dùng
mapping theo mask. Tham khảo thuật toán gốc:
[Autotile-47](https://github.com/Game-Development-Resources/Autotile-47).

Chạy toàn bộ kiểm thử: `node --test tests/*.cjs tests/*.mjs` (gồm `tests/tileset.mjs` cho khuôn và bộ tile, `tests/syntax.mjs` soi cú pháp mọi module).

## Đưa lên GitHub Pages

```bash
git init && git add -A && git commit -m "Lò Pixel" && git branch -M main && git remote add origin https://github.com/<tên-github>/lo-pixel.git && git push -u origin main
```

Rồi vào **Settings → Pages → Source: Deploy from a branch → main / (root)**. Không cần build, không cần dependency.

## Chạy ở máy

Dự án dùng ES module nên **phải mở qua một máy chủ**, mở thẳng file bằng `file://` sẽ bị trình duyệt chặn:

```bash
python -m http.server 8123
```

Rồi vào `http://localhost:8123`.

Trang Vẽ có thêm `?perf` trên địa chỉ: góc màn hình hiện thời gian vẽ, chấm đầu nét và kết thúc nét, để đo trên máy thật.

### Kiểm tra ba trang trên trình duyệt

Khi máy đã có Playwright và Chromium, chạy smoke test với máy chủ tĩnh ở trên. Script dùng một phiên trình duyệt riêng để kiểm bản nháp cũ, đổi trang/tab, Ghép rối, Atlas và xuất bộ tile.

```bash
node tests/browser/workspaces.cjs
node tests/browser/tile-quick.cjs
node --test tests/browser/tile-import.cjs
```

Đặt `LEARN_PIXEL_URL` nếu máy chủ dùng cổng khác và `LEARN_PIXEL_CHROMIUM` nếu dùng Chromium cài sẵn của hệ thống.

## Cấu trúc

Xem [audit chức năng và kế hoạch refactor ba nhóm](docs/refactor-audit.md) để tra cứu ranh giới Vẽ thông thường, Ghép rối và Vẽ tile, cùng các hợp đồng dữ liệu cần giữ.

Kiểm thử hồi quy thao tác vẽ (Node.js, không cần cài thư viện):

```bash
node --test tests/editor.cjs
```

Giữ Space + kéo chuột hoặc kéo bằng chuột giữa để di chuyển canvas. Hai ngón
phóng/kéo quanh điểm chạm; Esc huỷ nét đang kéo. Move, Lật và Xoay chỉ tác động trong
vùng chọn khi có vùng chọn. Đổi khổ có bốn lựa chọn: giữ ở góc trên-trái, giữ ở giữa, khung trắng, huỷ.
Dải sáng–tối giữ nguyên khi lấy màu; dùng **Tạo dải từ màu chính** để tạo lại.

```
index.html            Vẽ thường và markup trình sửa pixel dùng chung
puppet.html           Ghép rối
tile.html             Trang Tile (bộ tile, Terrain 56)
css/app.css           giao diện trang Vẽ, khối mobile nằm cuối file
css/tile.css          giao diện Trang Tile
js/
  dom.js              $ và $$
  color.js            toán màu, dải màu theo chất liệu
  state.js            tài liệu + khung nhìn + chủ đề (không đụng DOM)
  raster.js           ghép lớp và mọi thao tác đặt pixel (thuần tính toán)
  history.js          hoàn tác 80 bước
  render.js           vẽ lên canvas chính, phóng to thu nhỏ
  input.js            chuột, cảm ứng, S-Pen
  palette.js          bảng màu, dải màu, tô khối theo dải
  tools.js            dụng cụ, chủ đề, chuyển khung nhìn mobile
  frames.js           dải khung hình + xem trước animation
  layers.js           danh sách lớp
  storage.js          xuất/nhập, lưu tự động
  lint.js             soi bài: đếm lỗi mà giáo trình dạy bằng lời
  library.js          thư viện bản vẽ + bảng liên hoàn
  daily.js            nhịp học: bài tiếp theo, số ngày đã vẽ
  atlas.js            atlas / tilesheet của dự án: nạp, cắt lưới, mượn ô ra sửa, ghi lại
  mapview.js          soi map Natural / Coverage 56 / Recipe, autotile 47/56 ô
  masterpal.js        dữ liệu Master Palette (không DOM; palette.js xuất lại)
  terrain.js          Terrain 56: topology blob, vai trò pixel, bố cục atlas, manifest (không DOM)
  terrainio.js        Terrain 56: đọc/ghi project, pack, atlas cũ 8×7, dọn mép (không DOM)
  tilegen.js          ⚡ Tạo nhanh: vẽ bộ 56 ô từ công thức (không DOM)
  layouts.js          các khuôn tile: 56 ô blob, 4×4 nối cạnh / nối góc, lưới tự do (không DOM)
  tileset.js          bộ tile, khung hoạt ảnh, ảnh atlas, đọc/ghi .json (không DOM)
  tilepage.js         Trang Tile: chọn bộ, khung vẽ ô, thẻ Bộ ô / Soi map, menu ⋯
  tilecheck.js        Trang Tile, thẻ Soi lỗi: mối nối, 13 ô lõi
  tiledetail.js       Trang Tile, thẻ Chi tiết: vai pixel, ô nối được, cặp ghép
  tilequick.js        Trang Tile, thẻ ⚡ Tạo nhanh
  puppet.js           Ghép rối: dựng tư thế, ghép miếng lên xương, đổ bóng, soi miếng (thuần tính toán)
  puppetview.js       Ghép rối: thẻ, rối xem trước, hướng dẫn trên sheet, xuất ZIP
  charfile.js         Ghép rối: file .json nhân vật (sheet Đầu + Thân), ghi và kiểm khi đọc (thuần dữ liệu)
  ui.js               đồng bộ giao diện + nối mọi sự kiện
  main.js             khởi động
  content/
    art.js            thư viện hình vẽ bằng thuật toán
    demos.js          bảng "sai / đúng" đặt cạnh nhau
    exercises.js      hai lộ trình: 11 chặng chung + 5 phần Terraria
    lessons.js        25 bài lý thuyết (22 chung + 3 Terraria)
```

Quy tắc phụ thuộc: `state` và `raster` không được biết gì về DOM; `ui` là nơi duy nhất được biết cả hai phía.
Thêm bài tập thì sửa `content/exercises.js`, thêm hình minh hoạ thì sửa `content/art.js` rồi khai báo trong `content/demos.js`.
