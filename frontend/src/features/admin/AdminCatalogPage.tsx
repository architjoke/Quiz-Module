import { useState } from 'react';
import type { FormEvent } from 'react';
import AsyncState from '../../components/AsyncState';
import { ApiRequestError } from '../../lib/api';
import { useAsyncResource } from '../../lib/query';
import { listParts, listSubjects, listTopics } from '../learning/catalog.api';
import { createPart, createSubject, createTopic } from './admin.api';
import TopicPicker from './TopicPicker';

function AdminCatalogPage() {
  const [refreshKey, setRefreshKey] = useState(0);
  const parts = useAsyncResource(() => listParts(), [refreshKey]);

  const [partTitle, setPartTitle] = useState('');
  const [partSlug, setPartSlug] = useState('');
  const [subjectTitle, setSubjectTitle] = useState('');
  const [topicTitle, setTopicTitle] = useState('');
  const [path, setPath] = useState({ partId: '', subjectId: '' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const subjects = useAsyncResource(() => listSubjects(path.partId), [path.partId, refreshKey], {
    enabled: Boolean(path.partId),
  });
  const topics = useAsyncResource(() => listTopics(path.subjectId), [path.subjectId, refreshKey], {
    enabled: Boolean(path.subjectId),
  });

  const run = async (action: () => Promise<unknown>, success: string, reset: () => void) => {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await action();
      reset();
      setMessage(success);
      setRefreshKey((key) => key + 1);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Request failed.');
    } finally {
      setBusy(false);
    }
  };

  const submitPart = (event: FormEvent) => {
    event.preventDefault();
    void run(
      () =>
        createPart({
          title: partTitle.trim(),
          ...(partSlug.trim() ? { slug: partSlug.trim() } : {}),
        }),
      'CMA part created.',
      () => {
        setPartTitle('');
        setPartSlug('');
      }
    );
  };

  const submitSubject = (event: FormEvent) => {
    event.preventDefault();
    void run(
      () => createSubject(path.partId, { title: subjectTitle.trim() }),
      'Subject created.',
      () => setSubjectTitle('')
    );
  };

  const submitTopic = (event: FormEvent) => {
    event.preventDefault();
    void run(
      () => createTopic(path.subjectId, { title: topicTitle.trim() }),
      'Topic created.',
      () => setTopicTitle('')
    );
  };

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">ADMIN</span>
          <h1>Catalog</h1>
          <p>CMA parts, subjects and topics. Existing entries are read from the student catalog.</p>
        </div>
      </div>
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

      <div className="stack">
        <section className="panel">
          <h2>CMA parts</h2>
          <AsyncState
            status={parts.status}
            error={parts.error}
            onRetry={parts.reload}
            isEmpty={(parts.data ?? []).length === 0}
            emptyTitle="No active CMA parts yet."
          >
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Slug</th>
                    <th>Id</th>
                  </tr>
                </thead>
                <tbody>
                  {(parts.data ?? []).map((part) => (
                    <tr key={part.id}>
                      <td>{part.title}</td>
                      <td>{part.slug}</td>
                      <td className="muted">{part.id}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AsyncState>
          <form className="filter-row" style={{ marginTop: 14 }} onSubmit={submitPart}>
            <label className="form-field">
              <span>New part title</span>
              <input required value={partTitle} onChange={(e) => setPartTitle(e.target.value)} />
            </label>
            <label className="form-field">
              <span>
                Slug <small>Optional</small>
              </span>
              <input
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                value={partSlug}
                onChange={(e) => setPartSlug(e.target.value)}
              />
            </label>
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <button className="button button--primary" type="submit" disabled={busy}>
                Create part
              </button>
            </div>
          </form>
        </section>

        <section className="panel">
          <h2>Subjects and topics</h2>
          <TopicPicker
            refreshKey={refreshKey}
            onTopicChange={() => undefined}
            onPathChange={setPath}
          />
          {path.partId && (
            <>
              <p className="muted">
                {(subjects.data ?? []).length} subject(s)
                {path.subjectId
                  ? `, ${(topics.data ?? []).length} topic(s) in the selected subject`
                  : ''}
                .
              </p>
              <form className="filter-row" onSubmit={submitSubject}>
                <label className="form-field">
                  <span>New subject in selected part</span>
                  <input
                    required
                    value={subjectTitle}
                    onChange={(e) => setSubjectTitle(e.target.value)}
                  />
                </label>
                <div className="row" style={{ alignItems: 'flex-end' }}>
                  <button className="button button--secondary" type="submit" disabled={busy}>
                    Add subject
                  </button>
                </div>
              </form>
            </>
          )}
          {path.subjectId && (
            <form className="filter-row" onSubmit={submitTopic}>
              <label className="form-field">
                <span>New topic in selected subject</span>
                <input
                  required
                  value={topicTitle}
                  onChange={(e) => setTopicTitle(e.target.value)}
                />
              </label>
              <div className="row" style={{ alignItems: 'flex-end' }}>
                <button className="button button--secondary" type="submit" disabled={busy}>
                  Add topic
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}

export default AdminCatalogPage;
