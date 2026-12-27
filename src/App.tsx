import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { getOrCreateGuestSession } from './lib/auth'
import { getMyProfile } from './lib/profiles'
import { joinQueue, tryMatchmaking, checkMatchStatus } from './lib/matching'
import { cancelQueue } from './lib/matching'
import DebateRoom from './components/DebateRoom'
import {
  createTopic,
  getTopics,
  type Topic as DatabaseTopic,
} from './lib/topics'

import {
  ArrowDownRight,
  ArrowRight,
  Bell,
  Check,
  Globe2,
  Plus,
  Search,
  Shield,
  Swords,
  Users,
  X,
} from 'lucide-react'

import './index.css'

type Topic = {
  id: string
  category: string
  title: string
  description: string
  sideA: string
  sideB: string
  interested: number
  accent: string
}

function mapDatabaseTopic(topic: DatabaseTopic): Topic {
  const accents: Record<string, string> = {
    Technology: 'orange',
    Society: 'red',
    Education: 'blue',
    Politics: 'purple',
    Lifestyle: 'yellow',
  }

  return {
    id: topic.id,
    category: topic.category,
    title: topic.title,
    description: topic.description ?? '',
    sideA: topic.side_a,
    sideB: topic.side_b,
    interested: 0,
    accent: accents[topic.category] ?? 'orange',
  }
}

const categories = [
  'All topics',
  'Technology',
  'Society',
  'Education',
  'Politics',
  'Lifestyle',
]

const adjectives = [
  'curious',
  'silent',
  'pixel',
  'bold',
  'hidden',
  'cosmic',
  'clever',
  'random',
]

const nouns = [
  'mind',
  'ghost',
  'thinker',
  'wanderer',
  'owl',
  'fox',
  'observer',
  'voice',
]
function generateUsername(userId: string) {
  const seed = userId.replace(/-/g, '').slice(0, 8)
  const first = parseInt(seed.slice(0, 4), 16)
  const second = parseInt(seed.slice(4, 8), 16)

  return `${adjectives[first % adjectives.length]}_${nouns[second % nouns.length]}`
}

function App() {
  const [guestUsername, setGuestUsername] = useState('')
  const [authLoading, setAuthLoading] = useState(true)
  const [authError, setAuthError] = useState('')

  const [topics, setTopics] = useState<Topic[]>([])
  const [topicsLoading, setTopicsLoading] = useState(true)
  const [topicsError, setTopicsError] = useState('')
  const [isCreatingTopic, setIsCreatingTopic] = useState(false)
  const [category, setCategory] = useState('All topics')
  const [search, setSearch] = useState('')
  const [activeTopic, setActiveTopic] = useState<Topic | null>(null)
  const [selectedSide, setSelectedSide] = useState<'A' | 'B' | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [newCategory, setNewCategory] = useState('Technology')
  const [newSideA, setNewSideA] = useState('')
  const [newSideB, setNewSideB] = useState('')
  const [notice, setNotice] = useState('')
  const [isJoiningQueue, setIsJoiningQueue] = useState(false)
  const [isWaitingForOpponent, setIsWaitingForOpponent] = useState(false)
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)

useEffect(() => {
  let cancelled = false

  const initializeGuest = async () => {
    try {
      await getOrCreateGuestSession()

      const profile = await getMyProfile()

      if (cancelled) return

      setGuestUsername(profile.username)
      setAuthError('')

      try {
        const databaseTopics = await getTopics()

        if (!cancelled) {
          setTopics(databaseTopics.map(mapDatabaseTopic))
          setTopicsError('')
        }
      } catch (error) {
        console.error('Failed to fetch topics:', error)

        if (!cancelled) {
          setTopicsError('Unable to load topics. Please refresh the page.')
        }
      }
    } catch (error) {
      console.error('Guest initialization failed:', error)

      if (!cancelled) {
        setAuthError('Unable to connect. Please refresh the page.')
      }
    } finally {
      if (!cancelled) {
        setAuthLoading(false)
        setTopicsLoading(false)
      }
    }
  }

  initializeGuest()

  return () => {
    cancelled = true
  }
}, [])

useEffect(() => {
  if (!isWaitingForOpponent) return

  const interval = setInterval(async () => {
    try {
      const result = await checkMatchStatus()

      if (result.matched && result.session_id) {
        setActiveSessionId(result.session_id)
        setIsWaitingForOpponent(false)
        setNotice('Opponent found. Preparing your debate...')
      }
    } catch (error) {
      console.error('Match status error:', error)
    }
  }, 3000)

  return () => clearInterval(interval)
}, [isWaitingForOpponent])

  const filteredTopics = useMemo(() => {
    return topics.filter((topic) => {
      const matchesCategory =
        category === 'All topics' || topic.category === category

      const query = search.toLowerCase()

      const matchesSearch =
        topic.title.toLowerCase().includes(query) ||
        topic.description.toLowerCase().includes(query) ||
        topic.category.toLowerCase().includes(query)

      return matchesCategory && matchesSearch
    })
  }, [topics, category, search])

  const handleChallenge = (topic: Topic) => {
    if (!guestUsername) {
      setAuthError('Please wait for your guest session to connect.')
      return
    }

    setActiveTopic(topic)
    setSelectedSide(null)
    setNotice('')
  }

  const handleCreateTopic = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault()

    if (!guestUsername) {
      setAuthError('Please wait for your guest session to connect.')
      return
    }

    if (
      !newTitle.trim() ||
      newTitle.trim().length < 10 ||
      !newSideA.trim() ||
      !newSideB.trim()
    ) {
      return
    }

    setIsCreatingTopic(true)
    setTopicsError('')

    try {
      const createdTopic = await createTopic({
        category: newCategory,
        title: newTitle.trim(),
        description: newDescription.trim(),
        sideA: newSideA.trim(),
        sideB: newSideB.trim(),
      })

      setTopics((current) => [
        mapDatabaseTopic(createdTopic),
        ...current,
      ])

      setCategory('All topics')
      setSearch('')
      setShowCreate(false)
      setNewTitle('')
      setNewDescription('')
      setNewSideA('')
      setNewSideB('')
    } catch (error) {
      console.error('Topic creation failed:', error)

      setTopicsError(
        error instanceof Error
          ? error.message
          : 'Unable to publish topic. Please try again.',
      )
    } finally {
      setIsCreatingTopic(false)
    }
  }

const startMatching = async () => {
  if (!guestUsername) {
    setAuthError('Please wait for your guest session to connect.')
    return
  }

  if (!selectedSide || !activeTopic || isJoiningQueue) return

  setIsJoiningQueue(true)
  setNotice('')

  try {
    await joinQueue(
      activeTopic.id,
      selectedSide === 'A' ? 'side_a' : 'side_b'
    )

    setNotice('You’re in the queue. Looking for an opponent...')

    // Check for an opponent.
    const result = await tryMatchmaking()

    if (result.matched && result.session_id) {
      setActiveSessionId(result.session_id)
      setIsWaitingForOpponent(false)
      setNotice('Opponent found. Preparing your debate...')
    } else {
      setIsWaitingForOpponent(true)
      setNotice('You’re in the queue. Waiting for someone on the opposite side.')
    }
  } catch (error) {
    console.error('Matchmaking error:', error)

    setNotice(
      error instanceof Error
        ? error.message
        : 'Unable to start matchmaking. Please try again.'
    )
  } finally {
    setIsJoiningQueue(false)
  }
}

const handleCancelQueue = async () => {
  try {
    await cancelQueue()
    setIsWaitingForOpponent(false)
    setNotice('')
    setSelectedSide(null)
  } catch (error) {
    console.error('Cancel queue error:', error)
    setNotice('Unable to leave the queue. Please try again.')
  }
}

const handleCloseMatchModal = async () => {
  if (isJoiningQueue) return

  if (isWaitingForOpponent) {
    try {
      await cancelQueue()
      setIsWaitingForOpponent(false)
    } catch (error) {
      console.error('Queue cleanup error:', error)
      setNotice('Unable to leave the queue. Please try again.')
      return
    }
  }

  setActiveTopic(null)
  setSelectedSide(null)
  setNotice('')
}

      return (
        <>
          {activeSessionId ? (
            <DebateRoom
              sessionId={activeSessionId}
              onLeave={() => {
                setActiveSessionId(null)
                setActiveTopic(null)
                setSelectedSide(null)
                setNotice('')
              }}
            />
          ) : (
            <main className="site-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="TheDebate home">
          <span className="brand-mark">
            <Swords size={19} strokeWidth={2.4} />
          </span>
          <span>
            the<span>debate</span>
          </span>
        </a>

        <div className="header-center">
          <span className="live-indicator">
            <span />
            A WORLD OF DIFFERENT OPINIONS
          </span>
        </div>

        <div className="header-right">
          <span className="guest-identity">
            <span className="guest-avatar">?</span>
            <span>
              <strong>
                {authLoading
                  ? 'connecting...'
                  : guestUsername || 'guest'}
              </strong>
              <small>
                {authError ? 'Connection error' : 'Anonymous guest'}
              </small>
            </span>
          </span>

          <button className="icon-button" aria-label="Notifications">
            <Bell size={17} />
          </button>
        </div>
      </header>

      <section className="main-layout">
        <section className="hero-panel">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="eyebrow-dot" />
              DIFFERENT COUNTRIES. DIFFERENT OPINIONS.
            </div>

            <h1>
              Find someone
              <br />
              who <em>disagrees.</em>
            </h1>

            <p className="hero-description">
              Meet strangers from around the world. Pick a side,
              challenge an opinion, and see what happens when
              two different perspectives meet.
            </p>

            <div className="hero-actions">
              <button
                className="primary-button"
                onClick={() =>
                  document.getElementById('topics')?.scrollIntoView({
                    behavior: 'smooth',
                  })
                }
              >
                Explore debates <ArrowRight size={16} />
              </button>

              <button
                className="secondary-button"
                onClick={() => setShowCreate(true)}
              >
                <Plus size={16} /> Create a topic
              </button>
            </div>

            <div className="hero-note">
              <Shield size={15} />
              No real names. No public profiles. Just opinions.
            </div>
          </div>

          <div className="hero-visual">
            <div className="debate-preview">
              <div className="preview-top">
                <div>
                  <span className="preview-label">A LIVE DEBATE</span>
                  <strong>Two sides. One conversation.</strong>
                </div>

                <span className="open-tag">
                  <span /> OPEN
                </span>
              </div>

              <div className="preview-question">
                Is the future of work
                <br />
                <em>remote?</em>
              </div>

              <div className="opponents">
                <div className="opponent-card">
                  <span className="country-flag">🇮🇳</span>
                  <strong>pixel_ghost</strong>
                  <small>India</small>
                  <span className="position position-a">
                    Remote works
                  </span>
                </div>

                <div className="opponent-card">
                  <span className="country-flag">🇩🇪</span>
                  <strong>silent_mind</strong>
                  <small>Germany</small>
                  <span className="position position-b">
                    Office matters
                  </span>
                </div>
              </div>

              <div className="preview-footer">
                <Users size={15} />
                Two strangers. One real conversation.
              </div>
            </div>

            <div className="floating-note">
              <Globe2 size={15} />
              <span>Across borders</span>
            </div>
          </div>
        </section>

        <section className="topics-section" id="topics">
          <div className="section-heading">
            <div>
              <span className="eyebrow section-eyebrow">
                THE CONVERSATION STARTS HERE
              </span>
              <h2>What do you believe in?</h2>
              <p>
                Discover a topic. Pick a side. Find someone who disagrees.
              </p>
            </div>

            <button
              className="create-button"
              onClick={() => setShowCreate(true)}
            >
              <Plus size={16} /> Create a topic
            </button>
          </div>

          <div className="topic-toolbar">
            <div className="category-list">
              {categories.map((item) => (
                <button
                  key={item}
                  className={`category-button ${
                    category === item ? 'selected' : ''
                  }`}
                  onClick={() => setCategory(item)}
                >
                  {item}
                </button>
              ))}
            </div>

            <label className="topic-search">
              <Search size={15} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Find a topic..."
              />
            </label>
          </div>

          {topicsLoading && (
            <div className="empty-state">
              <strong>Loading conversations...</strong>
            </div>
          )}

          {topicsError && (
            <div className="empty-state">
              <strong>Something went wrong</strong>
              <span>{topicsError}</span>
            </div>
          )}

          <div className="topics-grid">
            {filteredTopics.slice(0, 6).map((topic) => (
              <article
                className={`topic-card accent-${topic.accent}`}
                key={topic.id}
              >
                <div className="topic-meta">
                  <span>{topic.category}</span>
                  <span className="global-label">
                    <Globe2 size={12} /> Global
                  </span>
                </div>

                <h3>{topic.title}</h3>
                <p className="topic-description">{topic.description}</p>

                <div className="side-options">
                  <div>
                    <small>SIDE A</small>
                    <strong>{topic.sideA}</strong>
                  </div>

                  <div>
                    <small>SIDE B</small>
                    <strong>{topic.sideB}</strong>
                  </div>
                </div>

                <button
                  className="challenge-button"
                  onClick={() => handleChallenge(topic)}
                >
                  Challenge a stranger <ArrowRight size={15} />
                </button>

                <div className="topic-bottom">
                  <span>
                    <Users size={13} /> {topic.interested} interested
                  </span>
                  <span>
                    Open topic <ArrowDownRight size={12} />
                  </span>
                </div>
              </article>
            ))}
          </div>

          {!topicsLoading && !topicsError && filteredTopics.length === 0 && (
            <div className="empty-state">
              <Search size={24} />
              <strong>No topics found</strong>
              <span>Try another search or create a new topic.</span>
            </div>
          )}
        </section>
      </section>

      <footer className="site-footer">
        <span>© 2026 TheDebate</span>
        <span>Different opinions. Better conversations.</span>
        <span>
          <Globe2 size={13} /> Worldwide · Anonymous
        </span>
      </footer>

      {activeTopic && (
        <div
          className="modal-backdrop"
          onClick={handleCloseMatchModal}
        >
          <section
            className="modal-card"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={handleCloseMatchModal}
              aria-label="Close"
            >
              <X size={18} />
            </button>

            <span className="eyebrow">JOIN THE CONVERSATION</span>
            <h2>{activeTopic.title}</h2>
            <p className="modal-description">
              Choose the position you genuinely believe in.
              We’ll look for someone with the opposite opinion.
            </p>

            <div className="choice-list">
              <button
                className={`choice-card ${
                  selectedSide === 'A' ? 'active' : ''
                }`}
                onClick={() => setSelectedSide('A')}
              >
                <span>SIDE A</span>
                <strong>{activeTopic.sideA}</strong>
                {selectedSide === 'A' && <Check size={17} />}
              </button>

              <button
                className={`choice-card ${
                  selectedSide === 'B' ? 'active' : ''
                }`}
                onClick={() => setSelectedSide('B')}
              >
                <span>SIDE B</span>
                <strong>{activeTopic.sideB}</strong>
                {selectedSide === 'B' && <Check size={17} />}
              </button>
            </div>

{notice ? (
  <div className="matching-notice">
    <span className="matching-dot" />
    <span>{notice}</span>

    {isWaitingForOpponent && (
      <button
        type="button"
        className="text-button"
        onClick={handleCancelQueue}
      >
        Cancel queue
      </button>
    )}
  </div>
) : (
<button
  className="primary-button modal-submit"
  disabled={
    !selectedSide ||
    authLoading ||
    !guestUsername ||
    isJoiningQueue
  }
  onClick={startMatching}
>
  {isJoiningQueue ? (
    'Joining queue...'
  ) : (
    <>
      Find my opponent <ArrowRight size={16} />
    </>
  )}
</button>
            )}

            <p className="privacy-note">
              <Shield size={13} /> You’ll participate anonymously.
            </p>
          </section>
        </div>
      )}

      {showCreate && (
        <div
          className="modal-backdrop"
          onClick={() => setShowCreate(false)}
        >
          <section
            className="modal-card create-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setShowCreate(false)}
              aria-label="Close"
            >
              <X size={18} />
            </button>

            <span className="eyebrow">START SOMETHING INTERESTING</span>
            <h2>Create a debate topic</h2>
            <p className="modal-description">
              Put an opinion out there. Let someone challenge it.
            </p>

            <form onSubmit={handleCreateTopic}>
              <label>
                Topic title
                <input
                  required
                  minLength={10}
                  maxLength={150}
                  value={newTitle}
                  onChange={(event) => setNewTitle(event.target.value)}
                  placeholder="What do you want to debate?"
                />
              </label>

              <label>
                A little context <span>(optional)</span>
                <textarea
                  maxLength={220}
                  value={newDescription}
                  onChange={(event) =>
                    setNewDescription(event.target.value)
                  }
                  placeholder="Give people a reason to join..."
                />
              </label>

              <label>
                Category
                <select
                  value={newCategory}
                  onChange={(event) => setNewCategory(event.target.value)}
                >
                  {categories.slice(1).map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>

              <div className="form-sides">
                <label>
                  Side A
                  <input
                    required
                    maxLength={55}
                    value={newSideA}
                    onChange={(event) => setNewSideA(event.target.value)}
                    placeholder="I agree..."
                  />
                </label>

                <label>
                  Side B
                  <input
                    required
                    maxLength={55}
                    value={newSideB}
                    onChange={(event) => setNewSideB(event.target.value)}
                    placeholder="I disagree..."
                  />
                </label>
              </div>

              <button
                className="primary-button modal-submit"
                type="submit"
                disabled={authLoading || !guestUsername || isCreatingTopic}
              >
                {isCreatingTopic ? 'Publishing...' : 'Publish topic'} <ArrowRight size={16} />
              </button>
            </form>

            <p className="privacy-note">
              <Shield size={13} /> No account or real name required.
            </p>
          </section>
        </div>
      )}
      </main>
    )}
  </>
  )
}

export default App
