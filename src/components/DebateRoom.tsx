
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

type DebateRoomProps = {
  sessionId: string
  onLeave: () => void
}

type RoomData = {
  title: string
  description: string
  sideA: string
  sideB: string
  myUsername: string
  opponentUsername: string
  myCountry: string | null
  opponentCountry: string | null
  mySide: 'A' | 'B'
  myUserId: string
  status: string
}

type ChatMessage = {
  id: string
  senderId: string
  username: string
  content: string
  sentAt: string
}

const MAX_MESSAGE_LENGTH = 500

function countryFlag(countryCode: string | null) {
  if (!countryCode || countryCode.length !== 2) return '🌐'

  return countryCode
    .toUpperCase()
    .split('')
    .map((char) => String.fromCodePoint(127397 + char.charCodeAt(0)))
    .join('')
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

  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null)
  const messagesEndRef = useRef<HTMLDivElement | null>(null)

  // Load debate session, topic and participant details.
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

        const { data: session, error: sessionError } =
          await supabase
            .from('debate_sessions')
            .select(
              'id, topic_id, participant_a, participant_b, status'
            )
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

        const [
          { data: topic, error: topicError },
          { data: myProfile, error: myProfileError },
          { data: opponentProfile, error: opponentError },
        ] = await Promise.all([
          supabase
            .from('topics')
            .select('title, description, side_a, side_b')
            .eq('id', session.topic_id)
            .single(),

          supabase
            .from('profiles')
            .select('username, country_code')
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
          setRoom({
            title: topic.title,
            description: topic.description ?? '',
            sideA: topic.side_a,
            sideB: topic.side_b,
            myUsername: myProfile.username,
            opponentUsername: opponentProfile.username,
            myCountry: myProfile.country_code,
            opponentCountry: opponentProfile.country_code,
            mySide: isParticipantA ? 'A' : 'B',
            myUserId: user.id,
            status: session.status,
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

  // Subscribe to ephemeral chat messages.
  useEffect(() => {
    if (!room) return

    let isActive = true

    const channel = supabase.channel(`debate:${sessionId}`, {
      config: {
        broadcast: {
          self: false,
        },
      },
    })

    channel
      .on('broadcast', { event: 'chat-message' }, ({ payload }) => {
        if (!isActive) return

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
        if (status === 'SUBSCRIBED' && isActive) {
          channelRef.current = channel
        }

        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          if (isActive) {
            setChatError('Chat connection interrupted. Reconnecting may help.')
          }
        }

        if (status === 'SUBSCRIBED' && isActive) {
          setChatError('')
        }
      })

    return () => {
      isActive = false
      channelRef.current = null
      void supabase.removeChannel(channel)
    }
  }, [sessionId, room])

  // Keep the latest message visible.
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'end',
    })
  }, [messages])

  // Send a message to the other participant.
  const handleSendMessage = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault()

    const content = messageInput.trim()

    if (!content || content.length > MAX_MESSAGE_LENGTH || sending) {
      return
    }

    const channel = channelRef.current

    if (!channel || !room) {
      setChatError('Chat is connecting. Please try again.')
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
    } catch (err) {
      console.error('Message sending error:', err)
      setChatError('Unable to send message. Please try again.')
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return (
      <main className="debate-room">
        <p>Preparing your debate room...</p>
      </main>
    )
  }

  if (error || !room) {
    return (
      <main className="debate-room">
        <p>{error || 'Debate room not found.'}</p>
        <button onClick={onLeave}>Go back</button>
      </main>
    )
  }

  return (
    <main className="debate-room">
      <header className="debate-room-header">
        <div>
          <span>THE DEBATE</span>
          <h1>Live Debate</h1>
        </div>

        <button onClick={onLeave}>
          Leave debate
        </button>
      </header>

      <section className="debate-room-content">
        <span>LIVE DEBATE</span>
        <h1>{room.title}</h1>
        <p>{room.description}</p>

        <div className="debate-sides">
          <article>
            <span>SIDE A</span>
            <h2>{room.sideA}</h2>
            <p>{room.mySide === 'A' ? 'You' : 'Opponent'}</p>
          </article>

          <article>
            <span>SIDE B</span>
            <h2>{room.sideB}</h2>
            <p>{room.mySide === 'B' ? 'You' : 'Opponent'}</p>
          </article>
        </div>

        <div className="debate-participants">
          <div>
            <span>YOU</span>
            <h3>
              {countryFlag(room.myCountry)} {room.myUsername}
            </h3>
            <p>Side {room.mySide}</p>
          </div>

          <div>
            <span>OPPONENT</span>
            <h3>
              {countryFlag(room.opponentCountry)} {room.opponentUsername}
            </h3>
            <p>Side {room.mySide === 'A' ? 'B' : 'A'}</p>
          </div>
        </div>

        <section className="debate-chat">
          <div className="debate-chat-header">
            <div>
              <span>LIVE CONVERSATION</span>
              <h2>Make your argument.</h2>
            </div>

            <span>{messages.length} messages</span>
          </div>

          <div className="debate-chat-messages">
            {messages.length === 0 ? (
              <div className="chat-empty">
                <p>No messages yet.</p>
                <span>
                  Start the conversation with your opening argument.
                </span>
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
                    <div className="chat-message-meta">
                      <strong>
                        {isMine ? 'You' : message.username}
                      </strong>

                      <time>
                        {new Date(message.sentAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </time>
                    </div>

                    <p>{message.content}</p>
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

          <form
            className="debate-chat-form"
            onSubmit={handleSendMessage}
          >
            <div>
              <textarea
                value={messageInput}
                onChange={(event) =>
                  setMessageInput(
                    event.target.value.slice(0, MAX_MESSAGE_LENGTH)
                  )
                }
                placeholder="Write your argument..."
                maxLength={MAX_MESSAGE_LENGTH}
                rows={3}
                disabled={sending}
              />

              <span>
                {messageInput.length}/{MAX_MESSAGE_LENGTH}
              </span>
            </div>

            <button
              type="submit"
              disabled={!messageInput.trim() || sending}
            >
              {sending ? 'Sending...' : 'Send message'}
            </button>
          </form>
        </section>

        <p>Session status: {room.status}</p>
      </section>
    </main>
  )
}
