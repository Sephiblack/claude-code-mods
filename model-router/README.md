# model-router

Before each prompt, asks Haiku (very cheap) to rate the request as simple, moderate or complex, then runs that turn on Haiku, Sonnet or Opus. Subagents keep their own models. The current pick shows in the status line. Use `/router auto|off|haiku|sonnet|opus` to change the mode.
