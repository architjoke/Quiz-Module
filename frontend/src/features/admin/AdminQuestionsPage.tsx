import { useState } from 'react';
import type { FormEvent } from 'react';
import AsyncState from '../../components/AsyncState';
import { ApiRequestError } from '../../lib/api';
import { useAsyncResource } from '../../lib/query';
import { CONTENT_STATUSES, listAdminQuestions, setQuestionStatus } from './admin.api';
import type { ContentStatus } from './admin.api';
import Pager from './Pager';
import TopicPicker from './TopicPicker';

function statusChip(status: string) {
  if (status === 'PUBLISHED') return 'chip chip--ok';
  if (status === 'ARCHIVED') return 'chip chip--bad';
  return 'chip chip--warn';
}

function AdminQuestionsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [topicId, setTopicId] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const questions = useAsyncResource(
    () =>
      listAdminQuestions({
        page,
        status: status || undefined,
        topicId: topicId || undefined,
        search: search || undefined,
      }),
    [page, status, topicId, search]
  );
  const items = questions.data?.items ?? [];

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const changeStatus = async (questionId: string, next: ContentStatus) => {
    setBusyId(questionId);
    setError('');
    try {
      const updated = await setQuestionStatus(questionId, next);
      questions.setData((existing) =>
        existing
          ? {
              ...existing,
              items: existing.items.map((item) =>
                item.id === questionId ? { ...item, status: updated.status } : item
              ),
            }
          : existing
      );
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not change the status.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">ADMIN</span>
          <h1>Questions</h1>
          <p>Review the question bank and publish or unpublish questions.</p>
        </div>
      </div>
      <TopicPicker
        onTopicChange={(value) => {
          setTopicId(value);
          setPage(1);
        }}
      />
      <form className="filter-row" onSubmit={handleSearch}>
        <label className="form-field">
          <span>Search question text</span>
          <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
        </label>
        <label className="form-field">
          <span>Status</span>
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All</option>
            {CONTENT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <button className="button button--secondary" type="submit">
            Search
          </button>
        </div>
      </form>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <AsyncState
        status={questions.status}
        error={questions.error}
        onRetry={questions.reload}
        isEmpty={items.length === 0}
        emptyTitle="No questions match these filters."
      >
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Question</th>
                <th>Topic</th>
                <th>Type</th>
                <th>Difficulty</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {items.map((question) => (
                <tr key={question.id}>
                  <td style={{ maxWidth: 360 }}>
                    {question.questionText.length > 140
                      ? `${question.questionText.slice(0, 140)}…`
                      : question.questionText}
                  </td>
                  <td>{question.topic.title}</td>
                  <td>{question.questionType}</td>
                  <td>{question.difficulty}</td>
                  <td>
                    <span className={statusChip(question.status)}>
                      {question.status.toLowerCase()}
                    </span>
                  </td>
                  <td>
                    <div className="data-table__actions">
                      {question.status === 'PUBLISHED' ? (
                        <button
                          className="button button--secondary button--small"
                          type="button"
                          disabled={busyId === question.id}
                          onClick={() => void changeStatus(question.id, 'DRAFT')}
                        >
                          Unpublish
                        </button>
                      ) : (
                        <button
                          className="button button--primary button--small"
                          type="button"
                          disabled={busyId === question.id}
                          onClick={() => void changeStatus(question.id, 'PUBLISHED')}
                        >
                          Publish
                        </button>
                      )}
                      {question.status !== 'ARCHIVED' && (
                        <button
                          className="button button--secondary button--small"
                          type="button"
                          disabled={busyId === question.id}
                          onClick={() => void changeStatus(question.id, 'ARCHIVED')}
                        >
                          Archive
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager meta={questions.data?.meta} onPage={setPage} />
      </AsyncState>
    </div>
  );
}

export default AdminQuestionsPage;
