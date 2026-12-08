import { atom, read, update } from 'claude-code'
import type { AgentInfo, AgentStatus, EngineInterface, Register } from 'claude-code'

import type { BanChup, LenhNen, TheSubagent } from '../types'

const PANE = 'theo-doi-subagent'
const TIEU_DE = 'Subagent'
const CHU_KY_MS = 2000

// Đổi tag khi cấu trúc đổi: giá trị bản cũ lưu (sống qua reload) sẽ bị bỏ.
const banChup = atom(
  { plugin: 'theo-doi-subagent', key: 'banChup' } as const,
  { danhSach: [], capNhatLuc: 0 } as BanChup,
  { shape: 'ban-chup-1' },
)
const lenhNen = atom(
  { plugin: 'theo-doi-subagent', key: 'lenhNen' } as const,
  [] as LenhNen[],
  { shape: 'lenh-nen-1' },
)

const moPane = ($: EngineInterface) => $.ui.open({ id: PANE, title: TIEU_DE })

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
    const lenh = await read($, lenhNen)
    const conChay =
      danhSach.some(t => laDangChay(t.trangThai)) ||
      lenh.some(l => l.trangThai === 'running')

    // Đang có việc chạy thì cập nhật mỗi nhịp để đồng hồ chạy; rảnh thì chỉ khi có đổi.
    if (!coDoi && !conChay) return
    await update($, banChup, () => ({ danhSach, capNhatLuc: bayGio }))

    if (cu.danhSach.length === 0 && danhSach.length > 0 && lenh.length === 0) {
      void moPane($)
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

// ---------- Lệnh shell chạy nền ----------

type ThongBao = { id?: string; toolUseId?: string; trangThai: LenhNen['trangThai']; maThoat?: number }

const the_ = (khoi: string, ten: string) =>
  new RegExp(`<${ten}>([\\s\\S]*?)</${ten}>`).exec(khoi)?.[1]?.trim()

// Một prompt task-notification có thể gom nhiều khối <task-notification>.
const docThongBao = (text: string): ThongBao[] =>
  [...text.matchAll(/<task-notification>([\s\S]*?)<\/task-notification>/g)].map(([, khoi = '']) => {
    const trangThaiGoc = the_(khoi, 'status') ?? ''
    const maThoatChu = /exit code (-?\d+)/i.exec(the_(khoi, 'summary') ?? '')?.[1]
    const maThoat = maThoatChu === undefined ? undefined : Number(maThoatChu)
    const trangThai: LenhNen['trangThai'] =
      trangThaiGoc === 'killed'
        ? 'killed'
        : trangThaiGoc === 'failed' || (maThoat !== undefined && maThoat !== 0)
          ? 'failed'
          : 'completed'
    return { id: the_(khoi, 'task-id'), toolUseId: the_(khoi, 'tool-use-id'), trangThai, maThoat }
  })

const NHAN_LENH: Record<LenhNen['trangThai'], string> = {
  running: 'Đang chạy',
  completed: 'Hoàn tất',
  failed: 'Lỗi',
  killed: 'Đã dừng',
}

// Biểu tượng cửa sổ terminal pixel, cùng cỡ lưới với linh vật.
const SVG_TERMINAL = (() => {
  const luoi = [
    '............',
    '............',
    '............',
    '............',
    'KKKKKKKKKKKK',
    'KRYGKKKKKKKK',
    'KKKKKKKKKKKK',
    'KNNNNNNNNNNK',
    'KNGNNNNNNNNK',
    'KNNGNNNNNNNK',
    'KNGNNGGGNNNK',
    'KNNNNNNNNNNK',
    'KKKKKKKKKKKK',
    '............',
  ]
  const mau: Record<string, string> = { K: '#3A3F4B', N: '#1B1E24', R: '#E5534B', Y: '#E0B35A', G: '#57C785' }
  let rects = ''
  luoi.forEach((dong, y) =>
    [...dong].forEach((c, x) => {
      if (mau[c]) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${mau[c]}"/>`
    }),
  )
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 14" shape-rendering="crispEdges">${rects}</svg>`
})()

// ---------- Hooks ----------

async function ghiNhanThongBao($: EngineInterface, text: string) {
  const thongBao = docThongBao(text)
  if (thongBao.length === 0) return
  const bayGio = await $.clock.now()
  await update($, lenhNen, ds =>
    ds.map(l => {
      const tb = thongBao.find(t => t.id === l.id || (t.toolUseId && t.toolUseId === l.toolUseId))
      return tb && l.trangThai === 'running'
        ? { ...l, trangThai: tb.trangThai, ketThuc: bayGio, maThoat: tb.maThoat }
        : l
    }),
  )
}

type Muc = { kieu: 'agent'; t: TheSubagent } | { kieu: 'lenh'; l: LenhNen }

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'theo-doi-subagent',
      description: 'Mở pane theo dõi subagent và lệnh shell chạy nền',
    })
    $.clock.every(CHU_KY_MS, () => void lamMoi($))
    void lamMoi($)

    return next(e)
  })

  on('command.run', { command: 'theo-doi-subagent' }, async $ => {
    await moPane($)

    return { text: 'Đã mở pane Subagent.' }
  })

  // Lệnh Bash của vòng chính được đưa xuống nền (run_in_background hoặc Ctrl+B).
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const ran = await next(e)
    try {
      if (e.tool !== 'Bash' || e.agentId || ran.deny !== undefined || ran.isError) return ran
      const id = (ran.result as { backgroundTaskId?: string } | undefined)?.backgroundTaskId
      if (!id) return ran

      const bayGio = await $.clock.now()
      const lenh = e.command.trim()
      const moi: LenhNen = {
        id,
        toolUseId: e.tool_use_id,
        moTa: e.description?.trim() || (lenh.length > 60 ? `${lenh.slice(0, 57)}…` : lenh),
        lenh,
        trangThai: 'running',
        batDau: bayGio,
      }
      const truoc = await read($, lenhNen)
      await update($, lenhNen, ds => [...ds.filter(l => l.id !== id), moi].slice(-60))

      const { danhSach } = await read($, banChup)
      if (truoc.length === 0 && danhSach.length === 0) void moPane($)
      void lamMoi($)
    } catch {
      // Theo dõi hỏng thì bỏ qua, không đụng tới kết quả của lệnh.
    }

    return ran
  })

  // Lệnh nền xong: engine gửi một prompt task-notification cho vòng chính.
  on('prompt.submit', async ($, e, next) => {
    if (e.origin?.kind === 'task-notification' || e.text.includes('<task-notification>')) {
      try {
        await ghiNhanThongBao($, e.text)
      } catch {
        // Bỏ qua: không chặn thông báo đi tiếp.
      }
    }

    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const bang = $.ui.resolve(e)
    const { Box, Text, Button, Progress } = bang
    const Svg = 'Svg' in bang ? bang.Svg : undefined
    const { danhSach, capNhatLuc } = await read($, banChup)
    const lenh = await read($, lenhNen)

    if (danhSach.length === 0 && lenh.length === 0) {
      return (
        <Box flexDirection="column" padding={1}>
          <Text dimColor>Chưa có subagent hay lệnh nền nào trong phiên này.</Text>
        </Box>
      )
    }

    const hinh = ganHinh(danhSach)
    const tongUsd = danhSach.reduce((n, t) => n + (t.usd ?? 0), 0)
    const tongTok = danhSach.reduce((n, t) => n + t.tokens, 0)
    const moc = [...danhSach.map(t => t.batDau), ...lenh.map(l => l.batDau)]
    const hetMoc = [
      ...danhSach.map(t => t.ketThuc ?? capNhatLuc),
      ...lenh.map(l => l.ketThuc ?? capNhatLuc),
    ]
    const tongThoiGian = Math.max(...hetMoc) - Math.min(...moc)
    const lenhXong = lenh.filter(l => l.trangThai !== 'running').length

    const muc: Muc[] = [
      ...danhSach.map(t => ({ kieu: 'agent' as const, t })),
      ...lenh.map(l => ({ kieu: 'lenh' as const, l })),
    ].sort((x, y) =>
      (x.kieu === 'agent' ? x.t.batDau : x.l.batDau) - (y.kieu === 'agent' ? y.t.batDau : y.l.batDau),
    )
    const laChay = (m: Muc) =>
      m.kieu === 'agent' ? laDangChay(m.t.trangThai) : m.l.trangThai === 'running'
    const dangChay = muc.filter(laChay)
    const daXong = muc.filter(m => !laChay(m))

    const oSo = (nhan: string, giaTri: string) => (
      <Box flexDirection="column" borderStyle="round" paddingX={1} flexGrow={1}>
        <Text dimColor size="caption">{nhan}</Text>
        <Text bold tabular>{giaTri}</Text>
      </Box>
    )

    const dauTrangThai = (chay: boolean, xongTot: boolean) => (chay ? '…' : xongTot ? '✓' : '✗')

    const theAgent = (t: TheSubagent) => {
      const hinhThe = hinh.get(t.id)!
      const chay = laDangChay(t.trangThai)
      const chiTiet = [
        NHAN_TRANG_THAI[t.trangThai],
        t.ctxPhanTram === undefined ? undefined : `ctx ${t.ctxPhanTram}%`,
        t.tokens ? gonSo(t.tokens) : undefined,
        tien(t.usd),
        dongHo((t.ketThuc ?? capNhatLuc) - t.batDau),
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
                {dauTrangThai(chay, t.trangThai === 'completed')}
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

    const theLenh = (l: LenhNen) => {
      const chay = l.trangThai === 'running'
      const chiTiet = [
        NHAN_LENH[l.trangThai],
        l.maThoat === undefined ? undefined : `mã thoát ${l.maThoat}`,
        dongHo((l.ketThuc ?? capNhatLuc) - l.batDau),
      ]
        .filter(Boolean)
        .join(' · ')

      return (
        <Box key={`lenh-${l.id}`} flexDirection="row" gap={1} paddingY={1}>
          {Svg ? (
            <Svg source={SVG_TERMINAL} alt="Lệnh shell chạy nền" width={30} height={35} />
          ) : (
            <Text color="#57C785">▶</Text>
          )}
          <Box flexDirection="column" flexGrow={1} flexShrink={1}>
            <Box flexDirection="row" justifyContent="space-between">
              <Text bold wrap="truncate">{l.moTa}</Text>
              <Text color={MAU_TRANG_THAI[l.trangThai]}>
                {dauTrangThai(chay, l.trangThai === 'completed')}
              </Text>
            </Box>
            <Text dimColor mono wrap="truncate">$ {l.lenh}</Text>
            <Text dimColor wrap="truncate" tabular>{chiTiet}</Text>
            <Progress
              label={`${l.moTa}: ${NHAN_LENH[l.trangThai]}`}
              value={chay ? undefined : 1}
              valueText={NHAN_LENH[l.trangThai]}
              color={chay ? undefined : MAU_TRANG_THAI[l.trangThai]}
            />
          </Box>
        </Box>
      )
    }

    const ve = (m: Muc) => (m.kieu === 'agent' ? theAgent(m.t) : theLenh(m.l))

    return (
      <Box flexDirection="column" paddingX={1}>
        <Box flexDirection="row" gap={1} flexWrap="wrap">
          {danhSach.length > 0 && oSo('Chi phí', `≈${tien(tongUsd)}`)}
          {danhSach.length > 0 && oSo('Tokens', gonSo(tongTok))}
          {lenh.length > 0 && oSo('Lệnh nền', `${lenhXong}/${lenh.length}`)}
          {oSo('Thời gian', dongHo(tongThoiGian))}
        </Box>
        {dangChay.length > 0 && (
          <Box flexDirection="column" marginTop={1}>
            <Text bold>Đang chạy · {dangChay.length}</Text>
            {dangChay.map(ve)}
          </Box>
        )}
        {daXong.length > 0 && (
          <Box flexDirection="column" marginTop={1}>
            <Text bold>Đã xong · {daXong.length}</Text>
            {daXong.map(ve)}
          </Box>
        )}
        <Box marginTop={1}>
          <Button
            key="xoa"
            label="Xoá danh sách"
            variant="secondary"
            onPress={async () => {
              await update($, banChup, () => ({ danhSach: [], capNhatLuc: 0 }))
              await update($, lenhNen, () => [])
            }}
          />
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const { danhSach } = await read($, banChup)
    const lenh = await read($, lenhNen)
    const phan: string[] = []

    // Đợt hiện tại: từ lúc việc đang chạy sớm nhất khởi động.
    const agentChay = danhSach.filter(t => laDangChay(t.trangThai))
    if (agentChay.length > 0) {
      const moc = Math.min(...agentChay.map(t => t.batDau))
      const dot = danhSach.filter(t => t.batDau >= moc)
      const xong = dot.filter(t => !laDangChay(t.trangThai)).length
      const usd = dot.reduce((n, t) => n + (t.usd ?? 0), 0)
      phan.push(`Subagent: ${xong}/${dot.length} xong · ≈${tien(usd)}`)
    }
    const lenhChay = lenh.filter(l => l.trangThai === 'running')
    if (lenhChay.length > 0) {
      const moc = Math.min(...lenhChay.map(l => l.batDau))
      const dot = lenh.filter(l => l.batDau >= moc)
      const xong = dot.filter(l => l.trangThai !== 'running').length
      phan.push(`Lệnh nền: ${xong}/${dot.length} xong`)
    }
    if (phan.length === 0) return next(e)

    const { Box, Text, Button } = $.ui.resolve(e)

    return (
      <Box flexDirection="row" gap={1}>
        <Text>{phan.join('  |  ')}</Text>
        <Button key="mo-pane" label="Mở pane" plain onPress={() => moPane($)} />
      </Box>
    )
  })
}
