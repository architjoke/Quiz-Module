import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import AsyncState from '../../components/AsyncState';
import { ApiRequestError } from '../../lib/api';
import { useAsyncResource } from '../../lib/query';
import {
  listFlashcards,
  listFormulas,
  listNotes,
  updateFlashcardProgress,
  updateTopicProgress,
} from './content.api';
import type { Flashcard, Note } from './learning.types';
import '../../styles/study-topic.css';

type TopicTab = 'notes' | 'formulas' | 'flashcards';

const tabs: { id: TopicTab; label: string }[] = [
  { id: 'notes', label: 'Notes' },
  { id: 'formulas', label: 'Formulas' },
  { id: 'flashcards', label: 'Flashcards' },
];

/** Notes are stored as arbitrary JSON; flatten whatever shape arrives into readable paragraphs. */
function noteParagraphs(content: unknown): string[] {
  if (content === null || content === undefined) return [];
  if (typeof content === 'string') return content.split(/\n{2,}/).filter((part) => part.trim());
  if (typeof content === 'number' || typeof content === 'boolean') return [String(content)];
  if (Array.isArray(content)) return content.flatMap(noteParagraphs);
  if (typeof content === 'object') {
    const record = content as Record<string, unknown>;
    if (typeof record.text === 'string') return [record.text];
    const nested = ['blocks', 'content', 'children', 'body', 'items']
      .map((key) => record[key])
      .filter((value) => value !== undefined)
      .flatMap(noteParagraphs);
    if (nested.length > 0) return nested;
    return [JSON.stringify(content, null, 2)];
  }
  return [];
}

function NotesPanel({ topicId, notes }: { topicId: string; notes: Note[] }) {
  const [completed, setCompleted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const markComplete = async () => {
    setBusy(true);
    setError('');
    try {
      await updateTopicProgress(topicId, { notesCompleted: true });
      setCompleted(true);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not save your progress.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      {notes.map((note) => (
        <article key={note.id}>
          <h2>{note.title}</h2>
          <div className="note-body">
            {noteParagraphs(note.content).map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>
        </article>
      ))}
      <div className="row">
        <button
          className="button button--primary"
          type="button"
          disabled={busy || completed}
          onClick={() => void markComplete()}
        >
          {completed ? 'Notes marked complete' : busy ? 'Saving…' : 'Mark notes complete'}
        </button>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

function FlashcardPanel({ cards }: { cards: Flashcard[] }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const card = cards[index];
  if (!card) return null;

  const knownCount = Object.values(known).filter(Boolean).length;

  const answer = async (value: boolean) => {
    setBusy(true);
    setError('');
    try {
      await updateFlashcardProgress(card.id, value);
      setKnown((current) => ({ ...current, [card.id]: value }));
      setFlipped(false);
      setIndex((current) => (current + 1 < cards.length ? current + 1 : 0));
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not save your progress.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <p className="muted">
        Card {index + 1} of {cards.length} · {knownCount} marked known this session
      </p>
      <button
        className={`flashcard${flipped ? ' flashcard--back' : ''}`}
        type="button"
        aria-label={flipped ? 'Showing answer. Click to show question.' : 'Click to reveal answer.'}
        onClick={() => setFlipped((value) => !value)}
      >
        {flipped ? card.back : card.front}
      </button>
      <div className="row">
        <button
          className="button button--secondary"
          type="button"
          disabled={busy || !flipped}
          onClick={() => void answer(false)}
        >
          Still learning
        </button>
        <button
          className="button button--primary"
          type="button"
          disabled={busy || !flipped}
          onClick={() => void answer(true)}
        >
          I know this
        </button>
        {!flipped && <span className="muted">Reveal the answer to record your result.</span>}
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function StudyTopicPage() {
  const { topicId = '' } = useParams<{ topicId: string }>();
  const location = useLocation();
  const topicTitle =
    (location.state as { topicTitle?: string } | null)?.topicTitle ?? 'Study topic';
  const [activeTab, setActiveTab] = useState<TopicTab>('notes');

  const notes = useAsyncResource(() => listNotes(topicId), [topicId], {
    enabled: Boolean(topicId) && activeTab === 'notes',
  });
  const formulas = useAsyncResource(() => listFormulas(topicId), [topicId], {
    enabled: Boolean(topicId) && activeTab === 'formulas',
  });
  const flashcards = useAsyncResource(() => listFlashcards(topicId), [topicId], {
    enabled: Boolean(topicId) && activeTab === 'flashcards',
  });

  return (
    <div className="study-topic-page page-content">
      <nav className="study-topic-page__breadcrumb" aria-label="Breadcrumb">
        <Link to="/student/learn">Learn</Link>
        <ChevronRight size={15} aria-hidden="true" />
        <span aria-current="page">{topicTitle}</span>
      </nav>
      <header className="page-heading">
        <div>
          <span className="eyebrow">STUDY MATERIAL</span>
          <h1>{topicTitle}</h1>
          <p>Read the notes, review formulas and practise with flashcards.</p>
        </div>
      </header>
      <div className="tab-bar" role="tablist" aria-label="Topic material">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <section className="study-topic-page__reader" role="tabpanel">
        {activeTab === 'notes' && (
          <AsyncState
            status={notes.status}
            error={notes.error}
            onRetry={notes.reload}
            isEmpty={(notes.data?.items ?? []).length === 0}
            emptyTitle="No notes have been published for this topic yet."
          >
            <NotesPanel topicId={topicId} notes={notes.data?.items ?? []} />
          </AsyncState>
        )}
        {activeTab === 'formulas' && (
          <AsyncState
            status={formulas.status}
            error={formulas.error}
            onRetry={formulas.reload}
            isEmpty={(formulas.data?.items ?? []).length === 0}
            emptyTitle="No formulas have been published for this topic yet."
          >
            <div className="stack">
              {(formulas.data?.items ?? []).map((formula) => (
                <article className="panel" key={formula.id}>
                  <h3>{formula.name}</h3>
                  <p>
                    <code>{formula.expression}</code>
                  </p>
                  {formula.explanation && <p className="muted">{formula.explanation}</p>}
                </article>
              ))}
            </div>
          </AsyncState>
        )}
        {activeTab === 'flashcards' && (
          <AsyncState
            status={flashcards.status}
            error={flashcards.error}
            onRetry={flashcards.reload}
            isEmpty={(flashcards.data?.items ?? []).length === 0}
            emptyTitle="No flashcards have been published for this topic yet."
          >
            <FlashcardPanel cards={flashcards.data?.items ?? []} />
          </AsyncState>
        )}
        <Link className="button button--secondary" to="/student/learn">
          Back to Learn
        </Link>
      </section>
    </div>
  );
}

export default StudyTopicPage;
