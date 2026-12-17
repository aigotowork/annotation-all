#!/usr/bin/env node
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { resolve } from "node:path";
import { createLibraryServer } from "../server/index.mjs";
import { lanAddress } from "../server/agent-api.mjs";

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const eq = arg.indexOf("=");
      if (eq > 2) {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("--")) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, flags };
}

function localLanIp() {
  return Object.values(networkInterfaces())
    .flat()
    .find((item) => item && item.family === "IPv4" && !item.internal && lanAddress(item.address))?.address ?? null;
}

function printHelp() {
  console.log(`Annotation All CLI — Web 视觉反馈与 Agent 验证闭环基础设施

用法:
  annotation-all start [--host 127.0.0.1] [--port 4400] [--db <sqlite-path>]
      启动控制中心与本机协作服务，并打印访问地址与自托管指南地址。

  annotation-all doctor [--url http://127.0.0.1:4400]
      全链路体检：检查 Node 版本、服务连通性、OpenCode 配对、应用绑定目录与自托管指南。

  annotation-all init [--app-id com.example.app] [--name "My App"] [--project-id ""]
      生成前端页面可直接粘贴的 window.appinfo 身份声明片段。

  annotation-all guides [--url http://127.0.0.1:4400] [id]
      查看服务端自托管的 Agent 指南列表，或直接输出指定指南全文（如 resolver / operator / target-contract）。

  annotation-all bind --app-id <id> --name <displayName> [--project-id <subId>] [--dir <path>] [--engine <engineId>] [--agent <agentId>] [--url http://127.0.0.1:4400]
      在已配对 OpenCode 的控制中心中自动匹配项目并添加/更新应用路由绑定。

  annotation-all review <targetUrl> [--focus "..."] [--context "..."] [--url http://127.0.0.1:4400] [--run]
      从控制中心生成零上下文页面视觉审查 Prompt；附加 --run 时直接调用本机 opencode run 执行审查。
`);
}

async function fetchJson(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(8000) });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error?.message || `HTTP ${response.status}`);
  }
  return payload?.value;
}

async function cmdStart(flags) {
  const host = String(flags.host || process.env.HOST || "127.0.0.1");
  const port = Number(flags.port || process.env.ANNOTATION_PORT || 4400);
  const db = String(flags.db || process.env.ANNOTATION_DB || "annotation-library.sqlite");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error("错误: --port 必须是 1–65535 之间的整数");
    process.exit(1);
  }
  const server = createLibraryServer({ filename: db });
  server.listen(port, host, () => {
    const lan = host === "0.0.0.0" || host === "::" ? localLanIp() : (lanAddress(host) ? host : null);
    const primaryHost = lan || (host === "0.0.0.0" ? "127.0.0.1" : host);
    console.log(`Annotation All 控制中心: http://${primaryHost}:${port}/library/`);
    if (lan && host === "0.0.0.0") {
      console.log(`本机回环地址:           http://127.0.0.1:${port}/library/`);
    }
    console.log(`自托管 Agent 指南:      http://${primaryHost}:${port}/api/v1/agent/guides`);
    console.log(`SQLite 数据文件:        ${resolve(db)}`);
  });
}

async function cmdDoctor(flags) {
  const baseUrl = String(flags.url || process.env.ANNOTATION_URL || "http://127.0.0.1:4400").replace(/\/+$/, "");
  const checks = [];
  const ok = (name, detail) => checks.push({ status: "OK", name, detail });
  const warn = (name, detail) => checks.push({ status: "WARN", name, detail });
  const fail = (name, detail) => checks.push({ status: "FAIL", name, detail });

  const major = Number(process.versions.node.split(".")[0]);
  if (major >= 24) ok("Node.js 运行时", `v${process.versions.node}`);
  else fail("Node.js 运行时", `当前 v${process.versions.node}，需要 Node.js 24+`);

  let overview = null;
  try {
    overview = await fetchJson(`${baseUrl}/api/v1/opencode/overview`);
    ok("控制中心服务", `${baseUrl} 可达`);
  } catch (error) {
    fail("控制中心服务", `${baseUrl} 不可达 (${error.message})。请运行: annotation-all start --host 0.0.0.0`);
  }

  if (overview) {
    if (overview.config?.paired) {
      ok("OpenCode 配对", `${overview.config.url} · 自动派发${overview.config.enabled ? "已开启" : "已暂停"}`);
    } else {
      warn("OpenCode 配对", `尚未配对（仍可使用「复制 Agent 任务包」配合外部 Agent；如需自动派发请访问 ${baseUrl}/library/ → 应用与路由）`);
    }

    const bindings = overview.bindings ?? [];
    if (bindings.length > 0) {
      const localBindings = bindings.filter((item) => existsSync(item.workingDirectory));
      const remoteBindings = bindings.filter((item) => !existsSync(item.workingDirectory));
      if (remoteBindings.length === 0) {
        ok("应用路由绑定", `${bindings.length} 个已绑定应用，工作目录均存在`);
      } else if (localBindings.length === 0) {
        ok("应用路由绑定", `${bindings.length} 个已绑定应用由远程 OpenCode 主机管理`);
      } else {
        warn("应用路由绑定", `${localBindings.length} 个本机工作目录可见，${remoteBindings.length} 个由远程 OpenCode 主机管理`);
      }
    } else {
      warn("应用路由绑定", "尚未绑定任何应用；运行 annotation-all bind 或在控制中心「应用与路由」添加");
    }

    const counts = overview.stats?.counts ?? {};
    const summary = Object.entries(counts).map(([k, v]) => `${k}:${v}`).join(", ") || "暂无任务";
    ok("任务状态总览", `共 ${overview.stats?.total ?? 0} 项 (${summary})`);
  }

  try {
    const guides = await fetchJson(`${baseUrl}/api/v1/agent/guides`);
    ok("自托管 Agent 指南", `${guides.guides.length} 篇 (${guides.guides.map((g) => g.id).join(", ")})`);
  } catch (error) {
    fail("自托管 Agent 指南", `拉取失败 (${error.message})`);
  }

  let hasFailure = false;
  for (const item of checks) {
    const icon = item.status === "OK" ? "[OK]" : item.status === "WARN" ? "[WARN]" : "[FAIL]";
    console.log(`${icon} ${item.name}: ${item.detail}`);
    if (item.status === "FAIL") hasFailure = true;
  }
  if (hasFailure) process.exitCode = 1;
}

function cmdInit(flags) {
  const appId = String(flags["app-id"] || "com.example.my-app");
  const displayName = String(flags.name || "My Web App");
  const projectId = String(flags["project-id"] || "");
  console.log(`// 将以下代码放入应用入口脚本或 HTML <head>（推荐在入口 JS 中声明以兼容严格 CSP）：
window.appinfo = {
  schemaVersion: 1,
  appId: ${JSON.stringify(appId)},
  displayName: ${JSON.stringify(displayName)},${projectId ? `
  projectId: ${JSON.stringify(projectId)},` : ""}
};`);
}

async function cmdGuides(positionals, flags) {
  const baseUrl = String(flags.url || process.env.ANNOTATION_URL || "http://127.0.0.1:4400").replace(/\/+$/, "");
  const target = positionals[1];
  if (!target) {
    const catalog = await fetchJson(`${baseUrl}/api/v1/agent/guides`);
    console.log(`自托管指南索引 (${catalog.guidesUrl}):`);
    for (const item of catalog.guides) {
      console.log(`- ${item.id.padEnd(16)} ${item.rawUrl}`);
      console.log(`  ${item.description}`);
    }
    return;
  }
  const guide = await fetchJson(`${baseUrl}/api/v1/agent/guides/${encodeURIComponent(target)}`);
  process.stdout.write(guide.content);
}

async function cmdBind(flags) {
  const baseUrl = String(flags.url || process.env.ANNOTATION_URL || "http://127.0.0.1:4400").replace(/\/+$/, "");
  const appId = String(flags["app-id"] || "").trim();
  const displayName = String(flags.name || "").trim();
  const projectId = String(flags["project-id"] || "").trim();
  const workingDirectory = resolve(String(flags.dir || process.cwd()));
  const preferredAgentId = String(flags.agent || "build").trim();
  const engineId = String(flags.engine || "").trim();
  if (!appId || !displayName) {
    console.error("错误: 请提供 --app-id 与 --name");
    process.exit(1);
  }
  const overview = await fetchJson(`${baseUrl}/api/v1/opencode/overview`);
  if (!overview.config?.paired) {
    console.error(`错误: 控制中心 (${baseUrl}) 尚未配对 OpenCode，请先在「应用与路由」完成配对`);
    process.exit(1);
  }
  const discovery = await fetchJson(`${baseUrl}/api/v1/opencode/test`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ paired: true, ...(engineId ? { engineId } : {}) }),
  });
  const project = discovery.projects.find((p) => p.id === flags["opencode-project"]) ??
    discovery.projects.find((p) => workingDirectory.endsWith(`/${p.name}`)) ??
    (discovery.projects.length === 1 ? discovery.projects[0] : null);
  if (!project) {
    console.error("错误: 无法自动匹配 OpenCode 项目，请通过 --opencode-project 指定。可选项目:");
    for (const item of discovery.projects) console.error(`  - ${item.id} (${item.name})`);
    process.exit(1);
  }
  const agents = await fetchJson(`${baseUrl}/api/v1/opencode/agents`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ paired: true, ...(engineId ? { engineId } : {}), projectId: project.id }),
  });
  const agent = agents.find((a) => a.id === preferredAgentId) ?? agents[0];
  if (!agent) {
    console.error(`错误: OpenCode 项目 ${project.name} 下没有可用主控 Agent`);
    process.exit(1);
  }
  const existing = (overview.bindings ?? []).filter(
    (b) => !(b.appId === appId && (b.projectId ?? "") === projectId),
  );
  const nextBinding = {
    appId,
    projectId,
    displayName,
    ...(engineId ? { engineId } : {}),
    openCodeProjectId: project.id,
    workingDirectory,
    agentId: agent.id,
  };
  const saved = await fetchJson(`${baseUrl}/api/v1/opencode/bindings`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ bindings: [...existing, nextBinding] }),
  });
  console.log(`已绑定 ${displayName} (${appId}${projectId ? `/${projectId}` : ""}) -> ${project.name} · ${agent.name} · ${workingDirectory}`);
  console.log(`当前总绑定数: ${saved.length}`);
}

async function cmdReview(positionals, flags) {
  const baseUrl = String(flags.url || process.env.ANNOTATION_URL || "http://127.0.0.1:4400").replace(/\/+$/, "");
  const targetUrl = String(positionals[1] || flags.target || "").trim();
  if (!targetUrl) {
    console.error("错误: 请提供待审查页面 URL，例如 annotation-all review http://192.168.10.4:8765/");
    process.exit(1);
  }
  const query = new URLSearchParams({ url: targetUrl });
  if (typeof flags.focus === "string" && flags.focus.trim()) query.set("focus", flags.focus.trim());
  if (typeof flags.context === "string" && flags.context.trim()) query.set("context", flags.context.trim());
  const data = await fetchJson(`${baseUrl}/api/v1/agent/review-prompt?${query.toString()}`);
  if (!flags.run) {
    process.stdout.write(`${data.prompt}\n`);
    return;
  }
  const bin = process.env.OPENCODE_BIN || (process.platform === "win32" ? "opencode.exe" : "opencode");
  const child = spawn(bin, ["run", "--auto", "--title", `Annotation All Review · ${targetUrl}`, data.prompt], {
    stdio: "inherit",
  });
  await new Promise((resolveDone, rejectDone) => {
    child.on("error", rejectDone);
    child.on("exit", (code) => {
      if (code && code !== 0) process.exitCode = code;
      resolveDone();
    });
  });
}

const { positionals, flags } = parseArgs(process.argv.slice(2));
const command = positionals[0];

if (!command || command === "help" || flags.help || flags.h) {
  printHelp();
} else if (command === "start") {
  await cmdStart(flags);
} else if (command === "doctor") {
  await cmdDoctor(flags);
} else if (command === "init") {
  cmdInit(flags);
} else if (command === "guides") {
  await cmdGuides(positionals, flags);
} else if (command === "bind") {
  await cmdBind(flags);
} else if (command === "review") {
  await cmdReview(positionals, flags);
} else {
  console.error(`未知命令: ${command}`);
  printHelp();
  process.exitCode = 1;
}
