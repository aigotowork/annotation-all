import { readFile } from "node:fs/promises";

const GUIDE_SPECS = [
  {
    id: "resolver",
    filename: "resolver.md",
    mimeType: "text/markdown; charset=utf-8",
    source: new URL("../skills/annotation-all-resolver/SKILL.md", import.meta.url),
    fallbackName: "annotation-all-resolver",
    fallbackDescription: "Process dispatched Annotation All feedback tasks, verify fixes in a real browser, and submit per-feedback reports.",
  },
  {
    id: "operator",
    filename: "operator.md",
    mimeType: "text/markdown; charset=utf-8",
    source: new URL("../skills/annotation-all-operator/SKILL.md", import.meta.url),
    fallbackName: "annotation-all-operator",
    fallbackDescription: "Operate window.annotation in the browser, pause overlay interception, inspect React trees, and create structured feedback.",
  },
  {
    id: "visual-review",
    filename: "visual-review.md",
    mimeType: "text/markdown; charset=utf-8",
    source: new URL("../skills/annotation-all-visual-review/SKILL.md", import.meta.url),
    fallbackName: "annotation-all-visual-review",
    fallbackDescription: "Visual, UX, and conceptual-model review methodology and feedback aggregation discipline.",
  },
  {
    id: "onboarding",
    filename: "onboarding.md",
    mimeType: "text/markdown; charset=utf-8",
    source: new URL("../skills/annotation-all-onboarding/SKILL.md", import.meta.url),
    fallbackName: "annotation-all-onboarding",
    fallbackDescription: "Connect any web application to Annotation All via window.appinfo, Control Center routing, and self-hosted guides.",
  },
  {
    id: "page-api",
    filename: "page-api.d.ts",
    mimeType: "text/plain; charset=utf-8",
    source: new URL("../extension/page-api.d.ts", import.meta.url),
    fallbackName: "window.annotation TypeScript Contract",
    fallbackDescription: "Complete TypeScript declaration for the browser-side window.annotation cross-world object API.",
  },
  {
    id: "target-contract",
    filename: "target-contract.md",
    mimeType: "text/markdown; charset=utf-8",
    source: new URL("../docs/contracts/target-evidence-contract.md", import.meta.url),
    fallbackName: "Target & Evidence Contract",
    fallbackDescription: "Unified surface-agnostic contract for DOM, React, future frameworks, Canvas scenes, and Before/After verification artifacts.",
  },
  {
    id: "inspect",
    filename: "inspect.js",
    mimeType: "text/javascript; charset=utf-8",
    sources: [
      new URL("../extension/capture/fiber-core.js", import.meta.url),
      new URL("../extension/capture/target-adapters.js", import.meta.url),
      new URL("../extension/capture/agent-inspect.js", import.meta.url),
    ],
    fallbackName: "Extension-free DOM & React Fiber Inspector",
    fallbackDescription: "Zero-dependency browser helper for extension-free Agents to capture DOM rect, details, React componentPath, source, and Fiber diagnostic trees.",
  },
];

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { meta: {}, body: raw };
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (key && value) meta[key] = value;
  }
  return { meta, body: raw.slice(match[0].length) };
}

export class AgentGuideCatalog {
  #cache = new Map();

  async #load(spec) {
    if (this.#cache.has(spec.id)) return this.#cache.get(spec.id);
    const raw = Array.isArray(spec.sources)
      ? (await Promise.all(spec.sources.map((file) => readFile(file, "utf8")))).join("\n")
      : await readFile(spec.source, "utf8");
    const { meta } = parseFrontmatter(raw);
    const entry = {
      id: spec.id,
      filename: spec.filename,
      mimeType: spec.mimeType,
      name: meta.name || spec.fallbackName,
      description: meta.description || spec.fallbackDescription,
      content: raw,
    };
    this.#cache.set(spec.id, entry);
    return entry;
  }

  async list(baseUrl) {
    const origin = baseUrl.replace(/\/+$/, "");
    const guides = await Promise.all(
      GUIDE_SPECS.map(async (spec) => {
        const entry = await this.#load(spec);
        return {
          id: entry.id,
          name: entry.name,
          description: entry.description,
          url: `${origin}/api/v1/agent/guides/${entry.id}`,
          rawUrl: `${origin}/api/v1/agent/guides/${entry.filename}`,
        };
      }),
    );
    return {
      serverUrl: origin,
      guidesUrl: `${origin}/api/v1/agent/guides`,
      guides,
    };
  }

  async get(idOrFilename, baseUrl) {
    const normalized = String(idOrFilename ?? "").trim();
    const spec = GUIDE_SPECS.find((item) => item.id === normalized || item.filename === normalized);
    if (!spec) return null;
    const entry = await this.#load(spec);
    const origin = baseUrl.replace(/\/+$/, "");
    return {
      ...entry,
      raw: normalized === spec.filename,
      url: `${origin}/api/v1/agent/guides/${entry.id}`,
      rawUrl: `${origin}/api/v1/agent/guides/${entry.filename}`,
    };
  }
}

export const agentGuideCatalog = new AgentGuideCatalog();
