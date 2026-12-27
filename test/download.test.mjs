import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { createInterface } from "node:readline";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

test("MCP downloads publish only complete files", { timeout: 15000 }, async (t) => {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const dir = await fs.mkdtemp(path.join(root, ".download-test-"));
  const target = path.join(dir, "sample.bin");
  const payload = Buffer.from([0, 1, 255, 10]);
  let pending;
  let partial = false;
  const server = http.createServer((req, res) => {
    if (req.url === "/get_group_file_url" && req.method === "POST") {
      req.resume();
      res.end(JSON.stringify({ data: { url: origin + "/file" } }));
    } else if (req.url === "/file") {
      if (partial) {
        res.writeHead(206, { "Content-Range": "bytes 0-1/4" }).end(payload.subarray(0, 2));
        return;
      }
      res.writeHead(200, { "Content-Length": payload.length });
      res.write(payload.subarray(0, 2));
      pending = res;
    } else {
      res.writeHead(404).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const child = spawn(process.execPath, [path.join(root, "server.mjs")], {
    cwd: dir,
    windowsHide: true,
    env: {
      ONEBOT_HTTP_URL: origin,
      ONEBOT_ACCESS_TOKEN: "",
      QQ_FILES_DOWNLOAD_DIR: dir,
    },
  });
  const closed = once(child, "close");
  t.after(async () => {
    server.close();
    server.closeAllConnections?.();
    child.kill();
    await closed;
    await fs.rm(dir, { recursive: true, force: true });
  });
  const replies = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  child.stdin.write('{bad\nnull\n[]\n{"jsonrpc":"2.0","method":"notifications/initialized"}\n{"jsonrpc":"2.0","id":0,"method":"ping"}\n');
  for (const code of [-32700, -32600, -32600]) {
    const error = JSON.parse((await replies.next()).value);
    assert.equal(error.id, null);
    assert.equal(error.error.code, code);
  }
  assert.deepEqual(JSON.parse((await replies.next()).value), { jsonrpc: "2.0", id: 0, result: {} });
  let id = 0;
  async function download(name, interrupt) {
    pending = null;
    const params = {
      name: "qq_download_group_file",
      arguments: { group_id: 1, file_id: "mock", file_name: name },
    };
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: ++id, method: "tools/call", params }) + "\n");
    // Wait until the first chunk actually reaches disk before cutting the connection.
    for (let i = 0; i < 300; i++) {
      const entries = await fs.readdir(dir);
      const stats = await Promise.all(entries.map(entry => fs.stat(path.join(dir, entry))));
      if (pending && stats.some(s => s.isFile() && s.size === 2)) break;
      if (i === 299) assert.fail("First chunk never reached disk");
      await delay(10);
    }
    if (name === "sample.bin") assert.equal(await fs.readFile(target, "utf8"), "original");
    if (interrupt) pending.destroy();
    else pending.end(payload.subarray(2));
    const reply = JSON.parse((await replies.next()).value);
    assert.equal(reply.id, id);
    return reply.result;
  }

  await fs.writeFile(target, "original");
  partial = true;
  const params = { name: "qq_download_group_file", arguments: { group_id: 1, file_id: "mock", file_name: "sample.bin" } };
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: ++id, method: "tools/call", params }) + "\n");
  const rejected = JSON.parse((await replies.next()).value);
  assert.equal(rejected.result.isError, true);
  assert.match(rejected.result.content[0].text, /206/);
  assert.equal(await fs.readFile(target, "utf8"), "original");
  assert.deepEqual(await fs.readdir(dir), ["sample.bin"]);
  partial = false;
  assert.equal((await download("sample.bin", true)).isError, true);
  assert.equal(await fs.readFile(target, "utf8"), "original");
  assert.deepEqual(await fs.readdir(dir), ["sample.bin"]);

  assert.equal((await download("new.bin", true)).isError, true);
  assert.deepEqual(await fs.readdir(dir), ["sample.bin"]);

  const result = await download("sample.bin", false);
  assert.deepEqual(JSON.parse(result.content[0].text), {
    ok: true, saved_path: target, size_bytes: 4, size_human: "4 B", extracted_dir: null,
  });
  assert.deepEqual(await fs.readFile(target), payload);
  assert.deepEqual(await fs.readdir(dir), ["sample.bin"]);

  await fs.mkdir(path.join(dir, "blocked"));
  assert.equal((await download("blocked", false)).isError, true);
  assert.deepEqual((await fs.readdir(dir)).sort(), ["blocked", "sample.bin"]);
  for (const [name, saved] of [["..", "downloaded_file"], ["NUL.txt", "_NUL.txt"], ["test. ", "test"]]) {
    const reply = await download(name, false);
    assert.equal(JSON.parse(reply.content[0].text).saved_path, path.join(dir, saved));
    assert.deepEqual(await fs.readFile(path.join(dir, saved)), payload);
  }
});
