import { AnnotationTaskClient } from "./client.js";

const PLUGIN_ID = "annotation-all";

function textResult(value) {
  return { content: [{ type: "text", text: JSON.stringify(value, null, 2) }] };
}

/**
 * OpenCode V2 server plugin for Annotation All.
 * Registers structured tools under the `annotation` namespace so agents can fetch feedback tasks,
 * download authorized screenshots/files to disk, report progress/blockers, and submit per-feedback reports.
 */
export default {
  id: PLUGIN_ID,
  async setup(ctx) {
    const client = new AnnotationTaskClient();

    await ctx.tool.transform((editor) => {
      editor.namespace({
        name: "annotation",
        description: "Read Annotation All feedback tasks, download authorized attachments, report progress, and submit per-feedback resolution reports.",
      });

      editor.add({
        name: "annotation_get_task",
        description: "Fetch an Annotation All feedback task snapshot, including Markdown feedback, feedback IDs, target appinfo, user follow-up notes, and authorized attachment hashes.",
        input: {
          type: "object",
          properties: {
            taskUrl: { type: "string", description: "The 12-character Annotation All task capability URL." },
          },
          required: ["taskUrl"],
          additionalProperties: false,
        },
        options: { namespace: "annotation", codemode: false },
        execute: async (input) => textResult(await client.getTask(input?.taskUrl)),
      });

      editor.add({
        name: "annotation_download_attachment",
        description: "Download an authorized attachment (screenshot or file) from an Annotation All task to a local file so it can be inspected directly.",
        input: {
          type: "object",
          properties: {
            taskUrl: { type: "string", description: "The Annotation All task URL." },
            hash: { type: "string", description: "The 64-character SHA-256 hash listed in submission.attachments." },
          },
          required: ["taskUrl", "hash"],
          additionalProperties: false,
        },
        options: { namespace: "annotation", codemode: false },
        execute: async (input) => textResult(await client.downloadAttachment(input?.taskUrl, input?.hash)),
      });

      editor.add({
        name: "annotation_report_progress",
        description: "Report live task progress (action='progress'), a blocker needing human input (action='blocked'), or failure (action='failed').",
        input: {
          type: "object",
          properties: {
            taskUrl: { type: "string" },
            round: { type: "integer", minimum: 1 },
            action: { type: "string", enum: ["progress", "blocked", "failed"] },
            progress: { type: "string", description: "Concise human-readable status or blocker explanation." },
            requestId: { type: "string", description: "Optional idempotency key (1-128 chars)." },
          },
          required: ["taskUrl", "round", "action", "progress"],
          additionalProperties: false,
        },
        options: { namespace: "annotation", codemode: false },
        execute: async (input) => textResult(await client.reportProgress(input?.taskUrl, input)),
      });

      editor.add({
        name: "annotation_upload_artifact",
        description: "Upload a post-fix verification screenshot (PNG/JPEG/WebP, up to 5 MiB) from local disk to the Annotation All Control Center for human Before/After review.",
        input: {
          type: "object",
          properties: {
            taskUrl: { type: "string" },
            round: { type: "integer", minimum: 1 },
            filePath: { type: "string", description: "Absolute or relative path to the local verification screenshot file." },
            caption: { type: "string", description: "Short caption describing what this verification screenshot proves." },
            feedbackId: { type: "string", description: "Optional feedback.id this screenshot specifically verifies." },
            name: { type: "string", description: "Optional display filename." },
            mimeType: { type: "string", enum: ["image/png", "image/jpeg", "image/webp"] },
            requestId: { type: "string", description: "Optional idempotency key (1-128 chars)." },
          },
          required: ["taskUrl", "round", "filePath"],
          additionalProperties: false,
        },
        options: { namespace: "annotation", codemode: false },
        execute: async (input) => textResult(await client.uploadArtifact(input?.taskUrl, input)),
      });

      editor.add({
        name: "annotation_submit_report",
        description: "Submit the final verification summary and one reply per feedback.id to move the task into human review.",
        input: {
          type: "object",
          properties: {
            taskUrl: { type: "string" },
            round: { type: "integer", minimum: 1 },
            summary: { type: "string", description: "Overall fix and verification summary." },
            replies: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  feedbackId: { type: "string" },
                  body: { type: "string" },
                },
                required: ["feedbackId", "body"],
                additionalProperties: false,
              },
              minItems: 1,
            },
            requestId: { type: "string", description: "Optional idempotency key (default auto-generated)." },
          },
          required: ["taskUrl", "round", "summary", "replies"],
          additionalProperties: false,
        },
        options: { namespace: "annotation", codemode: false },
        execute: async (input) => textResult(await client.submitReport(input?.taskUrl, input)),
      });
    });
  },
};
