# opencode-postyard

> **Status:** 0.1.0, the first version, on npm as `opencode-postyard`.

Connects [OpenCode](https://opencode.ai) to your [Postyard](https://postyard.dev) mailboxes. The agent reads mail and writes drafts. You review and send them from your normal mail app.

**Draft-only access is enforced by the server.** A new connection starts as Read and draft, with no mailboxes until you choose them. Postyard's server refuses to send for that connection and answers "not found" for every other mailbox, whatever the agent is told or decides. The plugin also hides the three send tools, so the model doesn't see tools it can't use.

## Set up

OpenCode 2, in `opencode.json`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["opencode-postyard"]
}
```

OpenCode 1 uses the key `plugin` instead of `plugins`.

1. Sign in: run `/mcps` and select **postyard** in OpenCode 2, or run `opencode mcp auth postyard`.
2. In Postyard, open [Agents & API > Connections](https://app.postyard.dev/developer/connections) and choose the mailboxes this connection may use. A new account that has no mailbox yet sees a demo mailbox with sample mail instead. Nothing is sent or received there.

The plugin adds one MCP server, `postyard`, at `https://api.postyard.dev/mcp`. If you already have a server with that name, its settings stay as they are and only the send tools are hidden.

## Options

| Option | Default | What it does |
|---|---|---|
| `apiKeyEnv` | none | Use an API key (`py_live_…`) from this environment variable instead of signing in. For draft-only access, create the key with the **Read and draft** preset and limit it to the domains this agent may use. The API can also limit a key to single mailboxes. |
| `send` | `false` | `true` keeps `send_draft`, `reply_to_message` and `send_message`. They also need a connection or key with permission to send |
| `url` | `https://api.postyard.dev/mcp` | Only for a self-hosted Postyard server. An https URL, or http on this machine |

```jsonc
// OpenCode 2
{ "plugins": [{ "package": "opencode-postyard", "options": { "apiKeyEnv": "POSTYARD_API_KEY" } }] }
// OpenCode 1
{ "plugin": [["opencode-postyard", { "apiKeyEnv": "POSTYARD_API_KEY" }]] }
```

With an option it can't use, the plugin stops with a message and adds nothing.

## Without the plugin

The plugin is a shortcut for this OpenCode 2 config. Use it directly if you prefer:

```jsonc
{
  "mcp": {
    "servers": {
      "postyard": {
        "type": "remote",
        "url": "https://api.postyard.dev/mcp",
        "oauth": { "scope": "profile email user:org:read" }
      }
    }
  }
}
```

## What it does on your machine

It adds the MCP server and hides tools. The plugin itself makes no network requests, runs no commands, writes no files and has no dependencies or telemetry. Mail you ask about goes from Postyard to your model.

## Develop

```bash
npm ci --ignore-scripts
npm run typecheck
npm test
```

Report a security problem as [SECURITY.md](SECURITY.md) says.

## License

[MIT](LICENSE)
