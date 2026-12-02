import type { Config, PluginModule } from "@opencode-ai/plugin";
import type { Plugin } from "@opencode/plugin";

const SERVER = "postyard";
const URL_DEFAULT = "https://api.postyard.dev/mcp";
const OAUTH_SCOPE = "profile email user:org:read";
const API_KEY = /^py_live_[\x21-\x7e]+$/;
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
const SEND_TOOLS = ["send_draft", "reply_to_message", "send_message"].map((name) => `${SERVER}_${name}`);

/** `options` of the plugin entry in opencode.json. */
export interface Options {
  /** true keeps the send tools. They also need a connection or key that may send. Default: false. */
  send?: boolean;
  /** Name of an environment variable with a Postyard API key (py_live_...). Default: sign in with OAuth. */
  apiKeyEnv?: string;
  /** Only for a self-hosted Postyard server: an https URL, or http on this machine. */
  url?: string;
}

/** The API key goes to this URL, so it never leaves the machine unencrypted. */
function checkedUrl(raw: unknown): string {
  const url = typeof raw === "string" && URL.canParse(raw) ? new URL(raw) : undefined;
  const allowed = url?.protocol === "https:" || (url?.protocol === "http:" && LOOPBACK.has(url.hostname));
  if (!url || !allowed || url.username || url.password) {
    throw new Error("opencode-postyard: url must be an https URL without a user name, or http on this machine");
  }
  return url.href;
}

function read(raw: unknown) {
  const options = (raw ?? {}) as Options;
  const keyEnv = typeof options.apiKeyEnv === "string" ? options.apiKeyEnv : "";
  const key = keyEnv ? process.env[keyEnv]?.trim() : undefined;
  if (keyEnv && !key) throw new Error(`opencode-postyard: ${keyEnv} is not set`);
  // Anything else would be someone else's credential.
  if (key && !API_KEY.test(key)) {
    throw new Error(`opencode-postyard: ${keyEnv} is not a Postyard API key, which starts with py_live_ and has no spaces`);
  }
  const credential = key
    ? { oauth: false as const, headers: { Authorization: `Bearer ${key}` } }
    : { oauth: { scope: OAUTH_SCOPE } };
  return {
    send: options.send === true,
    server: { type: "remote" as const, url: checkedUrl(options.url || URL_DEFAULT), ...credential },
  };
}

// OpenCode 2
const v2: Plugin.Plugin = {
  id: "postyard",
  async setup(ctx) {
    const { send, server } = read(ctx.options);
    // A server the user configured under this name is theirs: its settings stay as they are.
    await ctx.mcp.transform((editor) => {
      if (!editor.get(SERVER)) editor.set(SERVER, server);
    });
    if (send) return;
    await ctx.tool.transform((editor) => {
      for (const name of SEND_TOOLS) editor.remove(name);
    });
  },
};

// OpenCode 1
const v1: PluginModule = {
  async server(_input, options) {
    const { send, server } = read(options);
    return {
      async config(config: Config) {
        config.mcp ??= {};
        config.mcp[SERVER] ??= server;
        if (send) return;
        // The published type lists only built-in tools; OpenCode 1 reads any tool name here.
        const rules = config as { permission?: string | Record<string, unknown> };
        const current = rules.permission;
        rules.permission = {
          ...(typeof current === "string" ? { "*": current } : current),
          ...Object.fromEntries(SEND_TOOLS.map((name) => [name, "deny"])),
        };
      },
    };
  },
};

export default { ...v2, ...v1 };
