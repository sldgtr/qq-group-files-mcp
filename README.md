# qq-group-files-mcp

[English](#english) | [中文](#中文)

---

## English

A zero-dependency Node.js MCP server that talks to the standard **OneBot v11 HTTP API** (for example NapCatQQ, LLOneBot, or Lagrange). It lets an MCP-capable assistant inspect the current QQ account, list groups and group folders, fetch direct file URLs, and download group files to a local directory.

### Features

- Pure Node.js ESM, no third-party dependencies.
- Speaks MCP over stdio (JSON-RPC 2.0), so it works with any MCP client that can launch a stdio server.
- Lists groups (with keyword filtering), root and nested group folders, and files.
- Downloads group files through OneBot, with optional automatic `.zip` extraction.
- Configurable through environment variables with portable defaults.
- Works on Windows, macOS, and Linux.

### Requirements

- **Node.js 18 or newer** (uses built-in `fetch`, `AbortSignal.timeout`, and ESM).
- A running **OneBot v11** implementation that exposes the HTTP API, such as NapCatQQ, LLOneBot, or Lagrange.
  - Enable the HTTP server, usually listening on `http://127.0.0.1:3000`.
  - If you configured an access token in OneBot, put the same value in `ONEBOT_ACCESS_TOKEN`; otherwise leave it empty or unset.
  - The QQ account logged into OneBot must already be a member of the groups you want to read.
- An MCP client that supports stdio servers.

### Installation

No install or build step is required. Clone the repository or copy the folder, then run it with Node.js:

```bash
node server.mjs
```

`package.json` also exposes `npm start` and a binary named `qq-group-files-mcp`. If you want a global command, run `npm link` in the repository directory.

### MCP Client Configuration

Any MCP client that can launch a stdio server can run `server.mjs` with the generic JSON shape below. Replace the placeholder path with the absolute path to `server.mjs` on your machine. On Windows, escape backslashes in JSON or use forward slashes.

```json
{
  "mcpServers": {
    "qq-group-files": {
      "command": "node",
      "args": ["C:\\path\\to\\qq-group-files-mcp\\server.mjs"],
      "env": {
        "ONEBOT_HTTP_URL": "http://127.0.0.1:3000",
        "ONEBOT_ACCESS_TOKEN": "YOUR_ONEBOT_ACCESS_TOKEN",
        "QQ_FILES_DOWNLOAD_DIR": "C:\\path\\to\\QQGroupFiles"
      }
    }
  }
}
```

If your OneBot instance has no access token, omit `ONEBOT_ACCESS_TOKEN` or set it to an empty string. Keep real tokens in local client configuration or environment variables, never in git.

Ready-to-use per-harness templates live under [`adapters/`](adapters). Pick the section for your harness.

#### DSH

- **Native plugin (recommended):** use the companion repository [`dsh-qq-group-files`](https://github.com/213846132-byte/dsh-qq-group-files) — a standalone, zero-dependency native DSH Cordis plugin that registers the same five `qq_*` tools directly, without an MCP subprocess.
- **MCP bundle:** [`adapters/dsh/`](adapters/dsh) is a configuration-only `@deepseek-ai/dsh-mcp-client` stdio bundle. Edit `cordis.patch.yml` (`command`, `args`, `env`) and install the folder with DSH `plugin_manager`:

```text
plugin_manager(action="install_bundle", target="<absolute path to qq-group-files-mcp/adapters/dsh>")
```

After activation, call tools as `mcp__qq-group-files__qq_health_check()`. See [`adapters/dsh/README.md`](adapters/dsh/README.md) for details and troubleshooting.

#### Codex

Merge [`adapters/codex/config.toml.example`](adapters/codex/config.toml.example) into `~/.codex/config.toml` (or `.codex/config.toml` in a project), and copy [`adapters/codex/SKILL.md`](adapters/codex/SKILL.md) to `~/.codex/skills/qq-group-files/SKILL.md`:

```toml
[mcp_servers.qq-group-files]
command = "node"
args = ["C:\\path\\to\\qq-group-files-mcp\\server.mjs"]
startup_timeout_sec = 20
tool_timeout_sec = 120

[mcp_servers.qq-group-files.env]
ONEBOT_HTTP_URL = "http://127.0.0.1:3000"
# ONEBOT_ACCESS_TOKEN = "set-in-your-local-config-only"
# QQ_FILES_DOWNLOAD_DIR = "C:\\path\\to\\QQGroupFiles"
```

#### Claude Code

[`adapters/claude-code/`](adapters/claude-code) is a Claude Code plugin folder containing `.mcp.json`, `.claude-plugin/plugin.json`, and `skills/qq-group-files/SKILL.md`. Load it directly as a plugin:

```bash
claude --plugin-dir /absolute/path/to/qq-group-files-mcp/adapters/claude-code
```

Or copy [`adapters/claude-code/.mcp.json`](adapters/claude-code/.mcp.json) into your project as `.mcp.json` and update the placeholder paths.

#### OpenCode

Merge `mcp.qq-group-files` from [`adapters/opencode/opencode.example.json`](adapters/opencode/opencode.example.json) into your `opencode.json`, and copy [`adapters/opencode/skills/qq-group-files/`](adapters/opencode/skills/qq-group-files) into your OpenCode skills directory (for example `~/.config/opencode/skills/qq-group-files/` or `.opencode/skills/qq-group-files/`):

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "qq-group-files": {
      "type": "local",
      "command": ["node", "C:\\path\\to\\qq-group-files-mcp\\server.mjs"],
      "environment": {
        "ONEBOT_HTTP_URL": "http://127.0.0.1:3000",
        "ONEBOT_ACCESS_TOKEN": "",
        "QQ_FILES_DOWNLOAD_DIR": "C:\\path\\to\\QQGroupFiles"
      },
      "enabled": true
    }
  }
}
```

#### Cursor

Merge `mcpServers.qq-group-files` from [`adapters/cursor/mcp.example.json`](adapters/cursor/mcp.example.json) into `.cursor/mcp.json` (project) or `~/.cursor/mcp.json` (global), replacing the placeholder paths. The shape is the same as the generic JSON above.

### Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `ONEBOT_HTTP_URL` | No | `http://127.0.0.1:3000` | Base URL of the OneBot v11 HTTP API. Trailing slashes are ignored. |
| `ONEBOT_ACCESS_TOKEN` | No | *(empty)* | Bearer token sent as `Authorization: Bearer <token>` when set. |
| `QQ_FILES_DOWNLOAD_DIR` | No | `~/Downloads/QQGroupFiles` | Default directory for downloaded group files. It is created on demand. |

Every tool call can also override the destination directory with its `dest_dir` argument.

### Available MCP Tools

| Tool | Description |
| --- | --- |
| `qq_health_check` | Checks whether the OneBot v11 HTTP service is reachable and returns the logged-in account info and the effective download directory. |
| `qq_list_groups` | Lists joined QQ groups, optionally filtered by group name or group number via `query`. |
| `qq_list_group_files` | Lists files and subfolders in a group's root or in a folder identified by `folder_id`, optionally filtered by `query`. |
| `qq_get_file_url` | Returns the direct download URL for a group file without downloading it. `busid` defaults to `102`. |
| `qq_download_group_file` | Resolves the file URL through OneBot and streams the file to `dest_dir` (or `QQ_FILES_DOWNLOAD_DIR`). With `auto_extract_zip: true`, a downloaded `.zip` is extracted into a sibling folder of the same name. |

### Notes and Limitations

- All QQ data comes from your local OneBot endpoint. The server itself does not store credentials or talk to QQ servers directly.
- OneBot implementations vary in which group file actions they support. The server uses `get_login_info`, `get_group_list`, `get_group_root_files`, `get_group_files_by_folder`, and `get_group_file_url`.
- Automatic `.zip` extraction uses PowerShell `Expand-Archive` and therefore currently requires Windows. Regular downloads work on all platforms.
- Downloaded files are written with a sanitized file name inside the target directory. Make sure the process has write permission there.
- Only download and read group files that you are authorized to access.

### License

MIT. See [LICENSE](LICENSE).

---

## 中文

零依赖的 Node.js MCP Server，通过标准 **OneBot v11 HTTP API**（如 NapCatQQ、LLOneBot、Lagrange）读取当前 QQ 账号信息、查询群列表、浏览群文件夹、获取群文件直链，并把群文件下载到本地目录。

### 功能特性

- 纯 Node.js ESM 实现，无任何第三方依赖。
- 通过 stdio 传输 MCP（JSON-RPC 2.0），可接入任何支持启动 stdio 服务的 MCP 客户端。
- 支持按关键词筛选群列表、浏览群根目录与子文件夹、按关键词筛选文件。
- 通过 OneBot 获取直链并流式下载群文件，可选自动解压 `.zip`。
- 全部通过环境变量配置，默认路径可移植。
- 支持 Windows、macOS 和 Linux。

### 使用前准备

- **Node.js 18 或更高版本**（依赖内置的 `fetch`、`AbortSignal.timeout` 与 ESM）。
- 一个已启动并开放 **HTTP API** 的 **OneBot v11** 协议端，例如 NapCatQQ、LLOneBot 或 Lagrange。
  - 开启 HTTP Server，默认监听 `http://127.0.0.1:3000`。
  - 如果在 OneBot 中设置了 Access Token，请把同样的值填入 `ONEBOT_ACCESS_TOKEN`；没有设置则留空或不配置。
  - OneBot 当前登录的 QQ 账号需要已经在目标群内。
- 一个支持 stdio 服务的 MCP 客户端。

### 安装与运行

无需安装依赖或构建。克隆仓库或复制本目录后直接运行：

```bash
node server.mjs
```

`package.json` 同时提供了 `npm start` 与名为 `qq-group-files-mcp` 的可执行入口；如需全局命令，可在仓库目录执行 `npm link`。

### MCP 客户端配置示例

下面是一份通用的 stdio 服务 JSON 配置，适用于接受此类格式的 MCP 客户端。请把占位路径替换为本机 `server.mjs` 的绝对路径；Windows 路径在 JSON 中需要转义反斜杠，或直接改用正斜杠。

```json
{
  "mcpServers": {
    "qq-group-files": {
      "command": "node",
      "args": ["C:\\path\\to\\qq-group-files-mcp\\server.mjs"],
      "env": {
        "ONEBOT_HTTP_URL": "http://127.0.0.1:3000",
        "ONEBOT_ACCESS_TOKEN": "YOUR_ONEBOT_ACCESS_TOKEN",
        "QQ_FILES_DOWNLOAD_DIR": "C:\\path\\to\\QQGroupFiles"
      }
    }
  }
}
```

如果 OneBot 没有设置 Access Token，可以省略 `ONEBOT_ACCESS_TOKEN` 或留空。真实 Token 只放在本机客户端配置或环境变量里，不要提交到版本库。

各客户端的现成模板都在 [`adapters/`](adapters) 下，按你使用的客户端选择对应小节。

#### DSH

- **原生插件（推荐）：** 使用配套仓库 [`dsh-qq-group-files`](https://github.com/213846132-byte/dsh-qq-group-files)，这是一个独立、零依赖的原生 DSH Cordis 插件，直接注册同样的五个 `qq_*` 工具，不需要拉起 MCP 子进程。
- **MCP 配置包：** [`adapters/dsh/`](adapters/dsh) 是只含配置的 `@deepseek-ai/dsh-mcp-client` stdio MCP 配置包。修改 `cordis.patch.yml` 里的 `command`、`args`、`env` 后，用 DSH 的 `plugin_manager` 安装该目录：

```text
plugin_manager(action="install_bundle", target="<qq-group-files-mcp/adapters/dsh 的绝对路径>")
```

启用后工具名为 `mcp__qq-group-files__qq_health_check()` 等。详细步骤和排错见 [`adapters/dsh/README.md`](adapters/dsh/README.md)。

#### Codex

把 [`adapters/codex/config.toml.example`](adapters/codex/config.toml.example) 合并到 `~/.codex/config.toml`（或项目内的 `.codex/config.toml`），并把 [`adapters/codex/SKILL.md`](adapters/codex/SKILL.md) 复制到 `~/.codex/skills/qq-group-files/SKILL.md`：

```toml
[mcp_servers.qq-group-files]
command = "node"
args = ["C:\\path\\to\\qq-group-files-mcp\\server.mjs"]
startup_timeout_sec = 20
tool_timeout_sec = 120

[mcp_servers.qq-group-files.env]
ONEBOT_HTTP_URL = "http://127.0.0.1:3000"
# ONEBOT_ACCESS_TOKEN = "set-in-your-local-config-only"
# QQ_FILES_DOWNLOAD_DIR = "C:\\path\\to\\QQGroupFiles"
```

#### Claude Code

[`adapters/claude-code/`](adapters/claude-code) 是一个 Claude Code 插件目录，包含 `.mcp.json`、`.claude-plugin/plugin.json` 和 `skills/qq-group-files/SKILL.md`。可以直接作为插件加载：

```bash
claude --plugin-dir /absolute/path/to/qq-group-files-mcp/adapters/claude-code
```

也可以把 [`adapters/claude-code/.mcp.json`](adapters/claude-code/.mcp.json) 复制为项目根目录的 `.mcp.json`，再替换其中的占位路径。

#### OpenCode

把 [`adapters/opencode/opencode.example.json`](adapters/opencode/opencode.example.json) 里的 `mcp.qq-group-files` 合并到你的 `opencode.json`，再把 [`adapters/opencode/skills/qq-group-files/`](adapters/opencode/skills/qq-group-files) 复制到 OpenCode 的技能目录（例如 `~/.config/opencode/skills/qq-group-files/` 或 `.opencode/skills/qq-group-files/`）：

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "qq-group-files": {
      "type": "local",
      "command": ["node", "C:\\path\\to\\qq-group-files-mcp\\server.mjs"],
      "environment": {
        "ONEBOT_HTTP_URL": "http://127.0.0.1:3000",
        "ONEBOT_ACCESS_TOKEN": "",
        "QQ_FILES_DOWNLOAD_DIR": "C:\\path\\to\\QQGroupFiles"
      },
      "enabled": true
    }
  }
}
```

#### Cursor

把 [`adapters/cursor/mcp.example.json`](adapters/cursor/mcp.example.json) 里的 `mcpServers.qq-group-files` 合并到 `.cursor/mcp.json`（项目级）或 `~/.cursor/mcp.json`（全局），并替换占位路径；格式与上面的通用 JSON 相同。

### 环境变量

| 变量 | 是否必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `ONEBOT_HTTP_URL` | 否 | `http://127.0.0.1:3000` | OneBot v11 HTTP API 的基础地址，末尾斜杠会被忽略。 |
| `ONEBOT_ACCESS_TOKEN` | 否 | *（空）* | OneBot 的 Access Token；设置后会以 `Authorization: Bearer <token>` 发送。 |
| `QQ_FILES_DOWNLOAD_DIR` | 否 | `~/Downloads/QQGroupFiles` | 群文件默认下载目录，不存在时会自动创建。 |

每次调用下载工具时，也可以用 `dest_dir` 参数临时覆盖目标目录。

### 提供的 MCP 工具

| 工具 | 说明 |
| --- | --- |
| `qq_health_check` | 检查 OneBot v11 HTTP 服务是否在线，返回当前登录账号信息和实际生效的下载目录。 |
| `qq_list_groups` | 列出已加入的 QQ 群，可用 `query` 按群名或群号过滤。 |
| `qq_list_group_files` | 列出指定群根目录或 `folder_id` 子文件夹中的文件与子文件夹，可用 `query` 按名称过滤。 |
| `qq_get_file_url` | 获取指定群文件的直链下载地址，不直接下载；`busid` 默认为 `102`。 |
| `qq_download_group_file` | 通过 OneBot 获取直链并下载到 `dest_dir`（或 `QQ_FILES_DOWNLOAD_DIR`）；当 `auto_extract_zip` 为 `true` 时，下载的 `.zip` 会解压到同名子目录。 |

### 注意事项

- 所有 QQ 数据都来自本机 OneBot 服务；本 Server 不保存凭据，也不直接连接 QQ 服务器。
- 不同 OneBot 实现支持的群文件接口可能不同。本 Server 使用 `get_login_info`、`get_group_list`、`get_group_root_files`、`get_group_files_by_folder` 和 `get_group_file_url`。
- 自动解压 `.zip` 目前调用 PowerShell 的 `Expand-Archive`，因此仅适用于 Windows；普通下载不受平台限制。
- 下载时会对文件名做安全清理并写入目标目录，请确保运行 Node 的进程对该目录有写权限。
- 请只下载和读取你有权限访问的群文件。

### 许可证

MIT，详见 [LICENSE](LICENSE)。
