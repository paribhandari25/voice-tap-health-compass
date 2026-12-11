import { describe, expect, it } from "vitest";
import { ChatHistory, type ChatMessage } from "@/lib/voicecare/chat-history";

function storage() {
  const rows = new Map<string, ChatMessage[]>();
  let count = 0;
  return { rows, repository: {
    async create(messages: ChatMessage[]) { const id = String(++count); rows.set(id, messages); return id; },
    async update(id: string, messages: ChatMessage[]) { if (!rows.has(id)) throw Error("Ended"); rows.set(id, messages); },
    async remove(id: string) { rows.delete(id); },
  } };
}
const messages: ChatMessage[] = [{ role: "user", content: "How have I changed?" }];

describe("Saved chat lifecycle", () => {
  it("keeps history when the screen is reopened and adds to it", async () => {
    const db = storage();
    await new ChatHistory(db.repository, null).save(messages);
    const restored = db.rows.get("1")!;
    const next: ChatMessage[] = [...restored, { role: "assistant", content: "Let's review your measures." }];
    await new ChatHistory(db.repository, "1").save(next);
    expect(db.rows.get("1")).toEqual(next);
  });
  it("clears only on end and does not allow queued stream saves to restore it", async () => {
    const db = storage();
    const history = new ChatHistory(db.repository, null);
    const writing = history.save(messages);
    const ending = history.end();
    await history.save([...messages, { role: "assistant", content: "Late response" }]);
    await Promise.all([writing, ending]);
    expect(db.rows.size).toBe(0);
    await history.save(messages);
    expect(db.rows.size).toBe(1);
  });
  it("leaves saved history intact when ending fails", async () => {
    const db = storage();
    const history = new ChatHistory({ ...db.repository, async remove() { throw Error("Offline"); } }, null);
    await history.save(messages);
    await expect(history.end()).rejects.toThrow("Offline");
    expect(db.rows.get("1")).toEqual(messages);
  });
});