/** Một subagent như pane giữ nó: bản chụp từ `$.agent.list()`, giữ lại cả khi engine đã bỏ. */
export type TheSubagent = {
  id: string
  moTa: string
  loai: string
  trangThai: 'pending' | 'running' | 'waiting' | 'idle' | 'completed' | 'failed' | 'killed'
  nhan: string
  model?: string
  effort?: string
  ctxPhanTram?: number
  usd?: number
  tokens: number
  batDau: number
  ketThuc?: number
}

export type BanChup = { danhSach: TheSubagent[]; capNhatLuc: number }

/** Một lệnh shell chạy nền của vòng chính: bắt từ kết quả Bash, xong khi có task-notification. */
export type LenhNen = {
  id: string
  toolUseId: string
  moTa: string
  lenh: string
  trangThai: 'running' | 'completed' | 'failed' | 'killed'
  batDau: number
  ketThuc?: number
  maThoat?: number
}

declare module 'claude-code' {
  interface PluginState {
    'theo-doi-subagent': { banChup: Shaped<BanChup>; lenhNen: Shaped<LenhNen[]> }
  }
}
