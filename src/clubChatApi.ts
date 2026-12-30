import type { SupabaseClient } from '@supabase/supabase-js'

export type ChatMessage = {
  id: string
  display_name: string
  message: string
  created_at: string
}

export async function loadChatMessages(client: SupabaseClient): Promise<ChatMessage[]> {
  const { data, error } = await client.from('site_chat_messages')
    .select('id, display_name, message, created_at')
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  return (data ?? []).reverse()
}

export async function sendChatMessage(client: SupabaseClient, name: string, message: string): Promise<void> {
  const displayName = name.trim().replace(/\s+/g, ' ')
  const text = message.trim()
  if (!displayName || displayName.length > 24 || !text || text.length > 500) {
    throw new Error('Skriv et navn på 1–24 tegn og en melding på 1–500 tegn.')
  }
  const { error } = await client.rpc('send_site_chat_message', { sender_name: displayName, message_text: text })
  if (error) throw error
}

export async function deleteChatMessage(client: SupabaseClient, id: string): Promise<void> {
  const { data, error } = await client.from('site_chat_messages').delete().eq('id', id).select('id').maybeSingle()
  if (error) throw error
  if (!data) throw new Error('Meldingen kunne ikke slettes. Oppdater chatten og prøv igjen.')
}
