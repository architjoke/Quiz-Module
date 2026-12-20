import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import AsyncState from '../../components/AsyncState';
import { ApiRequestError } from '../../lib/api';
import { useAsyncResource } from '../../lib/query';
import { listMistakes, resolveMistake, retryMistake } from '../dashboard/dashboard.api';
import type { Mistake, RetryMistakePayload } from '../dashboard/dashboard.api';
import { attemptQuestion } from '../practice/practice.api';
import type { AttemptFeedback } from '../practice/practice.api';
import { generateRevisionPlan, getRevisionPlan, updateRevisionTask } from './revision.api';
import type { RevisionPlan, RevisionTask } from './revision.api';
import '../../styles/revision.css';

type RevisionTab = 'plan' | 'mistakes';

const taskLabels: Record<string, string> = {
  READ_NOTES: 'Read notes',
  PRACTICE_MCQ: 'Practise questions',
  REVISE_FLASHCARDS: 'Revise flashcards',
  REVISE_FORMULA: 'Revise formulas',
  TAKE_MOCK_TEST: 'Take a mock test',
  REVIEW_MISTAKES: 'Review mistakes',
};

function taskLink(task: RevisionTask): string {
  if (task.taskType === 'TAKE_MOCK_TEST') return '/student/tests';
  if (task.taskType === 'PRACTICE_MCQ' || task.taskType === 'REVIEW_MISTAKES') {
    return task.taskType === 'REVIEW_MISTAKES' ? '/student/revision' : '/student/practice';
  }
  return `/student/learn/${task.topicId}`;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

function errorText(err: unknown, fallback: string): string {
  return err instanceof ApiRequestError ? err.message : fallback;
}

function PlanPanel() {
  const plan = useAsyncResource<RevisionPlan | null>(() => getRevisionPlan(), []);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  const tasks = plan.data?.tasks ?? [];

  const setStatus = async (task: RevisionTask, status: 'COMPLETED' | 'SKIPPED') => {
    setBusyId(task.id);
    setError('');
    try {
      const { task: updated } = await updateRevisionTask(task.id, status);
      plan.setData((current) =>
        current
          ? {
              ...current,
              tasks: current.tasks.map((item) =>
                item.id === updated.id ? { ...item, ...updated } : item
              ),
            }
          : current
      );
    } catch (err) {
      setError(errorText(err, 'Could not update this task.'));
    } finally {
      setBusyId(null);
    }
  };

  const regenerate = async () => {
    setGenerating(true);
    setError('');
    try {
      plan.setData(await generateRevisionPlan());
    } catch (err) {
      setError(errorText(err, 'Could not generate a revision plan.'));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="stack">
      <div className="row">
        <button
          className="button button--primary"
          type="button"
          disabled={generating}
          onClick={() => void regenerate()}
        >
          {generating ? 'Generating…' : plan.data ? 'Regenerate plan' : 'Generate plan'}
        </button>
        {plan.data?.targetExamDate && (
          <span className="muted">Exam date {formatDate(plan.data.targetExamDate)}</span>
        )}
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <AsyncState
        status={plan.status}
        error={plan.error}
        onRetry={plan.reload}
        isEmpty={tasks.length === 0}
        emptyTitle={
          plan.data ? 'Your plan has no tasks yet.' : 'You do not have a revision plan yet.'
        }
        emptyDetail="Generate a plan to schedule revision around your weak areas and mistakes."
      >
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Task</th>
                <th>Topic</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {tasks.map((task) => {
                const pending = task.status === 'PENDING' || task.status === 'RESCHEDULED';
                return (
                  <tr key={task.id}>
                    <td>{formatDate(task.scheduledFor)}</td>
                    <td>
                      <Link className="text-link" to={taskLink(task)}>
                        {taskLabels[task.taskType] ?? task.taskType}
                      </Link>
                    </td>
                    <td>{task.topic.title}</td>
                    <td>
                      <span className={`chip${task.status === 'COMPLETED' ? ' chip--ok' : ''}`}>
                        {task.status.toLowerCase()}
                      </span>
                    </td>
                    <td>
                      {pending && (
                        <div className="data-table__actions">
                          <button
                            className="button button--primary button--small"
                            type="button"
                            disabled={busyId === task.id}
                            onClick={() => void setStatus(task, 'COMPLETED')}
                          >
                            Complete
                          </button>
                          <button
                            className="button button--secondary button--small"
                            type="button"
                            disabled={busyId === task.id}
                            onClick={() => void setStatus(task, 'SKIPPED')}
                          >
                            Skip
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </AsyncState>
    </div>
  );
}

function MistakeRetry({
  payload,
  onClose,
  onResolved,
}: {
  payload: RetryMistakePayload;
  onClose: () => void;
  onResolved: () => void;
}) {
  const { question } = payload;
  const hasOptions = question.options.length > 0;
  const [selectedOptionId, setSelectedOptionId] = useState('');
  const [numeric, setNumeric] = useState('');
  const [feedback, setFeedback] = useState<AttemptFeedback | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = hasOptions ? selectedOptionId !== '' : numeric.trim() !== '';

  const submit = async () => {
    setSubmitting(true);
    setError('');
    try {
      const result = await attemptQuestion(
        question.id,
        hasOptions ? { selectedOptionId } : { numericAnswer: Number(numeric) }
      );
      setFeedback(result);
      // Answering correctly closes the mistake on the server.
      if (result.isCorrect) onResolved();
    } catch (err) {
      setError(errorText(err, 'Could not submit your answer.'));
    } finally {
      setSubmitting(false);
    }
  };

  const optionClass = (optionId: string) => {
    if (!feedback) return optionId === selectedOptionId ? ' choice--selected' : '';
    if (optionId === feedback.correctOptionId) return ' choice--correct';
    if (optionId === feedback.selectedOptionId) return ' choice--wrong';
    return '';
  };

  return (
    <div className="panel stack">
      <h3>Try again</h3>
      <p>{question.questionText}</p>
      {hasOptions ? (
        <ul className="choice-list">
          {question.options.map((option) => (
            <li key={option.id}>
              <label className={`choice${optionClass(option.id)}`}>
                <input
                  type="radio"
                  name={`retry-${question.id}`}
                  checked={selectedOptionId === option.id}
                  disabled={Boolean(feedback)}
                  onChange={() => setSelectedOptionId(option.id)}
                />
                <span>{option.optionText}</span>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <label className="form-field">
          <span>Your answer</span>
          <input
            type="number"
            step="any"
            value={numeric}
            disabled={Boolean(feedback)}
            onChange={(event) => setNumeric(event.target.value)}
          />
        </label>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {feedback && (
        <p className={feedback.isCorrect ? 'form-message' : 'form-error'} role="status">
          {feedback.isCorrect ? 'Correct. This mistake is resolved.' : 'Not quite.'}{' '}
          {feedback.explanation ?? ''}
        </p>
      )}
      <div className="row">
        {!feedback && (
          <button
            className="button button--primary button--small"
            type="button"
            disabled={!canSubmit || submitting}
            onClick={() => void submit()}
          >
            {submitting ? 'Checking…' : 'Submit answer'}
          </button>
        )}
        <button className="button button--secondary button--small" type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

function MistakesPanel() {
  const mistakes = useAsyncResource(() => listMistakes({ resolved: false }), []);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [retry, setRetry] = useState<RetryMistakePayload | null>(null);
  const [error, setError] = useState('');

  const items: Mistake[] = mistakes.data?.items ?? [];

  const removeLocally = (mistakeId: string) => {
    mistakes.setData((current) =>
      current
        ? { ...current, items: current.items.filter((item) => item.id !== mistakeId) }
        : current
    );
  };

  const resolve = async (mistake: Mistake) => {
    setBusyId(mistake.id);
    setError('');
    try {
      await resolveMistake(mistake.id);
      removeLocally(mistake.id);
    } catch (err) {
      setError(errorText(err, 'Could not resolve this mistake.'));
    } finally {
      setBusyId(null);
    }
  };

  const startRetry = async (mistake: Mistake) => {
    setBusyId(mistake.id);
    setError('');
    try {
      setRetry(await retryMistake(mistake.id));
    } catch (err) {
      setError(errorText(err, 'Could not load this question.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="stack">
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {retry && (
        <MistakeRetry
          key={retry.mistakeId}
          payload={retry}
          onClose={() => setRetry(null)}
          onResolved={() => removeLocally(retry.mistakeId)}
        />
      )}
      <AsyncState
        status={mistakes.status}
        error={mistakes.error}
        onRetry={mistakes.reload}
        isEmpty={items.length === 0}
        emptyTitle="No open mistakes."
        emptyDetail="Questions you answer incorrectly will appear here for review."
      >
        <div className="stack">
          {items.map((mistake) => {
            const correct = mistake.question.options.find((o) => o.isCorrect);
            const selected = mistake.question.options.find(
              (o) => o.id === mistake.selectedOptionId
            );
            return (
              <article className="panel" key={mistake.id}>
                <div className="row">
                  <span className="chip">{mistake.topic.title}</span>
                  <span className="muted">{formatDate(mistake.createdAt)}</span>
                </div>
                <p>{mistake.question.questionText}</p>
                {selected && <p className="muted">Your answer: {selected.optionText}</p>}
                {correct && <p className="muted">Correct answer: {correct.optionText}</p>}
                {mistake.question.explanation && (
                  <p className="muted">{mistake.question.explanation}</p>
                )}
                <div className="row">
                  <button
                    className="button button--primary button--small"
                    type="button"
                    disabled={busyId === mistake.id}
                    onClick={() => void startRetry(mistake)}
                  >
                    Retry
                  </button>
                  <button
                    className="button button--secondary button--small"
                    type="button"
                    disabled={busyId === mistake.id}
                    onClick={() => void resolve(mistake)}
                  >
                    Mark resolved
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </AsyncState>
    </div>
  );
}

function RevisionPage() {
  const [activeTab, setActiveTab] = useState<RevisionTab>('plan');

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const tabs =
      event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    if (!tabs?.length) return;

    let nextIndex = Array.from(tabs).findIndex((tab) => tab === event.currentTarget);
    if (event.key === 'ArrowRight') nextIndex = (nextIndex + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (nextIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    else return;

    event.preventDefault();
    tabs[nextIndex].focus();
    setActiveTab(nextIndex === 0 ? 'plan' : 'mistakes');
  };

  return (
    <div className="revision-page page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">REVIEW &amp; REINFORCE</span>
          <h1>Revision</h1>
          <p>Return to key concepts and learn from your practice.</p>
        </div>
      </div>
      <div className="revision-page__tabs" role="tablist" aria-label="Revision views">
        <button
          id="revision-tab-plan"
          type="button"
          role="tab"
          aria-selected={activeTab === 'plan'}
          aria-controls="revision-panel-plan"
          tabIndex={activeTab === 'plan' ? 0 : -1}
          onClick={() => setActiveTab('plan')}
          onKeyDown={handleTabKeyDown}
        >
          Revision plan
        </button>
        <button
          id="revision-tab-mistakes"
          type="button"
          role="tab"
          aria-selected={activeTab === 'mistakes'}
          aria-controls="revision-panel-mistakes"
          tabIndex={activeTab === 'mistakes' ? 0 : -1}
          onClick={() => setActiveTab('mistakes')}
          onKeyDown={handleTabKeyDown}
        >
          Mistakes
        </button>
      </div>
      {activeTab === 'plan' ? (
        <section
          className="revision-page__panel"
          id="revision-panel-plan"
          role="tabpanel"
          aria-labelledby="revision-tab-plan"
          tabIndex={0}
        >
          <PlanPanel />
        </section>
      ) : (
        <section
          className="revision-page__panel"
          id="revision-panel-mistakes"
          role="tabpanel"
          aria-labelledby="revision-tab-mistakes"
          tabIndex={0}
        >
          <MistakesPanel />
        </section>
      )}
    </div>
  );
}

export default RevisionPage;
