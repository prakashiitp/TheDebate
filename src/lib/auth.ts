
import { supabase } from './supabase'
import type { User } from '@supabase/supabase-js'

let guestSessionPromise: Promise<User> | null = null

export async function getOrCreateGuestSession(): Promise<User> {
  const { data: { session }, error } = await supabase.auth.getSession()

  if (error) throw error

  if (session?.user) {
    return session.user
  }

  if (!guestSessionPromise) {
    guestSessionPromise = (async () => {
      const { data, error } = await supabase.auth.signInAnonymously()

      if (error) throw error
      if (!data.user) throw new Error('Could not create guest session')

      return data.user
    })().finally(() => {
      guestSessionPromise = null
    })
  }

  return guestSessionPromise
}
