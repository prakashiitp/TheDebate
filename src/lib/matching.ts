import { supabase } from './supabase'

export type SelectedSide = 'side_a' | 'side_b'

export type QueueEntry = {
  id: string
  user_id: string
  topic_id: string
  selected_side: SelectedSide
  status: 'waiting' | 'matched' | 'cancelled'
  created_at: string
  matched_at: string | null
  matched_user_id?: string | null
  session_id?: string | null
}

export type MatchResult = {
  matched: boolean
  opponent_user_id: string | null
  opponent_queue_id: string | null
  session_id: string | null
}

export async function joinQueue(
  topicId: string,
  selectedSide: SelectedSide
): Promise<QueueEntry> {
  const { data: userData, error: authError } =
    await supabase.auth.getUser()

  if (authError) throw authError

  const user = userData.user

  if (!user) {
    throw new Error('Guest session not found. Please refresh.')
  }

  const { data: existing, error: fetchError } = await supabase
    .from('matchmaking_queue')
    .select('*')
    .eq('user_id', user.id)
    .eq('status', 'waiting')
    .maybeSingle()

  if (fetchError) throw fetchError

  if (existing) {
    if (
      existing.topic_id === topicId &&
      existing.selected_side === selectedSide
    ) {
      return existing as QueueEntry
    }

    throw new Error(
      'You are already waiting in another matchmaking queue.'
    )
  }

  const { data, error } = await supabase
    .from('matchmaking_queue')
    .insert({
      user_id: user.id,
      topic_id: topicId,
      selected_side: selectedSide,
      status: 'waiting',
    })
    .select()
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('You are already in a matchmaking queue.')
    }

    throw error
  }

  return data as QueueEntry
}

export async function tryMatchmaking(): Promise<MatchResult> {
  const { data, error } = await supabase.rpc('try_matchmaking')

  if (error) throw error

  const result = Array.isArray(data) ? data[0] : data

  if (!result) {
    return {
      matched: false,
      opponent_user_id: null,
      opponent_queue_id: null,
      session_id: null,
    }
  }

  return result as MatchResult
}

export async function checkMatchStatus(): Promise<MatchResult> {
  return tryMatchmaking()
}

export async function getMyQueueEntry(): Promise<QueueEntry | null> {
  const { data: userData, error: authError } =
    await supabase.auth.getUser()

  if (authError) throw authError

  if (!userData.user) return null

  const { data, error } = await supabase
    .from('matchmaking_queue')
    .select('*')
    .eq('user_id', userData.user.id)
    .eq('status', 'waiting')
    .maybeSingle()

  if (error) throw error

  return data as QueueEntry | null
}

export async function cancelQueue(): Promise<void> {
  const { data: userData, error: authError } =
    await supabase.auth.getUser()

  if (authError) throw authError

  if (!userData.user) {
    throw new Error('Guest session not found.')
  }

  const { error } = await supabase
    .from('matchmaking_queue')
    .delete()
    .eq('user_id', userData.user.id)
    .eq('status', 'waiting')

  if (error) throw error
}
