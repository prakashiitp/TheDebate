
import { useMemo, useState, type FormEvent } from 'react'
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
  id: number
  category: string
  title: string
  description: string
  sideA: string
  sideB: string
  interested: number
  accent: string
}

const initialTopics: Topic[] = [
  {
    id: 1,
    category: 'Technology',
    title: 'Will AI create more jobs than it replaces?',
    description:
      'Artificial intelligence is changing the way we work. Will it create more opportunities or leave millions behind?',
    sideA: 'Yes, it will',
    sideB: 'No, it won’t',
    interested: 128,
    accent: 'orange',
  },
  {
    id: 2,
    category: 'Society',
    title: 'Is social media doing more harm than good?',
    description:
      'From connection to comparison, is social media making our lives better or worse?',
    sideA: 'More good',
    sideB: 'More harm',
    interested: 94,
    accent: 'red',
  },
  {
    id: 3,
    category: 'Education',
    title: 'Should college education be free for everyone?',
    description:
      'Should higher education be a public right, or should students share the cost?',
    sideA: 'Absolutely',
    sideB: 'Not necessarily',
    interested: 76,
    accent: 'blue',
  },
  {
    id: 4,
    category: 'Technology',
    title: 'Should programming be taught in every school?',
    description:
      'Is coding a fundamental skill everyone should learn, like reading and mathematics?',
    sideA: 'Yes, essential',
    sideB: 'Not for everyone',
    interested: 61,
    accent: 'green',
  },
  {
    id: 5,
    category: 'Politics',
    title: 'Should voting be mandatory?',
    description:
      'Would mandatory voting strengthen democracy or take away personal freedom?',
    sideA: 'Make it mandatory',
    sideB: 'Keep it optional',
    interested: 52,
    accent: 'purple',
  },
  {
    id: 6,
    category: 'Lifestyle',
    title: 'Is working remotely better than working in an office?',
    description:
      'Flexibility versus collaboration. Which environment helps people do their best work?',
    sideA: 'Remote is better',
    sideB: 'Office is better',
    interested: 43,
    accent: 'yellow',
  },
]

const categories = [
  'All topics',
  'Technology',
  'Society',
  'Education',
  'Politics',
  'Lifestyle',
]

function App() {
  const [topics, setTopics] = useState(initialTopics)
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
    setActiveTopic(topic)
    setSelectedSide(null)
    setNotice('')
  }

  const handleCreateTopic = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (
      !newTitle.trim() ||
      !newSideA.trim() ||
      !newSideB.trim()
    ) {
      return
    }

    const topic: Topic = {
      id: Date.now(),
      category: newCategory,
      title: newTitle.trim(),
      description:
        newDescription.trim() || 'A new conversation starts here.',
      sideA: newSideA.trim(),
      sideB: newSideB.trim(),
      interested: 1,
      accent: 'orange',
    }

    setTopics((current) => [topic, ...current])
    setCategory('All topics')
    setSearch('')
    setShowCreate(false)
    setNewTitle('')
    setNewDescription('')
    setNewSideA('')
    setNewSideB('')
  }

  const startMatching = () => {
    if (!selectedSide) return

    setNotice(
      'You’re in the queue. Waiting for someone on the opposite side.',
    )
  }

  return (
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
              <strong>curious_mind</strong>
              <small>Anonymous guest</small>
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

          {filteredTopics.length === 0 && (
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
          onClick={() => setActiveTopic(null)}
        >
          <section
            className="modal-card"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setActiveTopic(null)}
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
              </div>
            ) : (
              <button
                className="primary-button modal-submit"
                disabled={!selectedSide}
                onClick={startMatching}
              >
                Find my opponent <ArrowRight size={16} />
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
                  maxLength={100}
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
              >
                Publish topic <ArrowRight size={16} />
              </button>
            </form>

            <p className="privacy-note">
              <Shield size={13} /> No account or real name required.
            </p>
          </section>
        </div>
      )}
    </main>
  )
}

export default App
