import { supabase } from "@/integrations/supabase/client";
import { ChatHistory, type ChatMessage } from "./chat-history";

export async function loadChatHistory() {
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) throw new Error("Please sign in again.");
  const { data, error } = await supabase.from("chat_conversations").select("id, messages")
    .eq("user_id", auth.user.id).maybeSingle();
  if (error) throw new Error("Couldn't load your chat. Please retry.");
  return { userId: auth.user.id, id: data?.id ?? null, messages: (data?.messages ?? []) as unknown as ChatMessage[] };
}

export function createChatHistory(userId: string, id: string | null) {
  return new ChatHistory({
    async create(messages) {
      const { data, error } = await supabase.from("chat_conversations")
        .insert({ user_id: userId, messages: messages.map((m) => ({ ...m })) }).select("id").single();
      if (error) throw error;
      return data.id;
    },
    async update(conversationId, messages) {
      const { data, error } = await supabase.from("chat_conversations")
        .update({ messages: messages.map((m) => ({ ...m })) }).eq("id", conversationId)
        .eq("user_id", userId).select("id").single();
      if (error || !data) throw error ?? new Error("Chat has ended.");
    },
    async remove(conversationId) {
      const { error } = await supabase.from("chat_conversations").delete()
        .eq("id", conversationId).eq("user_id", userId);
      if (error) throw error;
    },
  }, id);
}