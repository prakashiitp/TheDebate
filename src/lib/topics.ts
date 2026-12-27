import { supabase } from './supabase'

export type TopicStatus = 'active' | 'closed'

export type Topic = {
  id: string
  creator_id: string
  category: string
  title: string
  description: string | null
  side_a: string
  side_b: string
  status: TopicStatus
  created_at: string
}

export type CreateTopicInput = {
  category: string
  title: string
  description?: string
  sideA: string
  sideB: string
}

const TOPIC_COLUMNS =
  'id, creator_id, category, title, description, side_a, side_b, status, created_at'

// Fetch all active topics
export async function getTopics(): Promise<Topic[]> {
  const { data, error } = await supabase
    .from('topics')
    .select(TOPIC_COLUMNS)
    .eq('status', 'active')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Error fetching topics:', error)
    throw error
  }

  return (data ?? []) as Topic[]
}

// Create a new topic
export async function createTopic(
  input: CreateTopicInput,
): Promise<Topic> {
  const title = input.title.trim()
  const sideA = input.sideA.trim()
  const sideB = input.sideB.trim()

  if (!title || !sideA || !sideB) {
    throw new Error('Title and both debate sides are required.')
  }

  const { data: userData, error: authError } =
    await supabase.auth.getUser()

  if (authError) throw authError

  const user = userData.user

  if (!user) {
    throw new Error(
      'Anonymous session not found. Please refresh the page.',
    )
  }

  const { data, error } = await supabase
    .from('topics')
    .insert({
      creator_id: user.id,
      category: input.category,
      title,
      description: input.description?.trim() || null,
      side_a: sideA,
      side_b: sideB,
      status: 'active',
    })
    .select(TOPIC_COLUMNS)
    .single()

  if (error) {
    console.error('Error creating topic:', error)
    throw error
  }

  return data as Topic
}
