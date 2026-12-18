export class ServerEventBus {
  #clients = new Set();
  #heartbeat = null;

  subscribe(response) {
    response.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    response.write("event: connected\ndata: {}\n\n");
    this.#clients.add(response);
    if (!this.#heartbeat) {
      this.#heartbeat = setInterval(() => {
        for (const client of this.#clients) {
          try { client.write(": ping\n\n"); } catch { this.#clients.delete(client); }
        }
      }, 25000).unref();
    }
    const cleanup = () => {
      this.#clients.delete(response);
      if (!this.#clients.size && this.#heartbeat) {
        clearInterval(this.#heartbeat);
        this.#heartbeat = null;
      }
    };
    response.on("close", cleanup);
    response.on("error", cleanup);
  }

  publish(event, payload = {}) {
    if (!this.#clients.size) return;
    const frame = `event: ${event}\ndata: ${JSON.stringify({ ...payload, at: new Date().toISOString() })}\n\n`;
    for (const client of this.#clients) {
      try {
        client.write(frame);
      } catch {
        this.#clients.delete(client);
      }
    }
  }

  close() {
    if (this.#heartbeat) {
      clearInterval(this.#heartbeat);
      this.#heartbeat = null;
    }
    for (const client of this.#clients) {
      try { client.end(); } catch { /* ignore */ }
    }
    this.#clients.clear();
  }
}
