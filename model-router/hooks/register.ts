import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Mode, Tier } from '../types'

const tier = atom({ plugin: 'model-router', key: 'tier' } as const, null)
const mode = atom({ plugin: 'model-router', key: 'mode' } as const, 'auto')

const LABELS = ['simple', 'moderate', 'complex'] as const
const TIER_OF: Record<string, Tier> = { simple: 'haiku', moderate: 'sonnet', complex: 'opus' }

const GUIDE =
  'Rate the coding-assistant request by how capable a model it needs. ' +
  'simple = greetings, quick questions, small lookups, one-line edits, running a command. ' +
  'moderate = normal coding: writing or fixing a function, explaining code, tests, refactors in a few files. ' +
  'complex = architecture, hard debugging, large multi-file changes, subtle reasoning, security. ' +
  'Request: '

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'router',
      description: 'Model router: /router auto | off | haiku | sonnet | opus',
    })
    return next(e)
  })

  on('command.run', { command: 'router' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    const valid: Mode[] = ['auto', 'off', 'haiku', 'sonnet', 'opus']
    if (!valid.includes(arg as Mode)) {
      const now = await read($, mode)
      return { text: `Router mode: ${now}. Use /router auto | off | haiku | sonnet | opus.` }
    }
    await update($, mode, () => arg as Mode)
    $.ui.status(arg === 'off' ? undefined : `router: ${arg}`)
    return { text: `Router mode set to ${arg}.` }
  })

  on('prompt.submit', async ($, e, next) => {
    if (e.command || e.isMeta) return next(e)
    const m = await read($, mode)
    if (m === 'off') {
      await update($, tier, () => null)
      return next(e)
    }
    let picked: Tier
    if (m !== 'auto') {
      picked = m
    } else {
      try {
        const label = await $.model.classify(GUIDE + e.text.slice(0, 4000), LABELS, { model: 'haiku' })
        picked = TIER_OF[label ?? 'moderate'] ?? 'sonnet'
      } catch {
        picked = 'sonnet'
      }
    }
    await update($, tier, () => picked)
    $.ui.status(`router: ${picked}`)
    return next(e)
  })

  // Main loop only; subagents keep their own models.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId !== undefined) return yield* next(e)
    const t = await read($, tier)
    return yield* next(t ? { ...e, model: t } : e)
  })
}
