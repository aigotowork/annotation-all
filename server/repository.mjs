import { DatabaseSync } from "node:sqlite";
import { decodeBinaries, encodeBinaries } from "../extension/infrastructure/stored-binaries.js";
import { Submission, SubmissionError } from "./submission.mjs";
import { ResourceAddress } from "../extension/domain/resource-address.js";
import { AgentTasks } from "./agent-tasks.mjs";

export class SqliteResourceRepository {
  #db;
  #queue = Promise.resolve();

  constructor(filename) {
    this.#db = new DatabaseSync(filename);
    this.#db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS roots (
        root_id TEXT PRIMARY KEY NOT NULL,
        header TEXT NOT NULL,
        resource TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS receipts (
        key TEXT PRIMARY KEY NOT NULL, request_hash TEXT NOT NULL, response TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS binaries (
        root_id TEXT NOT NULL, slot INTEGER NOT NULL, bytes BLOB NOT NULL,
        PRIMARY KEY (root_id, slot)
      );
      CREATE TABLE IF NOT EXISTS submissions (id TEXT PRIMARY KEY NOT NULL, snapshot TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS submission_version ON submissions(json_extract(snapshot, '$.rootId'), json_extract(snapshot, '$.stamp'));
      CREATE TABLE IF NOT EXISTS submission_blobs (hash TEXT PRIMARY KEY NOT NULL, bytes BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS collaboration_replies (
        submission_id TEXT NOT NULL, request_id TEXT NOT NULL, feedback_id TEXT NOT NULL, reply TEXT NOT NULL,
        PRIMARY KEY (submission_id, request_id)
      );
      CREATE INDEX IF NOT EXISTS collaboration_replies_feedback ON collaboration_replies(feedback_id);
    `);
    this.#migrateRootHeaders();
    this.agentTasks = new AgentTasks(this.#db, this);
  }

  #migrateRootHeaders() {
    const rows = this.#db.prepare("SELECT root_id, header, resource FROM roots").all();
    const update = this.#db.prepare("UPDATE roots SET header = ? WHERE root_id = ?");
    for (const { root_id, header, resource } of rows) {
      try {
        const parsed = JSON.parse(header);
        if (parsed?.header?.kind !== "page-feedback" || parsed.header.feedbackSummary) continue;
        const stored = JSON.parse(resource);
        const first = stored.relations?.find(({ kind, resource: child }) => kind === "owns" && child?.kind === "annotation")?.resource?.data?.body;
        if (typeof first === "string" && first.trim()) {
          parsed.header.feedbackSummary = first.trim().split("\n")[0].slice(0, 120);
          update.run(JSON.stringify(parsed), root_id);
        }
      } catch { /* skip malformed historical rows */ }
    }
  }

  #get(sql, ...args) { return this.#db.prepare(sql).get(...args); }
  #run(sql, ...args) { return this.#db.prepare(sql).run(...args); }

  #decode(id, json) {
    return decodeBinaries(JSON.parse(json), (slot) => {
      const { bytes } = this.#get("SELECT bytes FROM binaries WHERE root_id = ? AND slot = ?", id, slot);
      return Buffer.from(bytes).toString("base64");
    });
  }

  #encode(id, value) {
    this.#run("DELETE FROM binaries WHERE root_id = ?", id);
    let slot = 0;
    return JSON.stringify(encodeBinaries(value, (base64) => {
      this.#run("INSERT INTO binaries (root_id, slot, bytes) VALUES (?, ?, ?)", id, slot, Buffer.from(base64, "base64"));
      return slot++;
    }));
  }

  close() { this.#db.close(); }

  // One request owns this connection until its library operations and receipt settle.
  request(write, operation) {
    const result = this.#queue.then(async () => {
      this.#db.exec(write ? "BEGIN IMMEDIATE" : "BEGIN");
      try {
        const result = await operation();
        this.#db.exec("COMMIT");
        return result;
      } catch (error) {
        this.#db.exec("ROLLBACK");
        throw error;
      }
    });
    this.#queue = result.catch(() => {});
    return result;
  }

  receipt(key) {
    return this.#get("SELECT request_hash, response FROM receipts WHERE key = ?", key);
  }

  recordReceipt(key, hash, response) {
    this.#run("INSERT INTO receipts (key, request_hash, response) VALUES (?, ?, ?)", key, hash, response);
  }

  clearReceipts() { this.#db.exec("DELETE FROM receipts"); }

  submission(id) {
    const row = this.#get("SELECT snapshot FROM submissions WHERE id = ?", id);
    return row && JSON.parse(row.snapshot);
  }

  settingValue(key) {
    const row = this.#get("SELECT value FROM settings WHERE key = ?", key);
    return row && this.#decode(`setting:${key}`, row.value);
  }

  #version(rootId, stamp) {
    return this.#get(`SELECT id, json_extract(snapshot, '$.createdAt') AS createdAt,
      json_extract(snapshot, '$.sharing') AS sharing, json_extract(snapshot, '$.feedback') AS feedback
      FROM submissions WHERE json_extract(snapshot, '$.rootId') = ? AND json_extract(snapshot, '$.stamp') = ?`, rootId, stamp);
  }

  #delivery(rootId, stamp, sharing) {
    const row = this.#version(rootId, stamp);
    if (!row) return null;
    const previous = JSON.parse(row.sharing);
    if (sharing && previous && (sharing.images !== previous.images || sharing.react !== previous.react)) {
      throw new SubmissionError(409, "VERSION_CONFLICT", "该版本已按其他发送范围提交，请刷新交付状态");
    }
    const task = this.agentTasks.readBySubmission(row.id);
    const artifacts = this.agentTasks.artifactsBySubmission(row.id);
    return { id: row.id, stamp, createdAt: row.createdAt, replies: this.replies(row.id), ...(artifacts.length && { artifacts }), ...(task && { task }) };
  }

  #feedbackReplies(rootId, stamp) {
    const row = this.#version(rootId, stamp);
    if (!row) return;
    const paths = new Map(JSON.parse(row.feedback).map(({ id, address }) => [id, ResourceAddress.from(address).key]));
    const grouped = new Map();
    for (const reply of this.replies(row.id)) {
      const path = paths.get(reply.feedbackId);
      if (!grouped.has(path)) grouped.set(path, []);
      grouped.get(path).push(reply);
    }
    return grouped;
  }

  attachment(hash) {
    const row = this.#get("SELECT bytes FROM submission_blobs WHERE hash = ?", hash);
    return row ? Buffer.from(row.bytes) : null;
  }

  storeBlob(hash, bytes) {
    this.#run("INSERT OR IGNORE INTO submission_blobs VALUES (?, ?)", hash, bytes);
  }

  replies(id) {
    return this.#db.prepare("SELECT reply FROM collaboration_replies WHERE submission_id = ? ORDER BY rowid")
      .all(id).map(({ reply }) => JSON.parse(reply));
  }

  reply(value) {
    const previous = this.#get("SELECT reply FROM collaboration_replies WHERE submission_id = ? AND request_id = ?", value.id, value.requestId);
    if (previous) {
      const { createdAt, ...saved } = JSON.parse(previous.reply);
      if (JSON.stringify(saved) !== JSON.stringify(value)) throw new Error("Reply request ID already used");
      return { ...saved, createdAt };
    }
    const reply = { ...value, createdAt: new Date().toISOString() };
    this.#run("INSERT INTO collaboration_replies VALUES (?, ?, ?, ?)", value.id, value.requestId, value.feedbackId, JSON.stringify(reply));
    return reply;
  }

  // ResourceLibrary is called inside request(); it shares that transaction.
  async transact(_mode, operation) {
    const read = (sql, key, column, decode = JSON.parse) => {
      const row = this.#get(sql, key);
      return row && decode(row[column]);
    };
    const setting = (key, ...values) => {
      const binaryOwner = `setting:${key}`;
      if (!values.length) return this.settingValue(key);
      if (values[0] === null) {
        this.#run("DELETE FROM binaries WHERE root_id = ?", binaryOwner);
        this.#run("DELETE FROM settings WHERE key = ?", key);
      } else this.#run("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", key, this.#encode(binaryOwner, values[0]));
    };
    return operation({
      feedbackReplies: (rootId, stamp) => this.#feedbackReplies(rootId, stamp),
      delivery: (rootId, stamp, sharing) => this.#delivery(rootId, stamp, sharing),
      taskSummaries: () => this.agentTasks.summariesByRoot(),
      agentTaskDecision: (id, decision) => this.agentTasks.decide(id, decision),
      previewSubmission: (value, resource) => Submission.preview(value, resource),
      submission: (value, resource) => {
        const snapshot = Submission.publish(value, resource, (hash, bytes) =>
          this.#run("INSERT OR IGNORE INTO submission_blobs VALUES (?, ?)", hash, bytes));
        this.#run("INSERT INTO submissions VALUES (?, ?)", value.id, JSON.stringify(snapshot));
        this.agentTasks.enqueue(snapshot);
      },
      headers: () => this.#db.prepare("SELECT header FROM roots").all().map(({ header }) => JSON.parse(header)),
      header: (id) => read("SELECT header FROM roots WHERE root_id = ?", id, "header"),
      get: (id) => read("SELECT resource FROM roots WHERE root_id = ?", id, "resource", (json) => this.#decode(id, json)),
      put: (header, resource) => {
        this.#run("INSERT OR REPLACE INTO roots (root_id, header, resource) VALUES (?, ?, ?)",
          header.rootId, JSON.stringify(header), this.#encode(header.rootId, resource));
      },
      remove: (id) => {
        this.#run("DELETE FROM binaries WHERE root_id = ?", id);
        this.#run("DELETE FROM roots WHERE root_id = ?", id);
      },
      setting,
      settings: (prefix) => this.#db.prepare("SELECT key, value FROM settings WHERE key >= ? AND key < ? ORDER BY key")
        .all(prefix, prefix + "\uffff").map(({ key, value }) => [key, this.#decode(`setting:${key}`, value)]),
    });
  }
}
