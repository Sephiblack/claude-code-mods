export type Limit = { kind: string; percentUsed: number; resetsAt?: string }
export type Usage = { used: number; window: number; limits: Limit[] }

declare module 'claude-code' {
  interface PluginState {
    'token-bar': { usage: Usage | null }
  }
}
