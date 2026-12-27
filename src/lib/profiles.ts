
import { supabase } from './supabase'

export type Profile = {
  id: string
  username: string
  avatar_seed: string
  identity_mode: 'random' | 'custom'
  country_code: string | null
  created_at: string
  updated_at: string
}

export type UpdateProfileInput = {
  username?: string
  identity_mode?: 'random' | 'custom'
  country_code?: string | null
  avatar_seed?: string
}

// Get the currently logged-in user's profile
export async function getMyProfile(): Promise<Profile> {
  const { data: userData, error: authError } =
    await supabase.auth.getUser()

  if (authError) throw authError

  const user = userData.user

  if (!user) {
    throw new Error('No active session found.')
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  if (error) throw error

  return data as Profile
}

// Get any public profile by ID
export async function getProfileById(
  userId: string
): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single()

  if (error) throw error

  return data as Profile
}

// Update the current user's profile
export async function updateMyProfile(
  input: UpdateProfileInput
): Promise<Profile> {
  const { data: userData, error: authError } =
    await supabase.auth.getUser()

  if (authError) throw authError

  const user = userData.user

  if (!user) {
    throw new Error('No active session found.')
  }

  if (input.username !== undefined) {
    const username = input.username.trim()

    if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
      throw new Error(
        'Username must be 3–24 characters and contain only letters, numbers, and underscores.'
      )
    }

    input = { ...input, username }
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(input)
    .eq('id', user.id)
    .select()
    .single()

  if (error) throw error

  return data as Profile
}
