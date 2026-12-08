# theo-doi-subagent

Mod cho Claude Code: một pane bên cạnh khung chat để theo dõi các subagent và lệnh shell chạy nền, cả đang chạy lẫn đã xong trong phiên.

- Mỗi subagent là một thẻ có linh vật pixel-art. Màu thân theo loại subagent (general-purpose, Explore, Plan…). Mũ đổi theo việc subagent làm: vương miện cho kế hoạch/tổng hợp, mũ thám tử cho nghiên cứu, mũ bảo hộ cho code, mũ nồi cho viết lách. Hai subagent trùng nhau thì khác ở màu khăn quàng.
- Thẻ hiện mức suy luận, model, % context, tokens, chi phí, thời gian chạy và thanh tiến độ.
- Lệnh Bash mà Claude chạy nền (`run_in_background` hoặc Ctrl+B) hiện thành thẻ có biểu tượng terminal: mô tả, câu lệnh, thời gian chạy, mã thoát khi xong.
- Đầu pane có tổng chi phí, tổng tokens, số lệnh nền đã xong và tổng thời gian.
- Khi có subagent đang chạy, một dải phía trên ô nhập hiện tiến độ của đợt, ví dụ `Subagent: 3/6 xong · ≈$2.10  |  Lệnh nền: 1/2 xong`.
- Pane tự mở khi phiên có subagent hoặc lệnh nền đầu tiên. Muốn mở tay thì gõ `/theo-doi-subagent`.

Chỉ theo dõi lệnh nền của hội thoại chính, không theo dõi lệnh nền do subagent chạy. Lệnh nền được tính là xong khi Claude Code gửi thông báo hoàn tất về phiên.

Chạy được trên terminal, tab Code của Claude Desktop, VS Code và app mobile. Linh vật pixel cần bề mặt vẽ được SVG; terminal chỉ hiện một ô màu.

## Cài đặt

### Cách khuyên dùng: qua marketplace tiếng Việt

Mod này có trong marketplace [claude-mods-tieng-viet](https://github.com/dungartoriaaa/claude-mods-tieng-viet), cùng các mod đã dịch sang tiếng Việt (filetree, cache-tax, human-in-the-loop). Thêm marketplace một lần là cài được tất cả:

```
claude plugin marketplace add dungartoriaaa/claude-mods-tieng-viet
claude plugin install theo-doi-subagent@mods-tieng-viet
```

Marketplace đó lấy code thẳng từ repo này, nên bản cài qua hai đường giống hệt nhau.

### Cài riêng từ repo này

Gõ trong ô nhập của một phiên Claude Code chạy trên terminal:

```
/plugin install theo-doi-subagent --marketplace dungartoriaaa/theo-doi-subagent
```

Trả lời `y` để thêm marketplace, rồi chọn phạm vi (user là phạm vi đầu tiên). Hoặc cài từ shell:

```
claude plugin install theo-doi-subagent --marketplace dungartoriaaa/theo-doi-subagent
```

Trong app Claude Desktop (nơi `/plugin` không chạy): bấm dấu + cạnh ô nhập, chọn Plugins, rồi Add marketplace với `dungartoriaaa/claude-mods-tieng-viet` (hoặc `dungartoriaaa/theo-doi-subagent`), sau đó Add plugin.

Cần Claude Code từ bản 2.1.335 trở lên.

## Giấy phép

MIT. Xem file [LICENSE](LICENSE).
