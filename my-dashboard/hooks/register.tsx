import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Feed, Item, Todo } from '../types'

const PANE = 'my-dashboard'
const TITLE = 'my-dashboard'
const STORE_KEY = 'todos'

const todos = atom({ plugin: 'my-dashboard', key: 'todos' } as const, [], { shape: 'todos-1' })
const emails = atom({ plugin: 'my-dashboard', key: 'emails' } as const, { items: [], note: 'Loading…' }, { shape: 'feed-1' })
const meetings = atom({ plugin: 'my-dashboard', key: 'meetings' } as const, { items: [], note: 'Loading…' }, { shape: 'feed-1' })

const CALENDAR_SERVERS = ['Google Calendar', 'claude.ai Google Calendar', 'Google_Calendar']
const GMAIL_SERVERS = ['Gmail', 'claude.ai Gmail', 'Google Gmail']

// Calls the first server name that answers; throws when none does.
async function callAny($: EngineInterface, servers: string[], tool: string, args: Record<string, unknown>) {
  let lastError: unknown = new Error('not connected')
  for (const server of servers) {
    try {
      const result = await $.mcp.call(server, tool, args)
      if (!result.isError) return result
      lastError = new Error('tool error')
    } catch (error) {
      lastError = error
    }
  }
  throw lastError
}

function textOf(result: { content: Array<{ type: string; text?: string }> }): string {
  return result.content.map(block => (block.type === 'text' ? block.text ?? '' : '')).join('\n')
}

function parseJson(text: string): any {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}

function localIso(ms: number) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`
}

function timeOf(value: unknown): string {
  if (typeof value !== 'string') return ''
  const match = value.match(/T(\d{2}):(\d{2})/)
  return match ? `${match[1]}:${match[2]}` : 'all day'
}

async function loadMeetings($: EngineInterface): Promise<Feed> {
  const now = await $.clock.now()
  const end = new Date(now)
  end.setHours(23, 59, 0, 0)
  try {
    const result = await callAny($, CALENDAR_SERVERS, 'list_events', {
      startTime: localIso(now),
      endTime: localIso(end.getTime()),
      orderBy: 'startTime',
      pageSize: 10,
    })
    const data = parseJson(textOf(result))
    const events: any[] = data?.events ?? data?.items ?? (Array.isArray(data) ? data : [])
    const items: Item[] = events.slice(0, 6).map(ev => ({
      title: String(ev.summary ?? ev.title ?? '(no title)'),
      detail: timeOf(ev.start?.dateTime ?? ev.start?.date ?? ev.startTime ?? ev.start),
    }))
    return { items, note: items.length === 0 ? 'No more meetings today' : undefined }
  } catch {
    return { items: [], note: 'Google Calendar not connected' }
  }
}

async function loadEmails($: EngineInterface): Promise<Feed> {
  try {
    const result = await callAny($, GMAIL_SERVERS, 'search_threads', {
      query: 'in:inbox is:unread',
      pageSize: 5,
    })
    const text = textOf(result)
    const data = parseJson(text)
    const threads: any[] = data?.threads ?? data?.messages ?? (Array.isArray(data) ? data : [])
    let items: Item[] = threads.slice(0, 5).map(t => {
      const msg = t.messages?.[0] ?? t
      return {
        title: String(msg.subject ?? t.subject ?? t.snippet ?? '(no subject)'),
        detail: msg.from ?? t.from ? String(msg.from ?? t.from).replace(/<.*>/, '').trim() : undefined,
      }
    })
    if (items.length === 0 && !data && text.trim()) {
      items = text.split('\n').filter(Boolean).slice(0, 5).map(line => ({ title: line.slice(0, 60) }))
    }
    return { items, note: items.length === 0 ? 'Inbox zero 🎉' : undefined }
  } catch {
    return { items: [], note: 'Gmail not connected' }
  }
}

async function refresh($: EngineInterface) {
  const [mail, cal] = await Promise.all([loadEmails($), loadMeetings($)])
  await update($, emails, () => mail)
  await update($, meetings, () => cal)
}

async function saveTodos($: EngineInterface, list: Todo[]) {
  await update($, todos, () => list)
  await $.store.set(STORE_KEY, list)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'my-dashboard',
      description: 'Open my-dashboard and refresh it',
    })
    await $.command.register({
      name: 'todo',
      description: 'Add a to-do: /todo <text> · /todo done <n> · /todo clear',
    })
    const stored = (await $.store.get(STORE_KEY)) as Todo[] | undefined
    if (Array.isArray(stored)) await update($, todos, () => stored)

    void $.ui.open({ id: PANE, title: TITLE })
    void refresh($)
    $.clock.every(5 * 60 * 1000, () => refresh($))

    return next(e)
  })

  on('command.run', { command: 'my-dashboard' }, async ($, e) => {
    await $.ui.open({ id: PANE, title: TITLE })
    await refresh($)
    return { text: 'Dashboard refreshed.' }
  })

  on('command.run', { command: 'todo' }, async ($, e) => {
    const args = String((e as { args?: string }).args ?? '').trim()
    const list = await read($, todos)
    if (args === '') return { text: 'Usage: /todo <text> · /todo done <n> · /todo clear' }
    if (args === 'clear') {
      await saveTodos($, list.filter(t => !t.isDone))
      return { text: 'Cleared finished to-dos.' }
    }
    const done = args.match(/^done\s+(\d+)$/)
    if (done) {
      const index = Number(done[1]) - 1
      await saveTodos($, list.map((t, i) => (i === index ? { ...t, isDone: !t.isDone } : t)))
      return { text: `Toggled to-do ${index + 1}.` }
    }
    const todo: Todo = { id: `${await $.clock.now()}`, text: args, isDone: false }
    await saveTodos($, [...list, todo])
    return { text: `Added: ${args}` }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const list = await read($, todos)
    const mail = await read($, emails)
    const cal = await read($, meetings)

    const card = (key: string, title: string, body: JSX.Element) => (
      <Box key={key} flexDirection="column" borderStyle="round" borderColor="green" paddingX={1} marginBottom={1}>
        <Text bold>{title}</Text>
        {body}
      </Box>
    )

    const feed = (f: Feed, bullet: string) => (
      <Box flexDirection="column">
        {f.note && <Text dimColor>{f.note}</Text>}
        {f.items.map(item => (
          <Text>
            {bullet} {item.detail ? `${item.detail} · ` : ''}
            {item.title}
          </Text>
        ))}
      </Box>
    )

    return (
      <Box flexDirection="column">
        {card(
          'todo',
          '✅ TO-DO',
          <Box flexDirection="column">
            {list.length === 0 && <Text dimColor>Nothing yet. Add one with /todo &lt;text&gt;</Text>}
            {list.map(t => (
              <Button
                key={`todo-${t.id}`}
                label={`${t.isDone ? '☑' : '☐'} ${t.text}`}
                onPress={async () =>
                  saveTodos($, (await read($, todos)).map(o => (o.id === t.id ? { ...o, isDone: !o.isDone } : o)))
                }
              />
            ))}
          </Box>,
        )}
        {card('mail', '✉️  EMAILS TO ANSWER', feed(mail, '•'))}
        {card('cal', '📅 MEETINGS', feed(cal, ''))}
        <Button key="refresh" label="↻ Refresh" onPress={() => refresh($)} />
      </Box>
    )
  })
}
