import { useState } from 'react';
import AsyncState from '../../components/AsyncState';
import { ApiRequestError } from '../../lib/api';
import { useAsyncResource } from '../../lib/query';
import { CONTENT_STATUSES, listAdminTests, setTestStatus } from './admin.api';
import type { ContentStatus } from './admin.api';
import Pager from './Pager';

function statusChip(status: string) {
  if (status === 'PUBLISHED') return 'chip chip--ok';
  if (status === 'ARCHIVED') return 'chip chip--bad';
  return 'chip chip--warn';
}

function AdminTestsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const tests = useAsyncResource(
    () => listAdminTests({ page, status: status || undefined }),
    [page, status]
  );
  const items = tests.data?.items ?? [];

  const changeStatus = async (testId: string, next: ContentStatus) => {
    setBusyId(testId);
    setError('');
    try {
      const updated = await setTestStatus(testId, next);
      tests.setData((existing) =>
        existing
          ? {
              ...existing,
              items: existing.items.map((item) =>
                item.id === testId ? { ...item, status: updated.status } : item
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
          <h1>Tests</h1>
          <p>Publish tests so students can start them. Publishing is validated by the server.</p>
        </div>
      </div>
      <div className="filter-row">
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
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <AsyncState
        status={tests.status}
        error={tests.error}
        onRetry={tests.reload}
        isEmpty={items.length === 0}
        emptyTitle="No tests found."
      >
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Part</th>
                <th>Questions</th>
                <th>Marks</th>
                <th>Duration</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {items.map((test) => (
                <tr key={test.id}>
                  <td>{test.title}</td>
                  <td>{test.cmaPart.title}</td>
                  <td>{test._count.questions}</td>
                  <td>{test.totalMarks}</td>
                  <td>{test.durationMinutes} min</td>
                  <td>
                    <span className={statusChip(test.status)}>{test.status.toLowerCase()}</span>
                  </td>
                  <td>
                    <div className="data-table__actions">
                      {test.status === 'PUBLISHED' ? (
                        <button
                          className="button button--secondary button--small"
                          type="button"
                          disabled={busyId === test.id}
                          onClick={() => void changeStatus(test.id, 'DRAFT')}
                        >
                          Unpublish
                        </button>
                      ) : (
                        <button
                          className="button button--primary button--small"
                          type="button"
                          disabled={busyId === test.id}
                          onClick={() => void changeStatus(test.id, 'PUBLISHED')}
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
        <Pager meta={tests.data?.meta} onPage={setPage} />
      </AsyncState>
    </div>
  );
}

export default AdminTestsPage;
