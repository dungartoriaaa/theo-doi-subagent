import { atom, read, update } from 'claude-code'
import type { AgentInfo, AgentStatus, EngineInterface, Register } from 'claude-code'

import type { BanChup, TheSubagent } from '../types'

const PANE = 'theo-doi-subagent'
const TIEU_DE = 'Subagent'
const CHU_KY_MS = 2000

// Đổi tag khi cấu trúc BanChup đổi: giá trị bản cũ lưu (sống qua reload) sẽ bị bỏ.
const banChup = atom(
  { plugin: 'theo-doi-subagent', key: 'banChup' } as const,
  { danhSach: [], capNhatLuc: 0 } as BanChup,
  { shape: 'ban-chup-1' },
)

// ---------- Dữ liệu ----------

const laDangChay = (s: AgentStatus) =>
  s === 'pending' || s === 'running' || s === 'waiting'

const tongTokens = (a: AgentInfo) =>
  (a.usage ?? []).reduce(
    (n, u) =>
      n +
      u.input_tokens +
      u.output_tokens +
      u.cache_read_input_tokens +
      u.cache_creation_input_tokens,
    0,
  )

const chuyenThe = (
  a: AgentInfo,
  truoc: TheSubagent | undefined,
  bayGio: number,
): TheSubagent => ({
  id: a.id,
  moTa: a.description || a.name || a.type,
  loai: a.type,
  trangThai: a.status,
  nhan: a.label,
  model: a.model,
  effort: a.effort === undefined ? undefined : String(a.effort),
  ctxPhanTram:
    a.contextWindowSize && a.tokenCount
      ? Math.round((100 * a.tokenCount) / a.contextWindowSize)
      : undefined,
  usd: a.cost?.usd,
  tokens: tongTokens(a),
  batDau: a.startTime,
  ketThuc: laDangChay(a.status) ? undefined : (truoc?.ketThuc ?? bayGio),
})

let dangLam = false

async function lamMoi($: EngineInterface) {
  if (dangLam) return
  dangLam = true
  try {
    const ds = await $.agent.list()
    const bayGio = await $.clock.now()
    const cu = await read($, banChup)
    const theoId = new Map(cu.danhSach.map(t => [t.id, t]))
    const conTrongDs = new Set<string>()
    let coDoi = false

    for (const a of ds) {
      conTrongDs.add(a.id)
      const truoc = theoId.get(a.id)
      const moi = chuyenThe(a, truoc, bayGio)
      if (!truoc || JSON.stringify(truoc) !== JSON.stringify(moi)) coDoi = true
      theoId.set(a.id, moi)
    }

    // Engine bỏ task của subagent một lúc sau khi xong: giữ thẻ lại, coi như đã xong.
    for (const [id, t] of theoId) {
      if (!conTrongDs.has(id) && laDangChay(t.trangThai)) {
        theoId.set(id, { ...t, trangThai: 'completed', ketThuc: bayGio })
        coDoi = true
      }
    }

    const danhSach = [...theoId.values()]
      .sort((x, y) => x.batDau - y.batDau)
      .slice(-60)
    const conChay = danhSach.some(t => laDangChay(t.trangThai))

    // Đang có subagent chạy thì cập nhật mỗi nhịp để đồng hồ chạy; rảnh thì chỉ khi có đổi.
    if (!coDoi && !conChay) return
    await update($, banChup, () => ({ danhSach, capNhatLuc: bayGio }))

    if (cu.danhSach.length === 0 && danhSach.length > 0) {
      void $.ui.open({ id: PANE, title: TIEU_DE })
    }
  } finally {
    dangLam = false
  }
}

// ---------- Định dạng ----------

const tenModel = (id?: string) => {
  if (!id) return '?'
  const [, ten, chinh, phu] = /claude-([a-z]+)-(\d+)-(\d+)/.exec(id) ?? []
  if (!ten || !chinh || !phu) return id
  return `${ten.charAt(0).toUpperCase()}${ten.slice(1)} ${chinh}.${phu}`
}

const dongHo = (ms: number) => {
  const giay = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(giay / 60)}:${String(giay % 60).padStart(2, '0')}`
}

const gonSo = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n)

const tien = (usd?: number) => (usd === undefined ? '—' : `$${usd.toFixed(2)}`)

const NHAN_TRANG_THAI: Record<AgentStatus, string> = {
  pending: 'Đang chờ',
  running: 'Đang chạy',
  waiting: 'Chờ duyệt',
  idle: 'Rảnh',
  completed: 'Hoàn tất',
  failed: 'Lỗi',
  killed: 'Đã dừng',
}

const MAU_TRANG_THAI: Partial<Record<AgentStatus, string>> = {
  completed: '#3FA66B',
  failed: '#D9534F',
  killed: '#9A9A9A',
  waiting: '#E0A030',
}

// ---------- Linh vật pixel ----------

// Màu thân theo loại subagent (giữ nguyên để nhìn là biết loại).
const MAU_THAN: Record<string, string> = {
  'general-purpose': '#E8857A',
  Explore: '#6FB7E0',
  Plan: '#9B8BE0',
  'web-fetch': '#6CC59A',
  'claude-code-guide': '#E0B35A',
  fork: '#D98BC4',
}
const BANG_MAU_PHU = ['#E8857A', '#6FB7E0', '#9B8BE0', '#6CC59A', '#E0B35A', '#D98BC4']

const bam = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
const mauThan = (loai: string): string =>
  MAU_THAN[loai] ?? BANG_MAU_PHU[bam(loai) % BANG_MAU_PHU.length] ?? '#E8857A'

// Đạo cụ (mũ) theo việc subagent làm, đoán từ mô tả.
type DaoCu = 'vuongMien' | 'muThamTu' | 'muBaoHo' | 'muNoi' | 'muLuoiTrai'
const NHOM_DAO_CU: [DaoCu, RegExp][] = [
  ['vuongMien', /kế hoạch|tổng hợp|gộp|plan|summar|merge|review|soát/i],
  ['muThamTu', /nghiên cứu|tìm|khảo sát|đọc|tra|research|search|explore|fetch|find|investigat/i],
  ['muBaoHo', /sửa|code|dựng|build|fix|implement|refactor|test|kiểm/i],
  ['muNoi', /viết|kịch bản|bài|nội dung|menu|thiết kế|write|draft|content|design/i],
]
const daoCuCho = (moTa: string): DaoCu =>
  NHOM_DAO_CU.find(([, re]) => re.test(moTa))?.[0] ?? 'muLuoiTrai'

// Mỗi chuỗi 12 ký tự. Y vàng, R đỏ, D nâu, K nâu sẫm, U xanh dương, '.' trống.
const MU: Record<DaoCu, string[]> = {
  vuongMien: ['............', '..Y..YY..Y..', '..YY.YY.YY..', '..YRYYYYRY..'],
  muThamTu: ['............', '....DDDD....', '...DDDDDD...', '.DDKKKKKKDD.'],
  muBaoHo: ['............', '....YYYY....', '..YYYYYYYY..', '.YYYYYYYYYY.'],
  muNoi: ['............', '.......R....', '...RRRRRR...', '..RRRRRRRR..'],
  muLuoiTrai: ['............', '............', '...UUUUUU...', '..UUUUUUUUUU'],
}
// X thân, W lòng trắng mắt, B con ngươi, S khăn quàng.
const THAN = [
  '....XXXX....',
  '..XXXXXXXX..',
  '.XXXXXXXXXX.',
  '.XXWBXXWBXX.',
  'XXXXXXXXXXXX',
  'XXXXXXXXXXXX',
  '.SSSSSSSSSS.',
  '.XXXXXXXXXX.',
  '..X.X..X.X..',
  '..X.X..X.X..',
]
// Hai subagent trùng loại + trùng mũ thì khác nhau ở màu khăn.
const MAU_KHAN = ['', '#F4F4F4', '#2F6FDE', '#F2C230', '#2E9E5B', '#C2410C', '#7C3AED', '#111111']

const PHU_MAU: Record<string, string> = {
  Y: '#F2C230',
  R: '#D9343A',
  D: '#8A5A2B',
  K: '#4A2F17',
  U: '#2F6FDE',
  W: '#FFFFFF',
  B: '#1E1E1E',
}

const svgLinhVat = (than: string, mu: DaoCu, khan: string) => {
  const luoi = [...MU[mu], ...THAN]
  let rects = ''
  luoi.forEach((dong, y) =>
    [...dong].forEach((c, x) => {
      const mau =
        c === 'X' ? than : c === 'S' ? khan || than : PHU_MAU[c]
      if (mau) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${mau}"/>`
    }),
  )
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 14" shape-rendering="crispEdges">${rects}</svg>`
}

type Hinh = { mau: string; mu: DaoCu; khan: string }

// Gán hình cho cả danh sách theo thứ tự chạy, để không hai thẻ nào giống hệt nhau.
const ganHinh = (ds: TheSubagent[]) => {
  const daDung = new Map<string, number>()
  const ketQua = new Map<string, Hinh>()
  for (const t of ds) {
    const mau = mauThan(t.loai)
    const mu = daoCuCho(t.moTa)
    const khoa = `${mau}|${mu}`
    const lan = daDung.get(khoa) ?? 0
    daDung.set(khoa, lan + 1)
    ketQua.set(t.id, { mau, mu, khan: MAU_KHAN[lan % MAU_KHAN.length] ?? '' })
  }
  return ketQua
}

// ---------- Hooks ----------

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'theo-doi-subagent',
      description: 'Mở pane theo dõi subagent',
    })
    $.clock.every(CHU_KY_MS, () => void lamMoi($))
    void lamMoi($)

    return next(e)
  })

  on('command.run', { command: 'theo-doi-subagent' }, async $ => {
    await $.ui.open({ id: PANE, title: TIEU_DE })

    return { text: 'Đã mở pane Subagent.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const bang = $.ui.resolve(e)
    const { Box, Text, Button, Progress } = bang
    const Svg = 'Svg' in bang ? bang.Svg : undefined
    const { danhSach, capNhatLuc } = await read($, banChup)

    if (danhSach.length === 0) {
      return (
        <Box flexDirection="column" padding={1}>
          <Text dimColor>Chưa có subagent nào trong phiên này.</Text>
        </Box>
      )
    }

    const hinh = ganHinh(danhSach)
    const tongUsd = danhSach.reduce((n, t) => n + (t.usd ?? 0), 0)
    const tongTok = danhSach.reduce((n, t) => n + t.tokens, 0)
    const batDauSom = Math.min(...danhSach.map(t => t.batDau))
    const ketThucMuon = Math.max(...danhSach.map(t => t.ketThuc ?? capNhatLuc))
    const dangChay = danhSach.filter(t => laDangChay(t.trangThai))
    const daXong = danhSach.filter(t => !laDangChay(t.trangThai))

    const oSo = (nhan: string, giaTri: string) => (
      <Box flexDirection="column" borderStyle="round" paddingX={1} flexGrow={1}>
        <Text dimColor size="caption">{nhan}</Text>
        <Text bold tabular>{giaTri}</Text>
      </Box>
    )

    const the = (t: TheSubagent) => {
      const hinhThe = hinh.get(t.id)!
      const chay = laDangChay(t.trangThai)
      const thoiGian = dongHo((t.ketThuc ?? capNhatLuc) - t.batDau)
      const chiTiet = [
        NHAN_TRANG_THAI[t.trangThai],
        t.ctxPhanTram === undefined ? undefined : `ctx ${t.ctxPhanTram}%`,
        t.tokens ? gonSo(t.tokens) : undefined,
        tien(t.usd),
        thoiGian,
      ]
        .filter(Boolean)
        .join(' · ')

      return (
        <Box key={t.id} flexDirection="row" gap={1} paddingY={1}>
          {Svg ? (
            <Svg
              source={svgLinhVat(hinhThe.mau, hinhThe.mu, hinhThe.khan)}
              alt={`Linh vật ${t.loai}`}
              width={30}
              height={35}
            />
          ) : (
            <Text color={hinhThe.mau}>■</Text>
          )}
          <Box flexDirection="column" flexGrow={1} flexShrink={1}>
            <Box flexDirection="row" justifyContent="space-between">
              <Text bold wrap="truncate">{t.moTa}</Text>
              <Text color={MAU_TRANG_THAI[t.trangThai]}>
                {chay ? '…' : t.trangThai === 'completed' ? '✓' : '✗'}
              </Text>
            </Box>
            <Text dimColor wrap="truncate">
              {[t.effort, tenModel(t.model), t.loai].filter(Boolean).join(' · ')}
            </Text>
            <Text dimColor wrap="truncate" tabular>{chiTiet}</Text>
            {chay && t.nhan && t.nhan !== t.moTa ? (
              <Text dimColor italic maxLines={2}>{t.nhan}</Text>
            ) : null}
            <Progress
              label={`${t.moTa}: ${NHAN_TRANG_THAI[t.trangThai]}`}
              value={chay ? undefined : 1}
              valueText={chay ? 'Đang chạy' : NHAN_TRANG_THAI[t.trangThai]}
              color={chay ? undefined : MAU_TRANG_THAI[t.trangThai]}
            />
          </Box>
        </Box>
      )
    }

    return (
      <Box flexDirection="column" paddingX={1}>
        <Box flexDirection="row" gap={1} flexWrap="wrap">
          {oSo('Chi phí', `≈${tien(tongUsd)}`)}
          {oSo('Tokens', gonSo(tongTok))}
          {oSo('Thời gian', dongHo(ketThucMuon - batDauSom))}
        </Box>
        {dangChay.length > 0 && (
          <Box flexDirection="column" marginTop={1}>
            <Text bold>Đang chạy · {dangChay.length}</Text>
            {dangChay.map(the)}
          </Box>
        )}
        {daXong.length > 0 && (
          <Box flexDirection="column" marginTop={1}>
            <Text bold>Đã xong · {daXong.length}</Text>
            {daXong.map(the)}
          </Box>
        )}
        <Box marginTop={1}>
          <Button
            key="xoa"
            label="Xoá danh sách"
            variant="secondary"
            onPress={() => update($, banChup, () => ({ danhSach: [], capNhatLuc: 0 }))}
          />
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const { danhSach } = await read($, banChup)
    const dangChay = danhSach.filter(t => laDangChay(t.trangThai))
    if (e.props.hasSurvey || dangChay.length === 0) return next(e)

    // Đợt hiện tại: các subagent bắt đầu từ lúc con đầu tiên đang chạy khởi động.
    const moc = Math.min(...dangChay.map(t => t.batDau))
    const dot = danhSach.filter(t => t.batDau >= moc)
    const xong = dot.filter(t => !laDangChay(t.trangThai)).length
    const usd = dot.reduce((n, t) => n + (t.usd ?? 0), 0)

    const { Box, Text, Button } = $.ui.resolve(e)

    return (
      <Box flexDirection="row" gap={1}>
        <Text>
          Subagent: {xong}/{dot.length} xong · ≈{tien(usd)}
        </Text>
        <Button
          key="mo-pane"
          label="Mở pane"
          plain
          onPress={() => $.ui.open({ id: PANE, title: TIEU_DE })}
        />
      </Box>
    )
  })
}
