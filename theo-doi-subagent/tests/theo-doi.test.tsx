import { expect, mock, test } from 'claude-code/testing'
import type { AgentInfo, AgentStatus } from 'claude-code'

const PANE = {
  plugin: 'theo-doi-subagent',
  component: 'Pane',
  requestId: 'theo-doi-subagent',
  props: {
    title: 'Subagent',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const taoAgent = (
  id: string,
  description: string,
  status: AgentStatus,
  usd: number,
): AgentInfo => ({
  id,
  description,
  type: 'general-purpose',
  status,
  kind: 'local_agent' as const,
  taskStatus: status === 'running' ? 'running' : 'completed',
  label: description,
  startTime: 1_000,
  cwd: '/',
  model: 'claude-opus-5-5',
  effort: 'medium',
  contextWindowSize: 1_000_000,
  tokenCount: 120_000,
  tokenSamples: [],
  usage: [
    {
      model: 'claude-opus-5-5',
      input_tokens: 100_000,
      output_tokens: 20_000,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
    },
  ],
  cost: { usd },
  hasRow: true,
})

test('pane hiện thẻ subagent trên mọi bề mặt', async ($, on) => {
  const dongHo = mock.clock(on, { now: 1_000 })
  let danhSach = [
    taoAgent('a1', 'Nghiên cứu đối thủ', 'running', 1.24),
    taoAgent('a2', 'Kịch bản TikTok', 'completed', 0.52),
  ]
  on('agent.list', () => ({ value: danhSach }))
  on('command.register', () => ({ value: { command: 'theo-doi-subagent' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await dongHo.advance(171_000)

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /Nghiên cứu đối thủ/ }))?.text).toBe(
      'Nghiên cứu đối thủ',
    )
    expect((await ui.find({ type: 'Text', text: /Đang chạy · 1/ }))?.text).toBeTruthy()
    expect((await ui.find({ type: 'Text', text: /Đã xong · 1/ }))?.text).toBeTruthy()
    expect((await ui.find({ type: 'Text', text: /medium · Opus 5\.5/ }))?.text).toBe(
      'medium · Opus 5.5 · general-purpose',
    )
    expect((await ui.find({ type: 'Text', text: /ctx 12%/ }))?.text).toContain('$1.24')
    await ui.unmount()
  }

  // Engine bỏ task đã xong: thẻ vẫn còn, và subagent đang chạy xong thì chuyển nhóm.
  danhSach = [taoAgent('a1', 'Nghiên cứu đối thủ', 'completed', 1.3)]
  await dongHo.advance(2_000)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /Đã xong · 2/ }))?.text).toBeTruthy()
  await ui.unmount()
})

test('band trên ô nhập đếm tiến độ đợt đang chạy', async ($, on) => {
  const dongHo = mock.clock(on, { now: 1_000 })
  on('agent.list', () => ({
    value: [
      taoAgent('a1', 'Nghiên cứu đối thủ', 'running', 1),
      taoAgent('a2', 'Kịch bản TikTok', 'completed', 0.5),
    ],
  }))
  on('command.register', () => ({ value: { command: 'theo-doi-subagent' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await dongHo.advance(2_000)

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'theo-doi-subagent',
      surface,
      component: 'AbovePrompt',
      props: {
        hasSurvey: false,
        isCollapsed: false,
        isWorking: true,
        maxRows: 3,
        bodyColumns: 80,
        scroll: { offset: 0, bodyRows: 3 },
        view: {},
      },
    })
    expect((await ui.find({ type: 'Text', text: /Subagent:/ }))?.text).toBe(
      'Subagent: 1/2 xong · ≈$1.50',
    )
    await ui.unmount()
  }
})

test('chưa có subagent thì pane báo trống', async ($, on) => {
  on('agent.list', () => ({ value: [] }))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('Chưa có subagent nào trong phiên này.')
  await ui.unmount()
})
