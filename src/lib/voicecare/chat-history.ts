export interface ChatMessage { role: "user" | "assistant"; content: string }
export interface HistoryRepository {
  create(messages: ChatMessage[]): Promise<string>;
  update(id: string, messages: ChatMessage[]): Promise<void>;
  remove(id: string): Promise<void>;
}

/** Serializes saves; ending waits for pending writes and rejects late stream saves. */
export class ChatHistory {
  private queue: Promise<void> = Promise.resolve();
  private closing = false;
  constructor(private repository: HistoryRepository, private id: string | null) {}

  save(messages: ChatMessage[]): Promise<void> {
    if (this.closing) return Promise.resolve();
    const snapshot = messages.map((m) => ({ ...m }));
    const operation = this.queue.then(async () => {
      if (this.id) await this.repository.update(this.id, snapshot);
      else this.id = await this.repository.create(snapshot);
    });
    this.queue = operation.catch(() => undefined);
    return operation;
  }

  async end(): Promise<void> {
    this.closing = true;
    await this.queue;
    try {
      if (this.id) await this.repository.remove(this.id);
      this.id = null;
    } finally {
      this.closing = false;
    }
  }
}