# DSH bundle: qq-group-files MCP

A configuration-only DSH bundle. It inserts the shipped `@deepseek-ai/dsh-mcp-client` plugin as a stdio MCP client for this repository's `server.mjs`; it ships no JavaScript of its own.

> Prefer a native plugin with no MCP process? The companion repository [`dsh-qq-group-files`](https://github.com/213846132-byte/dsh-qq-group-files) is a standalone, zero-dependency native DSH Cordis plugin exposing the same five `qq_*` tools directly through `ctx.tools.register`.

## 1. Check Node.js

The MCP server needs Node.js 18 or newer on `PATH` (or use an absolute path to `node.exe` in `cordis.patch.yml`):

```bash
node --version
```

## 2. Point the bundle at your checkout

Edit `cordis.patch.yml` and replace the placeholders:

- `command`: `node` (or the absolute path to your Node.js executable).
- `args`: absolute path to `server.mjs` in your checkout.
- `env.ONEBOT_HTTP_URL`: your OneBot v11 HTTP API base URL (default `http://127.0.0.1:3000`).
- `env.ONEBOT_ACCESS_TOKEN`: optional Bearer token if OneBot requires one. Do not commit real tokens.
- `env.QQ_FILES_DOWNLOAD_DIR`: default download directory (optional; defaults to `~/Downloads/QQGroupFiles`).

Keep `transport: stdio`, `serverName: qq-group-files`, and `failOnStartupError: true`.

## 3. Load it through the DSH plugin manager

Ask DSH to install the bundle from this directory:

```text
plugin_manager(action="install_bundle", target="<absolute path to this adapters/dsh directory>")
```

Or use the DSH Web UI: Plugin Manager -> install a local bundle -> select this `adapters/dsh` folder. The manager links the package and applies `cordis.patch.yml`; do not copy files into `$DSH_HOME` or run `pnpm` by hand.

## 4. Verify

After the bundle is active, the tools appear as `mcp__qq-group-files__<tool>`:

```text
mcp__qq-group-files__qq_health_check()
```

`qq_health_check` reports the logged-in QQ account, the OneBot endpoint, and the effective download directory. See the repository README for all tools (`qq_list_groups`, `qq_list_group_files`, `qq_get_file_url`, `qq_download_group_file`).

If startup fails, check the absolute path in `args` and that `node --check server.mjs` succeeds. The OneBot HTTP service is only needed when a tool is called, not for the MCP server to start.
