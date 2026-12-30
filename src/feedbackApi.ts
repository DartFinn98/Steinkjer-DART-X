import type { SupabaseClient } from '@supabase/supabase-js'

export type FeedbackCategory = 'suggestion' | 'problem'

export type Feedback = {
  id: string
  category: FeedbackCategory
  message: string
  contact: string | null
  created_at: string
}

export async function submitFeedback(client: SupabaseClient, category: FeedbackCategory, message: string, contact: string): Promise<void> {
  const cleanedMessage = message.trim()
  const cleanedContact = contact.trim()
  if (!['suggestion', 'problem'].includes(category) || cleanedMessage.length < 10 || cleanedMessage.length > 2000 || cleanedContact.length > 120) {
    throw new Error('Skriv en melding på 10–2000 tegn og kontaktinformasjon på maks 120 tegn.')
  }
  const { error } = await client.rpc('submit_feedback', {
    feedback_category: category,
    feedback_message: cleanedMessage,
    feedback_contact: cleanedContact || null,
  })
  if (error) throw error
}

export async function loadFeedback(client: SupabaseClient): Promise<Feedback[]> {
  const { data, error } = await client.from('site_feedback')
    .select('id, category, message, contact, created_at')
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) throw error
  return data ?? []
}

export async function deleteFeedback(client: SupabaseClient, id: string): Promise<void> {
  const { data, error } = await client.from('site_feedback').delete().eq('id', id).select('id').maybeSingle()
  if (error) throw error
  if (!data) throw new Error('Tilbakemeldingen kunne ikke slettes. Oppdater listen og prøv igjen.')
}
