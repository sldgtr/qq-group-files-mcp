#!/usr/bin/env node
/**
 * QQ Group Files MCP Server (OneBot v11 HTTP API, e.g. NapCatQQ / LLOneBot / Lagrange)
 * Zero-dependency Node.js ESM implementation over MCP stdio JSON-RPC 2.0.
 *
 * Environment variables:
 *   ONEBOT_HTTP_URL      Base URL of OneBot v11 HTTP API (default: http://127.0.0.1:3000)
 *   ONEBOT_ACCESS_TOKEN  Optional Bearer token configured in OneBot
 *   QQ_FILES_DOWNLOAD_DIR  Default download folder (default: ~/Downloads/QQGroupFiles)
 */

import fs from "node:fs";
import { randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { execFileSync } from "node:child_process";

const ONEBOT_HTTP_URL = (process.env.ONEBOT_HTTP_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
const ONEBOT_ACCESS_TOKEN = process.env.ONEBOT_ACCESS_TOKEN || "";
const DEFAULT_DOWNLOAD_DIR =
  process.env.QQ_FILES_DOWNLOAD_DIR ||
  path.join(os.homedir(), "Downloads", "QQGroupFiles");

const SERVER_INFO = {
  name: "qq-group-files-mcp",
  version: "1.0.0",
};

const TOOLS = [
  {
    name: "qq_health_check",
    description: "检查本地 OneBot v11 HTTP 服务（如 NapCatQQ）是否在线，并返回当前登录账号信息。",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "qq_list_groups",
    description: "列出当前 QQ 账号已加入的群列表，可按群名或群号关键词过滤。",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "可选：按群名或群号过滤" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "qq_list_group_files",
    description: "列出指定 QQ 群根目录或子文件夹中的群文件与子文件夹，支持关键词过滤。",
    inputSchema: {
      type: "object",
      properties: {
        group_id: { type: "integer", description: "QQ 群号" },
        folder_id: { type: "string", description: "可选：子文件夹 ID；留空则查根目录" },
        query: { type: "string", description: "可选：按文件名/文件夹名关键词过滤" },
      },
      required: ["group_id"],
      additionalProperties: false,
    },
  },
  {
    name: "qq_get_file_url",
    description: "获取指定 QQ 群文件的直链下载地址（不直接下载）。",
    inputSchema: {
      type: "object",
      properties: {
        group_id: { type: "integer", description: "QQ 群号" },
        file_id: { type: "string", description: "文件 file_id（由 qq_list_group_files 返回）" },
        busid: { type: "integer", description: "文件 busid（默认 102）" },
      },
      required: ["group_id", "file_id"],
      additionalProperties: false,
    },
  },
  {
    name: "qq_download_group_file",
    description: "通过 OneBot v11 获取 QQ 群文件直链并下载到本地目录（默认 QQ_FILES_DOWNLOAD_DIR 或 ~/Downloads/QQGroupFiles），可选自动解压 .zip。",
    inputSchema: {
      type: "object",
      properties: {
        group_id: { type: "integer", description: "QQ 群号" },
        file_id: { type: "string", description: "文件 file_id" },
        file_name: { type: "string", description: "保存文件名（如 焚天之战.pdf）" },
        busid: { type: "integer", description: "文件 busid（默认 102）" },
        dest_dir: { type: "string", description: "可选：目标保存目录，默认使用 QQ_FILES_DOWNLOAD_DIR（或 ~/Downloads/QQGroupFiles）" },
        auto_extract_zip: { type: "boolean", description: "若下载的是 .zip 文件，是否自动解压到同名子目录（默认 false）" },
      },
      required: ["group_id", "file_id", "file_name"],
      additionalProperties: false,
    },
  },
];

async function onebotCall(action, params = {}) {
  const url = `${ONEBOT_HTTP_URL}/${action}`;
  const headers = { "Content-Type": "application/json" };
  if (ONEBOT_ACCESS_TOKEN) {
    headers.Authorization = `Bearer ${ONEBOT_ACCESS_TOKEN}`;
  }
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err) {
    throw new Error(
      `无法连接 OneBot v11 服务 (${ONEBOT_HTTP_URL}): ${err.message}。请确认 NapCatQQ / OneBot HTTP 服务已启动并监听该地址。`
    );
  }
  if (!res.ok) {
    throw new Error(`OneBot HTTP ${res.status} (${action}): ${await res.text()}`);
  }
  const json = await res.json();
  if (json.status === "failed" || (typeof json.retcode === "number" && json.retcode !== 0)) {
    throw new Error(`OneBot API 错误 (${action}, retcode=${json.retcode}): ${json.message || json.wording || JSON.stringify(json)}`);
  }
  return json.data;
}

function sanitizeFilename(name) {
  const clean = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").trim().replace(/[. ]+$/, "");
  if (!clean) return "downloaded_file";
  return /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(?:\.|$)/i.test(clean) ? "_" + clean : clean;
}

function formatBytes(n) {
  if (typeof n !== "number" || Number.isNaN(n)) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

async function handleToolCall(name, args = {}) {
  if (name === "qq_health_check") {
    const info = await onebotCall("get_login_info");
    return {
      ok: true,
      endpoint: ONEBOT_HTTP_URL,
      download_dir: DEFAULT_DOWNLOAD_DIR,
      login_info: info,
    };
  }

  if (name === "qq_list_groups") {
    const groups = (await onebotCall("get_group_list")) || [];
    const q = (args.query || "").trim().toLowerCase();
    const filtered = q
      ? groups.filter(
          (g) =>
            String(g.group_id).includes(q) ||
            String(g.group_name || "").toLowerCase().includes(q)
        )
      : groups;
    return {
      total: groups.length,
      matched: filtered.length,
      groups: filtered.map((g) => ({
        group_id: g.group_id,
        group_name: g.group_name,
        member_count: g.member_count,
      })),
    };
  }

  if (name === "qq_list_group_files") {
    const group_id = Number(args.group_id);
    const data = args.folder_id
      ? await onebotCall("get_group_files_by_folder", { group_id, folder_id: args.folder_id })
      : await onebotCall("get_group_root_files", { group_id });
    const q = (args.query || "").trim().toLowerCase();
    const files = (data?.files || []).filter(
      (f) => !q || String(f.file_name || "").toLowerCase().includes(q)
    );
    const folders = (data?.folders || []).filter(
      (d) => !q || String(d.folder_name || "").toLowerCase().includes(q)
    );
    return {
      group_id,
      folder_id: args.folder_id || "/",
      folders: folders.map((d) => ({
        folder_id: d.folder_id,
        folder_name: d.folder_name,
        total_file_count: d.total_file_count,
      })),
      files: files.map((f) => ({
        file_id: f.file_id,
        busid: f.busid,
        file_name: f.file_name,
        file_size: f.file_size,
        file_size_human: formatBytes(f.file_size),
        uploader_name: f.uploader_name,
        upload_time: f.upload_time,
      })),
    };
  }

  if (name === "qq_get_file_url") {
    const data = await onebotCall("get_group_file_url", {
      group_id: Number(args.group_id),
      file_id: String(args.file_id),
      busid: args.busid ? Number(args.busid) : 102,
    });
    return { url: data?.url || "", raw: data };
  }

  if (name === "qq_download_group_file") {
    const group_id = Number(args.group_id);
    const file_id = String(args.file_id);
    const busid = args.busid ? Number(args.busid) : 102;
    const safeName = sanitizeFilename(String(args.file_name));
    const destDir = path.resolve(args.dest_dir || DEFAULT_DOWNLOAD_DIR);
    fs.mkdirSync(destDir, { recursive: true });
    const destPath = path.join(destDir, safeName);

    const data = await onebotCall("get_group_file_url", { group_id, file_id, busid });
    const fileUrl = data?.url;
    if (!fileUrl) {
      throw new Error(`OneBot 未返回有效下载地址: ${JSON.stringify(data)}`);
    }

    const resp = await fetch(fileUrl, { signal: AbortSignal.timeout(120000) });
    // We do not request ranges. A successful 206 may still be only part of a file.
    if (resp.status !== 200 || !resp.body) {
      await resp.body?.cancel();
      throw new Error(`下载群文件失败: HTTP ${resp.status}`);
    }
    const tempPath = path.join(destDir, `.qq-download-${randomUUID()}.part`);
    // Only clean up a file we successfully created. Never unlink the destination.
    const temp = await fs.promises.open(tempPath, "wx");
    let stat;
    try {
      await pipeline(Readable.fromWeb(resp.body), temp.createWriteStream());
      stat = await fs.promises.stat(tempPath);
      await fs.promises.rename(tempPath, destPath);
    } catch (error) {
      try {
        await temp.close();
      } finally {
        await fs.promises.rm(tempPath, { force: true });
      }
      throw error;
    }

    let extractedDir = null;
    if (args.auto_extract_zip && safeName.toLowerCase().endsWith(".zip")) {
      extractedDir = path.join(destDir, path.basename(safeName, path.extname(safeName)));
      fs.mkdirSync(extractedDir, { recursive: true });
      execFileSync(
        "powershell",
        ["-NoProfile", "-Command", `Expand-Archive -LiteralPath '${destPath.replace(/'/g, "''")}' -DestinationPath '${extractedDir.replace(/'/g, "''")}' -Force`],
        { timeout: 60000 }
      );
    }

    return {
      ok: true,
      saved_path: destPath,
      size_bytes: stat.size,
      size_human: formatBytes(stat.size),
      extracted_dir: extractedDir,
    };
  }

  throw new Error(`未知工具: ${name}`);
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", async (line) => {
  if (!line.trim()) return;
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
  }
  if (!req || typeof req !== "object" || Array.isArray(req) || req.jsonrpc !== "2.0" ||
      typeof req.method !== "string" || (req.id != null && !["number", "string"].includes(typeof req.id))) {
    return send({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } });
  }
  const { id, method, params } = req;
  // Notifications have no id
  if (id === undefined || id === null) return;

  try {
    if (method === "initialize") {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: params?.protocolVersion || "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      });
    } else if (method === "ping") {
      send({ jsonrpc: "2.0", id, result: {} });
    } else if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    } else if (method === "tools/call") {
      const result = await handleToolCall(params?.name, params?.arguments || {});
      send({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        },
      });
    } else {
      send({
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      });
    }
  } catch (err) {
    send({
      jsonrpc: "2.0",
      id,
      result: {
        isError: true,
        content: [{ type: "text", text: err?.message || String(err) }],
      },
    });
  }
});
