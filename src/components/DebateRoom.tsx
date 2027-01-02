
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import './DebateRoom.css'
import { supabase } from '../lib/supabase'
import { Send, ShieldCheck, Swords } from 'lucide-react'
import 'flag-icons/css/flag-icons.min.css'

type DebateRoomProps = {
  sessionId: string
  onLeave: () => void
}

type RoomData = {
  title: string
  description: string
  myUsername: string
  opponentUsername: string
  opponentUserId: string
  opponentCountry: string | null
  opponentSide: 'A' | 'B'
  myUserId: string
}

type ChatMessage = {
  id: string
  senderId: string
  username: string
  content: string
  sentAt: string
}

const MAX_MESSAGE_LENGTH = 500

function CountryFlag({ countryCode }: { countryCode: string | null }) {
  const code = countryCode?.trim().toLowerCase()

  if (!code || !/^[a-z]{2}$/.test(code)) {
    return <span className="room-flag-placeholder" aria-hidden="true" />
  }

  return (
    <span
      className={`fi fi-${code} room-country-flag`}
      role="img"
      aria-label={`${code.toUpperCase()} flag`}
      title={code.toUpperCase()}
    />
  )
}

function formatTime(date: string) {
  return new Date(date).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function DebateRoom({
  sessionId,
  onLeave,
}: DebateRoomProps) {
  const [room, setRoom] = useState<RoomData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [messageInput, setMessageInput] = useState('')
  const [sending, setSending] = useState(false)
  const [chatError, setChatError] = useState('')

  const [connected, setConnected] = useState(false)
  const [opponentOnline, setOpponentOnline] = useState(false)
  const [presenceReady, setPresenceReady] = useState(false)

  const [opponentLastSeenAt, setOpponentLastSeenAt] =
    useState<string | null>(null)

  const [sessionEnded, setSessionEnded] = useState(false)
  const [endedBy, setEndedBy] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)

  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null)
  const messagesEndRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)

  // Send a heartbeat every 15 seconds while connected.
  useEffect(() => {
    if (!room || !connected || sessionEnded) return

    let active = true

    const sendHeartbeat = async () => {
      const { error } = await supabase.rpc(
        'heartbeat_debate_session',
        {
          p_session_id: sessionId,
        }
      )

      if (error && active) {
        console.error('Debate heartbeat failed:', error)
      }
    }

    void sendHeartbeat()

    const heartbeatInterval = window.setInterval(() => {
      void sendHeartbeat()
    }, 15000)

    return () => {
      active = false
      window.clearInterval(heartbeatInterval)
    }
  }, [sessionId, room, connected, sessionEnded])

  // Load the debate and participant details.
  useEffect(() => {
    let cancelled = false

    async function loadRoom() {
      try {
        setLoading(true)
        setError('')

        const { data: userData, error: authError } =
          await supabase.auth.getUser()

        if (authError) throw authError

        const user = userData.user

        if (!user) {
          throw new Error('Guest session not found.')
        }

        const { data: session, error: sessionError } = await supabase
          .from('debate_sessions')
          .select(`
            id,
            topic_id,
            participant_a,
            participant_b,
            status,
            ended_by,
            participant_a_last_seen_at,
            participant_b_last_seen_at
          `)
          .eq('id', sessionId)
          .single()

        if (sessionError) throw sessionError

        const isParticipantA = session.participant_a === user.id
        const isParticipantB = session.participant_b === user.id

        if (!isParticipantA && !isParticipantB) {
          throw new Error('You are not a participant in this debate.')
        }

        const opponentId = isParticipantA
          ? session.participant_b
          : session.participant_a

        const opponentLastSeen = isParticipantA
          ? session.participant_b_last_seen_at
          : session.participant_a_last_seen_at

        if (!cancelled) {
          setOpponentLastSeenAt(opponentLastSeen)
        }

        const [
          { data: topic, error: topicError },
          { data: myProfile, error: myProfileError },
          { data: opponentProfile, error: opponentError },
        ] = await Promise.all([
          supabase
            .from('topics')
            .select('title, description')
            .eq('id', session.topic_id)
            .single(),

          supabase
            .from('profiles')
            .select('username')
            .eq('id', user.id)
            .single(),

          supabase
            .from('profiles')
            .select('username, country_code')
            .eq('id', opponentId)
            .single(),
        ])

        if (topicError) throw topicError
        if (myProfileError) throw myProfileError
        if (opponentError) throw opponentError

        if (!cancelled) {
          if (session.status !== 'active') {
            setSessionEnded(true)
            setEndedBy(session.ended_by ?? null)
          }

          setRoom({
            title: topic.title,
            description: topic.description ?? '',
            myUsername: myProfile.username,
            opponentUsername: opponentProfile.username,
            opponentUserId: opponentId,
            opponentCountry: opponentProfile.country_code,
            opponentSide: isParticipantA ? 'B' : 'A',
            myUserId: user.id,
          })
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Debate room error:', err)
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load the debate room.'
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadRoom()

    return () => {
      cancelled = true
    }
  }, [sessionId])

  // Realtime chat connection and session updates.
  useEffect(() => {
    if (!room) return

    let active = true

    setPresenceReady(false)
    setOpponentOnline(false)

    const channel = supabase.channel(`debate:${sessionId}`, {
      config: {
        broadcast: {
          self: false,
        },
        presence: {
          key: room.myUserId,
        },
      },
    })

    channel
      // Track whether the opponent is online.
      .on('presence', { event: 'sync' }, () => {
        if (!active) return

        const state = channel.presenceState() as Record<
          string,
          Array<{ user_id?: string }>
        >

        const participants = Object.values(state).flat()

        const isOpponentOnline = participants.some(
          (participant) => participant.user_id === room.opponentUserId
        )

        setOpponentOnline(isOpponentOnline)
        setPresenceReady(true)
      })

      // Listen for database session and heartbeat updates.
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'debate_sessions',
          filter: `id=eq.${sessionId}`,
        },
        ({ new: updatedSession }) => {
          if (!active) return

          const session = updatedSession as {
            status?: string
            ended_by?: string | null
            participant_a_last_seen_at?: string | null
            participant_b_last_seen_at?: string | null
          }

          const latestOpponentLastSeen =
            room.opponentSide === 'B'
              ? session.participant_b_last_seen_at
              : session.participant_a_last_seen_at

          setOpponentLastSeenAt(latestOpponentLastSeen ?? null)

          if (session.status && session.status !== 'active') {
            setSessionEnded(true)
            setEndedBy(session.ended_by ?? null)
            setMessageInput('')
            setChatError('')
          }
        }
      )

      // Listen for immediate session-ended broadcasts.
      .on('broadcast', { event: 'session-ended' }, ({ payload }) => {
        if (!active) return

        const event = payload as {
          sessionId?: string
          endedBy?: string
        }

        if (event.sessionId !== sessionId) return

        setSessionEnded(true)
        setEndedBy(event.endedBy ?? null)
        setMessageInput('')
        setChatError('')
      })

      // Listen for incoming chat messages.
      .on('broadcast', { event: 'chat-message' }, ({ payload }) => {
        if (!active || sessionEnded) return

        const message = payload as ChatMessage

        if (
          !message.id ||
          !message.senderId ||
          !message.username ||
          typeof message.content !== 'string' ||
          !message.content.trim() ||
          message.content.length > MAX_MESSAGE_LENGTH ||
          !message.sentAt
        ) {
          return
        }

        if (message.senderId === room.myUserId) return

        setMessages((current) => {
          if (current.some((item) => item.id === message.id)) {
            return current
          }

          return [...current, message]
        })
      })

      .subscribe((status) => {
        if (!active) return

        if (status === 'SUBSCRIBED') {
          channelRef.current = channel
          setConnected(true)
          setChatError('')

          void channel.track({
            user_id: room.myUserId,
            username: room.myUsername,
          })
        }

        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setConnected(false)
          setChatError('Connection interrupted. Reconnecting...')
        }

        if (status === 'CLOSED') {
          setConnected(false)
        }
      })

    return () => {
      active = false
      channelRef.current = null
      setConnected(false)
      void supabase.removeChannel(channel)
    }
  }, [sessionId, room, sessionEnded])

  // Keep the latest message visible.
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'end',
    })
  }, [messages])

  // Send a message.
  const handleSendMessage = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault()

    const content = messageInput.trim()

    if (
      !content ||
      content.length > MAX_MESSAGE_LENGTH ||
      sending ||
      sessionEnded
    ) {
      return
    }

    const channel = channelRef.current

    if (!channel || !room || !connected || !opponentOnline) {
      setChatError(
        opponentOnline
          ? 'Chat is connecting. Please try again.'
          : 'Your opponent is offline. Messages are paused until they reconnect.'
      )
      return
    }

    const message: ChatMessage = {
      id: crypto.randomUUID(),
      senderId: room.myUserId,
      username: room.myUsername,
      content,
      sentAt: new Date().toISOString(),
    }

    setSending(true)
    setChatError('')

    try {
      const result = await channel.send({
        type: 'broadcast',
        event: 'chat-message',
        payload: message,
      })

      if (result !== 'ok') {
        throw new Error('Message could not be delivered.')
      }

      setMessages((current) => [...current, message])
      setMessageInput('')

      requestAnimationFrame(() => {
        inputRef.current?.focus()
      })
    } catch (err) {
      console.error('Message sending error:', err)
      setChatError('Unable to send message. Please try again.')
    } finally {
      setSending(false)
    }
  }

  // End the session for both participants.
  const handleLeaveDebate = async () => {
    if (!room || leaving || sessionEnded) return

    setLeaving(true)
    setChatError('')

    try {
      const { error: leaveError } = await supabase.rpc(
        'leave_debate_session',
        { p_session_id: sessionId }
      )

      if (leaveError) throw leaveError

      const channel = channelRef.current

      if (channel) {
        await channel.send({
          type: 'broadcast',
          event: 'session-ended',
          payload: {
            sessionId,
            endedBy: room.myUserId,
          },
        })
      }

      setEndedBy(room.myUserId)
      setSessionEnded(true)
      setMessageInput('')
    } catch (err) {
      console.error('Leave debate error:', err)
      setChatError(
        err instanceof Error
          ? err.message
          : 'Unable to leave the debate. Please try again.'
      )
    } finally {
      setLeaving(false)
    }
  }

  // Enter sends. Shift + Enter adds a new line.
  const handleInputKeyDown = (
    event: KeyboardEvent<HTMLTextAreaElement>
  ) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
    }
  }

  if (loading) {
    return (
      <main className="debate-room debate-room-state">
        <div className="room-loader" />
        <p>Joining conversation...</p>
      </main>
    )
  }

  if (error || !room) {
    return (
      <main className="debate-room debate-room-state">
        <p>{error || 'Debate room not found.'}</p>
        <button className="room-leave-button" onClick={onLeave}>
          Leave debate
        </button>
      </main>
    )
  }

  if (sessionEnded) {
    const opponentLeft = endedBy !== null && endedBy !== room.myUserId

    return (
      <main className="debate-room">
        <header className="debate-room-header">
          <div className="room-brand" aria-label="TheDebate">
            <span className="room-brand-icon">
              <Swords size={19} strokeWidth={2.4} />
            </span>

            <span className="room-brand-name">
              the<span>debate</span>
            </span>
          </div>

          <div className="room-live-status">
            <span className="status-dot" />
            CHAT ENDED
          </div>
        </header>

        <section className="debate-room-content debate-ended-content">
          <div className="debate-ended-card">
            <span className="room-eyebrow">DEBATE ENDED</span>

            <h1>
              {opponentLeft
                ? 'Your opponent left the debate.'
                : 'You left the debate.'}
            </h1>

            <p>
              {opponentLeft
                ? 'This conversation has ended. You can find another person and start a new debate.'
                : 'Your conversation has ended. Ready for another discussion?'}
            </p>

            <div className="debate-ended-actions">
              <button className="room-next-button" onClick={onLeave}>
                Find another debate
              </button>

              <span>
                You'll return to the topics page to choose your next debate.
              </span>
            </div>
          </div>
        </section>
      </main>
    )
  }

  return (
    <main className="debate-room">
      <header className="debate-room-header">
        <div className="room-brand" aria-label="TheDebate">
          <span className="room-brand-icon">
            <Swords size={19} strokeWidth={2.4} />
          </span>

          <span className="room-brand-name">
            the<span>debate</span>
          </span>
        </div>

        <div className="room-header-actions">
          <div className="room-live-status" aria-live="polite">
            <span className={connected ? 'status-dot online' : 'status-dot'} />
            {connected ? 'LIVE' : 'CONNECTING'}
          </div>

          <button
            className="room-leave-button"
            onClick={handleLeaveDebate}
            disabled={leaving}
          >
            {leaving ? 'Leaving...' : 'Leave debate'}
          </button>
        </div>
      </header>

      {/* Topic context + conversation */}
      <section className="debate-room-content">
        <div className="room-context">
          <span className="room-eyebrow">LIVE DEBATE</span>
          <h1>{room.title}</h1>
          {room.description && <p>{room.description}</p>}
        </div>

        {/* Main conversation */}
        <section className="debate-chat">
          <div className="debate-chat-header">
            <div className="chat-opponent-avatar">
              <CountryFlag countryCode={room.opponentCountry} />
            </div>

            <div className="chat-header-person">
              <h2>{room.opponentUsername}</h2>

              <span>
                Side {room.opponentSide} · {
                  !connected
                    ? 'Reconnecting...'
                    : !presenceReady
                      ? 'Checking status...'
                      : opponentOnline
                        ? 'Online'
                        : 'Offline'
                }
              </span>
            </div>

            <div className="chat-header-secure">
              <ShieldCheck size={15} />
              <span>PRIVATE DEBATE</span>
            </div>
          </div>

          {!opponentOnline && presenceReady && connected && (
            <div className="opponent-offline-notice" role="status">
              <strong>Opponent disconnected</strong>
              <span>
                Chat is paused. You can continue when they reconnect.
              </span>
            </div>
          )}

          <div className="debate-chat-messages">
            {messages.length === 0 ? (
              <div className="chat-empty">
                <h3>Start the debate.</h3>
                <p>Share your opening argument with your opponent.</p>
              </div>
            ) : (
              messages.map((message) => {
                const isMine = message.senderId === room.myUserId

                return (
                  <article
                    key={message.id}
                    className={`chat-message ${
                      isMine ? 'own-message' : 'opponent-message'
                    }`}
                  >
                    {!isMine && (
                      <strong className="chat-sender-name">
                        {message.username}
                      </strong>
                    )}

                    <p>{message.content}</p>
                    <time>{formatTime(message.sentAt)}</time>
                  </article>
                )
              })
            )}

            <div ref={messagesEndRef} />
          </div>

          {chatError && (
            <p className="chat-error" role="alert">
              {chatError}
            </p>
          )}

          <form className="debate-chat-form" onSubmit={handleSendMessage}>
            <textarea
              ref={inputRef}
              value={messageInput}
              onChange={(event) =>
                setMessageInput(
                  event.target.value.slice(0, MAX_MESSAGE_LENGTH)
                )
              }
              onKeyDown={handleInputKeyDown}
              placeholder={
                !opponentOnline && presenceReady
                  ? 'Waiting for your opponent to reconnect...'
                  : 'Write your message...'
              }
              maxLength={MAX_MESSAGE_LENGTH}
              rows={1}
              disabled={
                sessionEnded ||
                sending ||
                !connected ||
                !opponentOnline
              }
              aria-label="Write a debate message"
            />

            <button
              type="submit"
              disabled={
                sessionEnded ||
                !messageInput.trim() ||
                sending ||
                !connected ||
                !opponentOnline
              }
              aria-label="Send message"
              title="Send message"
            >
              <Send size={18} />
            </button>
          </form>

          <div className="chat-input-hint">
            <span>Enter to send</span>
            <span>Shift + Enter for a new line</span>
          </div>
        </section>
      </section>
    </main>
  )
}
