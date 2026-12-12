import { createElement } from "react";
import { resourceTypes } from "../../extension/domain/resource-types.js";
import { IconCopyAnimated, IconEye } from "../design-system/index.ts";
import { addressKey } from "../catalog.jsx";

function createLinkIcon(size = 14) {
  return createElement(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 16 16",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "1.5",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true",
    },
    createElement("path", { d: "M6.5 9.5l3-3" }),
    createElement("path", { d: "M8.75 4.25l1.25-1.25a2.475 2.475 0 0 1 3.5 3.5l-1.25 1.25" }),
    createElement("path", { d: "M7.25 11.75L6 13a2.475 2.475 0 0 1-3.5-3.5l1.25-1.25" }),
  );
}

function createTargetIcon(size = 14) {
  return createElement(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 16 16",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "1.5",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true",
    },
    createElement("circle", { cx: "8", cy: "8", r: "5.5" }),
    createElement("circle", { cx: "8", cy: "8", r: "2.25" }),
    createElement("path", { d: "M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5" }),
  );
}

/**
 * Presentation model mapping ResourceEditor state into typed ActionDescriptor[]
 * for AdaptiveActionBar and compact identity/status descriptors.
 */
export class ResourceEditorActionModel {
  #editor;
  #busy;
  #actions;
  #setPicker;
  #downloads;
  #copied;
  #previewOpen;
  #onTogglePreview;

  constructor(
    editor,
    {
      busy = false,
      actions,
      setPicker,
      downloads,
      copied = false,
      previewOpen = false,
      onTogglePreview,
    },
  ) {
    this.#editor = editor;
    this.#busy = Boolean(busy);
    this.#actions = actions;
    this.#setPicker = setPicker;
    this.#downloads = downloads;
    this.#copied = Boolean(copied);
    this.#previewOpen = Boolean(previewOpen);
    this.#onTogglePreview = onTogglePreview;
  }

  getHeading() {
    const { address, resource, snapshot } = this.#editor;
    const typeLabel = resourceTypes[resource.kind].label;
    const rawTitle =
      resource.data?.title ||
      resource.data?.name ||
      snapshot?.title ||
      "";
    const title = typeof rawTitle === "string" ? rawTitle.trim() : "";

    if (!address) {
      return {
        addressLabel: null,
        typeLabel,
        title: title || `新建${typeLabel}`,
        fullLabel: title ? `${title} · 新建${typeLabel}` : `新建${typeLabel}`,
      };
    }
    const key = addressKey(address);
    const displayTitle = title || typeLabel;
    return {
      addressLabel: key,
      typeLabel,
      title: displayTitle,
      fullLabel: title ? `${key} · ${title}（${typeLabel}）` : `${key} · ${typeLabel}`,
    };
  }

  getStatusBadge() {
    if (this.#busy) {
      return { tone: "info", label: "处理中…", spinning: true };
    }
    if (this.#editor.stale) {
      return { tone: "warning", label: "版本冲突", spinning: false };
    }
    if (this.#editor.hasDraft) {
      return { tone: "neutral", label: "草稿未保存", spinning: false };
    }
    return null;
  }

  buildActions() {
    const editor = this.#editor;
    const busy = this.#busy;
    const actions = this.#actions;
    const setPicker = this.#setPicker;
    const { downloadBinary, downloadDraft, downloadGraph } = this.#downloads;

    const { address, owner, resource, stale, snapshot, observation, hasDraft } = editor;
    const { kind, data } = resource;
    const pageFeedback = kind === "page-feedback";
    const editableForm = kind === "annotation" || kind === "react-component";
    const parent = snapshot?.parent;
    const preview = resourceTypes[kind].preview;
    const canCopyFeedback = Boolean(address && actions.copyFeedback);
    const canPreviewMarkdown = Boolean(address && this.#onTogglePreview);

    const descriptors = [];

    const makeCopyDescriptor = (priority) => ({
      id: "copy-feedback",
      label: this.#copied ? "已复制反馈" : "复制反馈",
      ariaLabel: this.#copied ? "已复制反馈" : "复制反馈",
      tooltip: hasDraft ? "复制已保存版本的 Markdown 反馈" : "复制 Markdown 反馈给 Agent",
      icon: createElement(IconCopyAnimated, { copied: this.#copied, size: 15 }),
      priority,
      tone: priority === "primary" ? "primary" : "secondary",
      disabled: busy,
      requireTrusted: true,
      onSelect: () => actions.copyFeedback(address),
    });

    const makePreviewDescriptor = (priority) => ({
      id: "preview-markdown",
      label: this.#previewOpen ? "收起预览" : "预览 Markdown",
      ariaLabel: this.#previewOpen ? "收起预览" : "预览 Markdown",
      tooltip: this.#previewOpen ? "收起 Markdown 预览" : "预览 Agent Markdown 反馈",
      icon: createElement(IconEye, { size: 15 }),
      priority,
      tone: "secondary",
      active: this.#previewOpen,
      disabled: busy,
      requireTrusted: true,
      onSelect: () => this.#onTogglePreview(),
    });

    // 1. Unique primary action
    if (editableForm && !stale) {
      const primaryLabel = address || owner ? "保存" : "发布";
      descriptors.push({
        id: "save",
        label: primaryLabel,
        ariaLabel: primaryLabel,
        priority: "primary",
        tone: "primary",
        disabled: busy,
        loading: busy,
        requireTrusted: true,
        onSelect: () => actions.save(),
      });
    } else if (!pageFeedback && stale) {
      descriptors.push({
        id: "continue-latest",
        label: "继续编辑",
        ariaLabel: "继续编辑",
        tooltip: "基于最新版本继续编辑",
        priority: "primary",
        tone: "primary",
        disabled: busy,
        loading: busy,
        requireTrusted: true,
        onSelect: () => actions.continueLatest(),
      });
    } else if (canCopyFeedback) {
      descriptors.push(makeCopyDescriptor("primary"));
    } else if (!pageFeedback && !stale) {
      const primaryLabel = address || owner ? "保存" : "发布";
      descriptors.push({
        id: "save",
        label: primaryLabel,
        ariaLabel: primaryLabel,
        priority: "primary",
        tone: "primary",
        disabled: busy,
        loading: busy,
        requireTrusted: true,
        onSelect: () => actions.save(),
      });
    }

    // 2. High-frequency inline actions
    if (canCopyFeedback && descriptors[0]?.id !== "copy-feedback") {
      descriptors.push(makeCopyDescriptor("inline"));
    }

    if (canPreviewMarkdown && (!editableForm || stale)) {
      descriptors.push(makePreviewDescriptor("inline"));
    }

    if (!pageFeedback && !stale) {
      descriptors.push({
        id: "add-reference",
        label: "添加引用",
        ariaLabel: "添加引用",
        tooltip: "添加引用",
        icon: createLinkIcon(14),
        priority: "inline",
        tone: "secondary",
        disabled: busy,
        requireTrusted: true,
        onSelect: () => setPicker("references"),
      });

      if (kind === "annotation") {
        descriptors.push({
          id: "add-target",
          label: "添加批注目标",
          ariaLabel: "添加批注目标",
          tooltip: "添加批注目标",
          icon: createTargetIcon(14),
          priority: "inline",
          tone: "secondary",
          disabled: busy,
          requireTrusted: true,
          onSelect: () => setPicker("annotates"),
        });
      }
    }

    // 3. Secondary & management actions (overflow)
    if (canPreviewMarkdown && editableForm && !stale) {
      descriptors.push(makePreviewDescriptor("overflow"));
    }

    if (address && !pageFeedback) {
      descriptors.push({
        id: "annotate-resource",
        label: "为此素材添加批注",
        priority: "overflow",
        tone: "secondary",
        disabled: busy,
        requireTrusted: true,
        onSelect: () => actions.open({ owner: address }),
      });
    }

    if (address) {
      descriptors.push({
        id: "export",
        label: "导出",
        priority: "overflow",
        tone: "secondary",
        disabled: busy || !observation,
        requireTrusted: true,
        onSelect: () =>
          actions.run(async () =>
            downloadGraph(await observation.export(), `resource-${addressKey(address)}`),
          ),
      });
    }

    if (!stale && !pageFeedback) {
      descriptors.push({
        id: "move",
        label: "移动到…",
        priority: "overflow",
        tone: "secondary",
        disabled: busy,
        requireTrusted: true,
        onSelect: () => actions.pickMove(),
      });

      if (parent) {
        descriptors.push({
          id: "promote",
          label: "发布为独立素材",
          priority: "overflow",
          tone: "secondary",
          disabled: busy,
          requireTrusted: true,
          onSelect: () => actions.promote(),
        });
      }
    }

    if (preview) {
      descriptors.push({
        id: "download-file",
        label: "下载文件",
        priority: "overflow",
        tone: "secondary",
        disabled: busy,
        requireTrusted: true,
        onSelect: () =>
          downloadBinary(
            data.content,
            data.name || (preview === "image" ? "image.png" : "file"),
            data.mimeType,
          ),
      });
    }

    if (data.original) {
      descriptors.push({
        id: "download-original",
        label: "下载原图",
        priority: "overflow",
        tone: "secondary",
        disabled: busy,
        requireTrusted: true,
        onSelect: () =>
          downloadBinary(
            data.original.content,
            data.name || "original.png",
            data.original.mimeType,
          ),
      });
    }

    if (!address && owner) {
      descriptors.push({
        id: "back-to-owner",
        label: "返回素材",
        priority: "overflow",
        tone: "secondary",
        disabled: busy,
        requireTrusted: true,
        onSelect: () => actions.open({ address: owner }),
      });
    }

    if (address && parent) {
      descriptors.push({
        id: "open-parent",
        label: "打开上级",
        priority: "overflow",
        tone: "secondary",
        disabled: busy,
        requireTrusted: true,
        onSelect: () => actions.open({ address: parent }),
      });
    }

    if (hasDraft) {
      descriptors.push({
        id: "download-draft",
        label: "下载草稿",
        priority: "overflow",
        tone: "secondary",
        disabled: busy,
        requireTrusted: true,
        onSelect: () => downloadDraft(resource),
      });
    }

    // 4. Danger group (separated at bottom of overflow menu)
    if (hasDraft) {
      descriptors.push({
        id: "discard-draft",
        label: "放弃草稿",
        priority: "danger",
        tone: "danger",
        disabled: busy,
        requireTrusted: true,
        onSelect: () => actions.discard(),
      });
    }

    if (!stale && address) {
      descriptors.push({
        id: "delete",
        label: "删除",
        priority: "danger",
        tone: "danger",
        disabled: busy,
        requireTrusted: true,
        onSelect: () => actions.remove(),
      });
    }

    return descriptors;
  }
}
