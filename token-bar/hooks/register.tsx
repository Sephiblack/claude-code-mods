import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Limit, Usage } from '../types'

const usage = atom({ plugin: 'token-bar', key: 'usage' } as const, null as Usage | null)

const SEGMENTS = 12

const NAMES: Record<string, string> = {
  five_hour: '5-hour',
  seven_day: 'Weekly',
}

const bar = (leftPct: number) => {
  const filled = Math.round((leftPct / 100) * SEGMENTS)
  return '█'.repeat(filled) + '░'.repeat(SEGMENTS - filled)
}

const k = (n: number) => `${Math.round(n / 1000)}k`

const leftOf = (u: Usage) =>
  Math.round((Math.max(0, u.window - u.used) / u.window) * 100)

const short = (leftPct: number) => {
  const filled = Math.round((leftPct / 100) * 6)
  return '█'.repeat(filled) + '░'.repeat(6 - filled)
}

const SHORT_NAMES: Record<string, string> = { five_hour: '5h', seven_day: 'Wk' }

const compact = (u: Usage) =>
  [`Ctx ${leftOf(u)}%`]
    .concat(u.limits.map(l => `${SHORT_NAMES[l.kind] ?? l.kind} ${Math.max(0, Math.round(100 - l.percentUsed))}%`))
    .join(' · ') + ' left'

const until = (iso: string | undefined, now: number) => {
  if (!iso) return ''
  const mins = Math.max(0, Math.round((Date.parse(iso) - now) / 60000))
  const h = Math.floor(mins / 60)
  return h >= 24 ? ` · resets in ${Math.round(h / 24)}d` : ` · resets in ${h}h ${mins % 60}m`
}

export const register: Register = on => {
  // Fires whenever the context fill, a rate-limit window or the cost moves.
  on('session.measure', async ($, e, next) => {
    await update($, usage, () => ({
      used: e.context.tokens ?? 0,
      window: e.context.window,
      limits: e.rateLimits as Limit[],
    }))
    return next(e)
  })

  // Phone: one short line in place of the hint under the prompt, always in view.
  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    if (e.surface !== 'mobile') return next(e)
    const u = await read($, usage)
    if (u === null || u.window === 0) return next(e)
    return next({ ...e, props: { ...e.props, hint: compact(u) } })
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const u = await read($, usage)
    if (u === null || u.window === 0) return next(e)

    const { Box, Text } = $.ui.resolve(e)

    // Phone: short bars, no token counts, no keys.
    if (e.surface === 'mobile') {
      const now = await $.clock.now()
      const lines = [`Context ${short(leftOf(u))} ${leftOf(u)}%`].concat(
        u.limits.map(l => {
          const lp = Math.max(0, Math.round(100 - l.percentUsed))
          return `${NAMES[l.kind] ?? l.kind} ${short(lp)} ${lp}%${until(l.resetsAt, now)}`
        }),
      )
      return (
        <Box flexDirection="column">
          {lines.map(t => (
            <Text dimColor>{t}</Text>
          ))}
        </Box>
      )
    }
    const now = await $.clock.now()
    const left = Math.max(0, u.window - u.used)
    const leftPct = Math.round((left / u.window) * 100)

    return (
      <Box flexDirection="column">
        <Text dimColor>
          Context: {k(left)} of {k(u.window)} left {bar(leftPct)} {leftPct}%
        </Text>
        {u.limits.map(l => {
          const lp = Math.max(0, Math.round(100 - l.percentUsed))
          return (
            <Text key={l.kind} dimColor>
              {NAMES[l.kind] ?? l.kind}: {lp}% left {bar(lp)}
              {until(l.resetsAt, now)}
            </Text>
          )
        })}
      </Box>
    )
  })
}
