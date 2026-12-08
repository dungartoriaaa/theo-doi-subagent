# theo-doi-subagent

Mod cho Claude Code: một pane bên cạnh khung chat để theo dõi các subagent đang chạy và đã xong trong phiên.

- Mỗi subagent là một thẻ có linh vật pixel-art. Màu thân theo loại subagent (general-purpose, Explore, Plan…). Mũ đổi theo việc subagent làm: vương miện cho kế hoạch/tổng hợp, mũ thám tử cho nghiên cứu, mũ bảo hộ cho code, mũ nồi cho viết lách. Hai subagent trùng nhau thì khác ở màu khăn quàng.
- Thẻ hiện mức suy luận, model, % context, tokens, chi phí, thời gian chạy và thanh tiến độ.
- Đầu pane có tổng chi phí, tổng tokens và tổng thời gian của các subagent.
- Khi có subagent đang chạy, một dải phía trên ô nhập hiện tiến độ của đợt, ví dụ `Subagent: 3/6 xong · ≈$2.10`.
- Pane tự mở khi phiên có subagent đầu tiên. Muốn mở tay thì gõ `/theo-doi-subagent`.

Chạy được trên terminal, tab Code của Claude Desktop, VS Code và app mobile. Linh vật pixel cần bề mặt vẽ được SVG; terminal chỉ hiện một ô màu.

## Cài đặt

Gõ trong ô nhập của một phiên Claude Code chạy trên terminal:

```
/plugin install theo-doi-subagent --marketplace dungartoriaaa/theo-doi-subagent
```

Trả lời `y` để thêm marketplace, rồi chọn phạm vi (user là phạm vi đầu tiên). Hoặc cài từ shell:

```
claude plugin install theo-doi-subagent --marketplace dungartoriaaa/theo-doi-subagent
```

Trong app Claude Desktop (nơi `/plugin` không chạy): bấm dấu + cạnh ô nhập, chọn Plugins, rồi Add marketplace với `dungartoriaaa/theo-doi-subagent`, sau đó Add plugin.

Cần Claude Code từ bản 2.1.335 trở lên.

## Giấy phép

MIT. Xem file [LICENSE](LICENSE).
