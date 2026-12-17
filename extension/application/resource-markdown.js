import { ResourceAddress } from "../domain/resource-address.js";
import { Resource } from "../domain/resource.js";
import { resourceKinds } from "../domain/resource-types.js";

const inline = (value) => String(value).replace(/\s+/g, " ");
const linkLabel = (value) => inline(value).replace(/[\\\[\]]/g, "\\$&");

export class ResourceMarkdown {
  #root;
  #origin;
  #resources;
  #lines = [];
  #visited = new Set();

  constructor(entry, resources, origin) {
    this.#resources = new Map(resources.map((resource) => {
      const address = ResourceAddress.from(resource.address);
      return [address.key, { address, kind: resource.kind, relations: resource.relations, ...Resource.format(resource) }];
    }));
    this.#root = this.#resources.get(entry.key);
    this.#origin = origin;
  }

  render() {
    this.#lines = [];
    this.#visited.clear();
    const root = this.#root;
    if (root.kind === "annotation" && !root.page) this.#lines.push(`## ${this.#annotationHeading(root)}`);
    else if (root.pages) this.#lines.push("## Page Feedback");
    else if (root.page) this.#pageHeading(root.page, 2);
    else this.#lines.push(`## ${inline(this.#name(root))}`);
    if (this.#origin !== null) this.#lines.push(`[Resource API](${this.#url(root.address.key)})`);
    if (root.attachment && this.#origin !== null) this.#lines.push(this.#attachmentLink(root));

    if (root.pages) {
      const entries = this.#children(root).filter(({ edge, target }) => edge.kind === "owns" && target);
      for (const [index, page] of root.pages.entries()) {
        this.#lines.push("");
        this.#pageHeading(page, 3);
        for (const { target } of entries.filter(({ target }) => target.pageIndex === index)) this.#render(target, 4);
      }
      for (const { target } of entries) if (!this.#visited.has(target.address.key)) this.#render(target, 3);
    } else this.#render(root, 3);
    return this.#lines.join("\n");
  }

  #name(resource) { return resource.name || resourceKinds[resource.kind]; }
  #url(path) { return `${this.#origin}/api/v1/library/resources/${path}`; }
  #label(address) {
    return address.mention;
  }
  #annotationHeading(resource) {
    const primary = this.#children(resource).find(({ edge, target }) => edge.kind === "annotates" && target?.location);
    const title = inline(resource.name || primary?.target.name || "Feedback");
    const priority = inline(resource.priority ?? "").trim();
    const prefix = priority && !title.startsWith(priority) && !title.startsWith(`[${priority}]`) ? `${priority} ` : "";
    return `${resource.address.mention} ${prefix}${title}`;
  }

  #attachmentLink(resource) {
    if (this.#origin === null) return inline(this.#name(resource));
    return `[${linkLabel(this.#name(resource))}](${this.#url(resource.attachment.filename(resource.address))})`;
  }

  #pageHeading({ url, title, viewport, strokes, layout, appinfo }, depth) {
    this.#lines.push(`${"#".repeat(depth)} Page Feedback: ${inline(url)}`);
    if (appinfo?.appId) {
      const id = appinfo.projectId ? `${appinfo.appId}/${appinfo.projectId}` : appinfo.appId;
      const label = appinfo.displayName && appinfo.displayName !== appinfo.appId ? `${inline(appinfo.displayName)} (${id})` : id;
      this.#lines.push(`**App:** ${label}`);
    }
    if (title) this.#lines.push(`**Page:** ${inline(title)}`);
    if (viewport) this.#lines.push(`**Viewport:** ${viewport.width}×${viewport.height}`);
    if (strokes?.length) this.#lines.push(`**Page strokes:** ${strokes.length}`);
    if (layout?.items.length) {
      this.#lines.push(`**Layout (${layout.mode}):**`);
      const write = (parent, indent) => {
        for (const { id, kind, text, comment, rect, target } of layout.items.filter((item) => item.parent === parent)) {
          const locator = target?.locators.find(({ strategy }) => strategy === "css")?.value;
          this.#lines.push(`${indent}- ${kind === "element" ? "rearrange" : kind}: ${inline(text)} — ${rect.x}, ${rect.y}; ${rect.width}×${rect.height}${locator ? ` (${inline(locator)})` : ""}`);
          if (comment) this.#lines.push(`${indent}  **Feedback:** ${inline(comment)}`);
          write(id, indent + "  ");
        }
      };
      write(null, "");
    }
  }

  #children(resource) {
    const children = resource.relations.map((edge) => {
      const address = edge.kind === "owns" ? resource.address.child(edge.localId) : ResourceAddress.from(edge.target);
      return { edge, address, target: this.#resources.get(address.key) };
    });
    const seen = new Set(children.map(({ address }) => address.key));
    if (resource.kind === "annotation") for (const address of ResourceAddress.mentions(resource.body)) {
      if (!seen.has(address.key)) children.push({ edge: { kind: "references" }, address, target: this.#resources.get(address.key) });
    }
    return children;
  }

  #fields(resource, indent) {
    for (const [label, content] of Object.entries(resource.fields ?? {})) {
      if (content) this.#lines.push(`${indent}**${label}:** ${label === "Location" ? content : inline(content)}`);
    }
  }

  #render(resource, depth, indent = "") {
    this.#visited.add(resource.address.key);
    const children = this.#children(resource);
    const targets = new Set(children.filter(({ edge, target }) => edge.kind === "annotates" && target?.location)
      .map(({ target }) => target));
    let contentIndent = indent;
    if (resource.kind === "annotation") {
      const titledItem = !depth && (resource.name || resource.priority != null);
      if (depth && (resource !== this.#root || resource.page)) {
        this.#lines.push("", `${"#".repeat(depth)} ${this.#annotationHeading(resource)}`);
      } else if (!depth) {
        if (titledItem) this.#lines.push(`${indent}- ${this.#annotationHeading(resource)}`);
        contentIndent += "  ";
      }
      for (const target of targets) {
        this.#visited.add(target.address.key);
        this.#lines.push(`${contentIndent}${this.#label(target.address)}`);
        this.#fields(target, contentIndent);
      }
      if (resource.body || (!depth && !titledItem)) {
        const prefix = depth || titledItem ? contentIndent : `${indent}- ${this.#label(resource.address)} `;
        this.#lines.push(`${prefix}**Feedback:** ${resource.body.replace(/\n/g, `\n${contentIndent}`)}`);
      }
      for (const target of targets) {
        for (const { edge, target: child } of this.#children(target)) {
          if (edge.kind === "owns" && child && !this.#visited.has(child.address.key)) this.#render(child, 0, contentIndent + "  ");
        }
      }
    } else {
      if (resource !== this.#root) {
        if (depth) this.#lines.push("");
        const name = resource.attachment ? this.#attachmentLink(resource) : inline(this.#name(resource));
        this.#lines.push(`${indent}- ${this.#label(resource.address)} ${name}`);
        contentIndent += "  ";
      }
      this.#fields(resource, contentIndent);
      if (resource.body) this.#lines.push(`${contentIndent}${resource.body.replace(/\n/g, `\n${contentIndent}`)}`);
    }

    for (const { edge, address, target } of children) {
      if (targets.has(target) || edge.kind === "annotates") continue;
      if (edge.kind === "owns" && target && !this.#visited.has(target.address.key)) {
        this.#render(target, resource === this.#root && resource.kind === "page-feedback" ? depth : 0, contentIndent);
      } else if (edge.kind === "references") {
        if (target && !this.#visited.has(address.key)) this.#render(target, 0, contentIndent);
        else if (!target || resource.body?.includes(address.mention)) this.#lines.push(`${contentIndent}- ${target ? this.#label(address) : address.mention} ${target ? "(see above)" : "(unavailable)"}`);
      }
    }
  }
}
