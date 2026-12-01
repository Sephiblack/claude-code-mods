export type Todo = { id: string; text: string; isDone: boolean }
export type Item = { title: string; detail?: string }
export type Feed = { items: Item[]; note?: string }

declare module 'claude-code' {
  interface PluginState {
    'my-dashboard': {
      todos: Shaped<Todo[]>
      emails: Shaped<Feed>
      meetings: Shaped<Feed>
    }
  }
}
