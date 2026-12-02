import assert from "node:assert/strict";
import { test } from "node:test";
import plugin from "./index.ts";

type Server = Record<string, unknown>;

async function v2(options: object, existing: Record<string, Server> = {}) {
  const servers = { ...existing };
  const removed: string[] = [];
  const mcp = { get: (n: string) => servers[n], set: (n: string, s: Server) => void (servers[n] = s) };
  await plugin.setup({
    options,
    mcp: { transform: async (edit: (editor: typeof mcp) => void) => edit(mcp) },
    tool: {
      transform: async (edit: (editor: { remove: (n: string) => void }) => void) =>
        edit({ remove: (n) => void removed.push(n) }),
    },
  } as never);
  return { servers, removed };
}

const SEND = ["postyard_send_draft", "postyard_reply_to_message", "postyard_send_message"];

test("OpenCode 2: signs in with OAuth and removes the send tools by default", async () => {
  const { servers, removed } = await v2({});
  assert.deepEqual(servers.postyard, {
    type: "remote",
    url: "https://api.postyard.dev/mcp",
    oauth: { scope: "profile email user:org:read" },
  });
  assert.deepEqual(removed, SEND);
  assert.deepEqual((await v2({ send: true })).removed, []);
  const own = { type: "remote", url: "https://example.com/mcp" };
  assert.deepEqual((await v2({}, { postyard: own })).servers.postyard, own);
});

test("an API key comes from the named environment variable, or the plugin fails", async () => {
  process.env.POSTYARD_TEST_KEY = "py_live_test";
  const { servers } = await v2({ apiKeyEnv: "POSTYARD_TEST_KEY" });
  assert.equal(servers.postyard?.oauth, false);
  assert.deepEqual(servers.postyard?.headers, { Authorization: "Bearer py_live_test" });
  await assert.rejects(v2({ apiKeyEnv: "POSTYARD_MISSING_KEY" }), /POSTYARD_MISSING_KEY is not set/);
});

test("refuses a key that is not Postyard's, without showing it", async () => {
  const refused = (error: Error) => /POSTYARD_TEST_KEY .*py_live_/.test(error.message) && !/secret/.test(error.message);
  for (const value of ["sk-secret", "Bearer py_live_secret", "py_live_", "py_live_secret x", "py_live_secret\nX: y"]) {
    process.env.POSTYARD_TEST_KEY = value;
    await assert.rejects(v2({ apiKeyEnv: "POSTYARD_TEST_KEY" }), refused);
    await assert.rejects(async () => plugin.server({} as never, { apiKeyEnv: "POSTYARD_TEST_KEY" }), refused);
  }
});

test("refuses a url that is not https, except on this machine", async () => {
  const refused = ["http://mail.example.com/mcp", "http://localhost.example.com/mcp", "ftp://x/mcp", "mail.example.com", 1];
  for (const url of [...refused, "https://user:pass@mail.example.com/mcp"]) {
    await assert.rejects(v2({ url }), /url must be an https URL/);
    await assert.rejects(async () => plugin.server({} as never, { url } as never), /url must be an https URL/);
  }
  for (const url of ["https://mail.example.com/mcp", "http://localhost:8080/mcp", "http://127.0.0.1/mcp", "http://[::1]/mcp"]) {
    assert.equal((await v2({ url })).servers.postyard?.url, url);
  }
});

test("OpenCode 1: adds the server and denies the send tools, keeping the user's rules", async () => {
  const hooks = await plugin.server({} as never, {});
  const config = { permission: "ask" } as Record<string, any>;
  await hooks.config?.(config);
  assert.equal(config.mcp.postyard.url, "https://api.postyard.dev/mcp");
  assert.deepEqual(config.permission, { "*": "ask", ...Object.fromEntries(SEND.map((n) => [n, "deny"])) });
});
