# AI client setup (Cue MCP)

How to connect an AI coding tool to Cue through the `cue-ai` MCP server. This page holds no real token: use the placeholder `<your token>` and the environment variable `CUE_TOKEN` only.

## 1. Tokens

- Create tokens in the control panel, screen **AI access**. One token belongs to one tool: Claude Code, Codex CLI, OpenCode or Gemini CLI.
- **Read only** (`read`): the tools `list_items` and `get_item`.
- **Read and propose** (`draft`): all eight tools: `list_items`, `get_item`, `import_skill`, `propose_create`, `propose_update`, `propose_delete`, `list_my_proposals`, `withdraw_proposal`.
- `import_skill` creates the skill directly with status `pending_review` and `created_by` `token:<id>`; it is not a proposal, does not appear in `list_my_proposals`, appears in Review as a skill waiting for approval, and goes live only after the owner approves it.
- A token expires after 90 days. At most 3 active tokens per tool.
- The token is shown once, when you create it. Copy it then; it cannot be shown again.
- Disable, enable or revoke a token in **AI access**.
- AI tools never approve, publish, hide, delete, schedule or change placement. Every proposal and every imported skill waits in **Review** for the owner.

## 2. Owner limits

- Issue no token until the owner decides to, after the audits.
- Keep every `auto_publish` setting at 0.
- `cue-ai` preview URLs stay off. [verify]

## 3. Store the token on Windows

Run this once in PowerShell, then open a new terminal:

```powershell
[Environment]::SetEnvironmentVariable('CUE_TOKEN', '<your token>', 'User')
```

Never commit the token, and never paste it into a chat.

## 4. Client configuration

Every client uses the same server:

- Endpoint: `https://cue-ai.muatazthaaer.workers.dev/mcp`
- Transport: streamable HTTP (JSON responses, no SSE)
- Header: `Authorization: Bearer <your token>`

Every key and command below is `[verify]` until the owner's live check for that client passes.

### Claude Code

Command (local scope; the token is in the command, so do not paste it into shared history):

```sh
claude mcp add --transport http cue https://cue-ai.muatazthaaer.workers.dev/mcp --header "Authorization: Bearer <your token>"
```

Project `.mcp.json` (safe to commit: it reads the token from `CUE_TOKEN`):

```json
{ "mcpServers": { "cue": { "type": "http", "url": "https://cue-ai.muatazthaaer.workers.dev/mcp", "headers": { "Authorization": "Bearer ${CUE_TOKEN}" } } } }
```

[verify] Checked against https://code.claude.com/docs/en/mcp on 2026-12-09.

### Codex CLI

`~/.codex/config.toml`:

```toml
[mcp_servers.cue]
url = "https://cue-ai.muatazthaaer.workers.dev/mcp"
bearer_token_env_var = "CUE_TOKEN"
```

[verify] Checked against https://developers.openai.com/codex/mcp/ on 2026-12-09.

### OpenCode

`opencode.json` (current v2 shape: servers under `mcp.servers`; `oauth: false` because Cue uses a header token, not OAuth):

```json
{ "$schema": "https://opencode.ai/config.json", "mcp": { "servers": { "cue": { "type": "remote", "url": "https://cue-ai.muatazthaaer.workers.dev/mcp", "oauth": false, "headers": { "Authorization": "Bearer {env:CUE_TOKEN}" } } } } }
```

Older OpenCode releases put the server directly under `mcp` (`"mcp": { "cue": { ..., "enabled": true } }`). [verify] Checked against https://opencode.ai/docs/mcp-servers on 2026-12-09.

### Gemini CLI

`~/.gemini/settings.json` (`httpUrl` selects streamable HTTP):

```json
{ "mcpServers": { "cue": { "httpUrl": "https://cue-ai.muatazthaaer.workers.dev/mcp", "headers": { "Authorization": "Bearer $CUE_TOKEN" } } } }
```

The Gemini CLI docs state variable expansion for the `env` block; expansion inside `headers` is not stated. If the server answers 401, this is the first thing to check. [verify] Checked against https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md on 2026-12-09.

## 5. Test prompts

Run these after you configure a client:

1. "Use the cue MCP server to list the live skills." Expected: one `list_items` call and a short or empty list.
2. With a `draft` token: "Propose a better English description for template <id>." Expected: one pending proposal in **Review**; the site does not change.

Each client's live check is the 13p acceptance. It stays "pending" in HANDOFF section 6 until the owner runs it.

## 6. Not supported yet

Claude web and desktop, ChatGPT and the Gemini app need OAuth, which is deferred. For now, paste their text into the control panel.

## 7. Troubleshooting by status

- **401**: the token is wrong, revoked, disabled or expired. All four give the same answer on purpose. Create or enable a token in **AI access**.
- **403**: a `read` token called a write tool, or the request came from a browser (`Origin` header).
- **429**: too many requests. Wait for the number of seconds in `Retry-After`.
- **413**: the request body is too large.
- **415**: the request is not JSON. The client must send `Content-Type: application/json`.
