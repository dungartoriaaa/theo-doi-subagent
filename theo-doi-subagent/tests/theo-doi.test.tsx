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

test('chưa có việc nền thì pane báo trống', async ($, on) => {
  on('agent.list', () => ({ value: [] }))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('Chưa có subagent hay lệnh nền nào trong phiên này.')
  await ui.unmount()
})

const THONG_BAO = `<task-notification>
<task-id>b1</task-id>
<tool-use-id>toolu_1</tool-use-id>
<status>completed</status>
<summary>Background command "Chạy build" completed (exit code 0)</summary>
</task-notification>
<task-notification>
<task-id>b2</task-id>
<status>completed</status>
<summary>Background command "Chạy test" completed (exit code 1)</summary>
</task-notification>`

test('lệnh shell chạy nền hiện trong pane, xong thì đổi trạng thái', async ($, on) => {
  const dongHo = mock.clock(on, { now: 1_000 })
  on('agent.list', () => ({ value: [] }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  let soLan = 0
  on('tool.call', () => {
    soLan += 1
    return {
      result: {
        stdout: '',
        stderr: '',
        interrupted: false,
        backgroundTaskId: `b${soLan}`,
      },
    }
  })
  on('prompt.submit', (_, e) => ({ text: e.text }))

  await $.tool.call({ tool: 'Bash', command: 'npm run build', description: 'Chạy build', run_in_background: true })
  await $.tool.call({ tool: 'Bash', command: 'npm test', description: 'Chạy test', run_in_background: true })
  await dongHo.advance(65_000)

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /Chạy build/ }))?.text).toBe('Chạy build')
    expect((await ui.find({ type: 'Text', text: /npm run build/ }))?.text).toBe('$ npm run build')
    expect((await ui.find({ type: 'Text', text: /Đang chạy · 2/ }))?.text).toBeTruthy()
    await ui.unmount()
  }

  await $.prompt.submit({ text: THONG_BAO, wait: false, origin: { kind: 'task-notification' } })
  await dongHo.settle()

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /Đã xong · 2/ }))?.text).toBeTruthy()
  expect((await ui.find({ type: 'Text', text: /mã thoát 1/ }))?.text).toContain('Lỗi')
  expect((await ui.find({ type: 'Text', text: /mã thoát 0/ }))?.text).toContain('Hoàn tất')
  await ui.unmount()
})

test('band đếm lệnh nền đang chạy', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  on('agent.list', () => ({ value: [] }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('tool.call', () => ({
    result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'b9' },
  }))

  await $.tool.call({ tool: 'Bash', command: 'sleep 60', run_in_background: true })

  const ui = await $.ui.mount({
    plugin: 'theo-doi-subagent',
    surface: 'desktop',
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
  expect((await ui.find({ type: 'Text', text: /Lệnh nền:/ }))?.text).toBe('Lệnh nền: 0/1 xong')
  await ui.unmount()
})
