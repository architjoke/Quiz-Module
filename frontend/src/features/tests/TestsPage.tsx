import { FileText } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AsyncState from '../../components/AsyncState';
import { ApiRequestError } from '../../lib/api';
import { useAsyncResource } from '../../lib/query';
import { listTests, rememberAttempt, startTest } from './tests.api';
import type { TestListItem } from './tests.types';
import '../../styles/tests.css';

function attemptLabel(test: TestListItem): string {
  const last = test.lastAttempt;
  if (!last) return 'Not attempted';
  if (last.status === 'IN_PROGRESS') return 'In progress';
  if (last.score !== null) {
    return `Last score ${last.score}/${test.totalMarks}${last.passed ? ' (passed)' : ''}`;
  }
  return last.status;
}

function TestsPage() {
  const navigate = useNavigate();
  const tests = useAsyncResource(() => listTests(), []);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleStart = async (test: TestListItem) => {
    setStartingId(test.id);
    setError('');
    try {
      const payload = await startTest(test.id);
      rememberAttempt(payload.attempt.id, test.id);
      navigate(`/student/tests/${payload.attempt.id}/attempt`, { state: { payload } });
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not start this test.');
      setStartingId(null);
    }
  };

  const items = tests.data?.items ?? [];

  return (
    <div className="tests-page page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">ASSESSMENTS</span>
          <h1>Published tests</h1>
          <p>Timed assessments published for your CMA preparation.</p>
        </div>
      </div>
      <section className="tests-page__list">
        <div className="tests-page__list-heading">
          <div>
            <h2>Available tests</h2>
            <p>Tests published by your learning team appear here.</p>
          </div>
          <FileText size={20} strokeWidth={1.7} aria-hidden="true" />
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
          emptyTitle="No tests are published yet."
          emptyDetail="Check back once your learning team publishes a test."
        >
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Test</th>
                  <th>Part</th>
                  <th>Questions</th>
                  <th>Duration</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {items.map((test) => {
                  const last = test.lastAttempt;
                  const inProgress = last?.status === 'IN_PROGRESS';
                  return (
                    <tr key={test.id}>
                      <td>
                        <strong>{test.title}</strong>
                        {test.description && <div className="muted">{test.description}</div>}
                      </td>
                      <td>{test.cmaPart.title}</td>
                      <td>{test.questionCount}</td>
                      <td>{test.durationMinutes} min</td>
                      <td>
                        <span className={`chip${last?.passed ? ' chip--ok' : ''}`}>
                          {attemptLabel(test)}
                        </span>
                      </td>
                      <td>
                        <div className="data-table__actions">
                          {last && !inProgress && (
                            <Link
                              className="button button--secondary button--small"
                              to={`/student/results/${last.id}`}
                            >
                              View result
                            </Link>
                          )}
                          <button
                            className="button button--primary button--small"
                            type="button"
                            disabled={startingId !== null}
                            onClick={() => void handleStart(test)}
                          >
                            {startingId === test.id
                              ? 'Starting…'
                              : inProgress
                                ? 'Resume'
                                : last
                                  ? 'Retake'
                                  : 'Start'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </AsyncState>
      </section>
    </div>
  );
}

export default TestsPage;
