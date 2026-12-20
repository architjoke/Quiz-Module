import { useState } from 'react';
import type { FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import AsyncState from '../../components/AsyncState';
import { ApiRequestError } from '../../lib/api';
import { useAsyncResource } from '../../lib/query';
import {
  createNote,
  listAdminFlashcards,
  listAdminFormulas,
  listAdminNotes,
  setContentStatus,
} from './admin.api';
import type { ContentKind, ContentStatus } from './admin.api';
import TopicPicker from './TopicPicker';

const kinds: { id: ContentKind; label: string }[] = [
  { id: 'notes', label: 'Notes' },
  { id: 'formulas', label: 'Formulas' },
  { id: 'flashcards', label: 'Flashcards' },
];

type ContentRow = { id: string; title: string; detail: string; status: ContentStatus };

function statusChip(status: string) {
  if (status === 'PUBLISHED') return 'chip chip--ok';
  if (status === 'ARCHIVED') return 'chip chip--bad';
  return 'chip chip--warn';
}

function preview(value: unknown): string {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > 120 ? `${text.slice(0, 120)}…` : text;
}

async function loadRows(kind: ContentKind, topicId: string): Promise<ContentRow[]> {
  if (kind === 'notes') {
    const page = await listAdminNotes(topicId);
    return page.items.map((note) => ({
      id: note.id,
      title: note.title,
      detail: preview(note.content),
      status: note.status,
    }));
  }
  if (kind === 'formulas') {
    const page = await listAdminFormulas(topicId);
    return page.items.map((formula) => ({
      id: formula.id,
      title: formula.name,
      detail: formula.expression,
      status: formula.status,
    }));
  }
  const page = await listAdminFlashcards(topicId);
  return page.items.map((card) => ({
    id: card.id,
    title: card.front,
    detail: card.back,
    status: card.status,
  }));
}

function AdminContentPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const topicId = searchParams.get('topicId') ?? '';
  const [kind, setKind] = useState<ContentKind>('notes');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [creating, setCreating] = useState(false);

  const rows = useAsyncResource(() => loadRows(kind, topicId), [kind, topicId], {
    enabled: Boolean(topicId),
  });
  const items = rows.data ?? [];

  const changeStatus = async (row: ContentRow, next: ContentStatus) => {
    setBusyId(row.id);
    setError('');
    try {
      await setContentStatus(kind, row.id, next);
      rows.setData((existing) =>
        existing?.map((item) => (item.id === row.id ? { ...item, status: next } : item))
      );
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not change the status.');
    } finally {
      setBusyId(null);
    }
  };

  const submitNote = async (event: FormEvent) => {
    event.preventDefault();
    setCreating(true);
    setError('');
    setMessage('');
    try {
      await createNote(topicId, { title: noteTitle.trim(), content: noteBody.trim() });
      setNoteTitle('');
      setNoteBody('');
      setMessage('Draft note created.');
      rows.reload();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not create the note.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">ADMIN</span>
          <h1>Content</h1>
          <p>Notes, formulas and flashcards for a topic. Pick a topic to begin.</p>
        </div>
      </div>
      <TopicPicker
        onTopicChange={(value) => {
          const next = new URLSearchParams(searchParams);
          if (value) next.set('topicId', value);
          else next.delete('topicId');
          setSearchParams(next, { replace: true });
        }}
      />
      {topicId && <p className="muted">Topic id: {topicId}</p>}
      {message && (
        <p className="form-message" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!topicId ? (
        <p className="muted">Select a part, subject and topic to list its content.</p>
      ) : (
        <div className="stack">
          <div className="tab-bar" role="tablist" aria-label="Content type">
            {kinds.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={kind === item.id}
                onClick={() => setKind(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <AsyncState
            status={rows.status}
            error={rows.error}
            onRetry={rows.reload}
            isEmpty={items.length === 0}
            emptyTitle={`No ${kind} for this topic yet.`}
          >
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>
                      {kind === 'formulas' ? 'Name' : kind === 'flashcards' ? 'Front' : 'Title'}
                    </th>
                    <th>
                      {kind === 'formulas' ? 'Expression' : kind === 'flashcards' ? 'Back' : 'Body'}
                    </th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((row) => (
                    <tr key={row.id}>
                      <td>{row.title}</td>
                      <td className="muted">{row.detail}</td>
                      <td>
                        <span className={statusChip(row.status)}>{row.status.toLowerCase()}</span>
                      </td>
                      <td>
                        <div className="data-table__actions">
                          {row.status === 'PUBLISHED' ? (
                            <button
                              className="button button--secondary button--small"
                              type="button"
                              disabled={busyId === row.id}
                              onClick={() => void changeStatus(row, 'DRAFT')}
                            >
                              Unpublish
                            </button>
                          ) : (
                            <button
                              className="button button--primary button--small"
                              type="button"
                              disabled={busyId === row.id}
                              onClick={() => void changeStatus(row, 'PUBLISHED')}
                            >
                              Publish
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AsyncState>

          {kind === 'notes' && (
            <form className="panel stack" onSubmit={(event) => void submitNote(event)}>
              <h3>New draft note</h3>
              <label className="form-field">
                <span>Title</span>
                <input required value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} />
              </label>
              <label className="form-field">
                <span>Body</span>
                <textarea required value={noteBody} onChange={(e) => setNoteBody(e.target.value)} />
              </label>
              <div className="row">
                <button className="button button--primary" type="submit" disabled={creating}>
                  {creating ? 'Creating…' : 'Create note'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

export default AdminContentPage;
