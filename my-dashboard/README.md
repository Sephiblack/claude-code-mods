# my-dashboard

A pane beside the chat with three cards:

- **To-do**: your own list, kept across sessions. Click an item to tick it off.
  `/todo <text>` adds one, `/todo done <n>` toggles one, `/todo clear` removes finished ones.
- **Emails to answer**: unread inbox threads, read through the Gmail connector.
- **Meetings**: the rest of today's events, read through the Google Calendar connector.

Email and meetings refresh every 5 minutes; `/my-dashboard` or the Refresh button refreshes them now.
A card shows "not connected" when its connector is missing.
