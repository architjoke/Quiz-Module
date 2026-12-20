import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import AsyncState from '../../components/AsyncState';
import { ApiRequestError } from '../../lib/api';
import { useAsyncResource } from '../../lib/query';
import {
  forgetAttempt,
  getAttemptResult,
  recallAttempt,
  saveAnswers,
  startTest,
  submitAttempt,
} from './tests.api';
import type { SaveAnswerInput, StartTestPayload } from './tests.types';
import { formatDuration, useAttemptTimer } from './useAttemptTimer';
import '../../styles/test-attempt.css';

const SAVE_DEBOUNCE_MS = 800;

type LocalAnswer = { selectedOptionId: string | null; numeric: string };
type SaveState = 'idle' | 'saving' | 'saved' | 'error';

type LoadedAttempt = { kind: 'running'; payload: StartTestPayload } | { kind: 'finished' };

function isClosedError(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    (error.code === 'ATTEMPT_EXPIRED' || error.code === 'ATTEMPT_NOT_IN_PROGRESS')
  );
}

function AttemptRunner({ payload }: { payload: StartTestPayload }) {
  const navigate = useNavigate();
  const { attempt, questions } = payload;
  const attemptId = attempt.id;

  const [answers, setAnswers] = useState<Record<string, LocalAnswer>>(() => {
    const initial: Record<string, LocalAnswer> = {};
    for (const saved of payload.answers) {
      initial[saved.questionId] = {
        selectedOptionId: saved.selectedOptionId ?? null,
        numeric:
          saved.numericAnswer === null || saved.numericAnswer === undefined
            ? ''
            : String(saved.numericAnswer),
      };
    }
    return initial;
  });
  const [current, setCurrent] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const answersRef = useRef(answers);
  const dirtyRef = useRef<Set<string>>(new Set());
  const saveTimerRef = useRef<number | undefined>(undefined);
  const spentRef = useRef<Record<string, number>>({});
  const enteredAtRef = useRef(0);
  const currentRef = useRef(0);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    enteredAtRef.current = Date.now();
    for (const saved of payload.answers) {
      if (saved.timeSpentSeconds) spentRef.current[saved.questionId] = saved.timeSpentSeconds;
    }
  }, [payload.answers]);

  const commitSpent = useCallback(() => {
    const question = questions[currentRef.current];
    if (!question) return;
    const elapsed = Math.floor((Date.now() - enteredAtRef.current) / 1000);
    spentRef.current[question.questionId] = (spentRef.current[question.questionId] ?? 0) + elapsed;
    enteredAtRef.current = Date.now();
  }, [questions]);

  const toInput = useCallback((questionId: string): SaveAnswerInput => {
    const local = answersRef.current[questionId];
    const spent = spentRef.current[questionId];
    const base: SaveAnswerInput = {
      questionId,
      ...(spent && spent > 0 ? { timeSpentSeconds: Math.min(86_400, Math.round(spent)) } : {}),
    };
    if (local?.selectedOptionId) return { ...base, selectedOptionId: local.selectedOptionId };
    const text = local?.numeric.trim() ?? '';
    const parsed = Number(text);
    if (text !== '' && Number.isFinite(parsed)) return { ...base, numericAnswer: parsed };
    return { ...base, selectedOptionId: null, numericAnswer: null };
  }, []);

  const flush = useCallback(async () => {
    window.clearTimeout(saveTimerRef.current);
    commitSpent();
    const ids = [...dirtyRef.current];
    if (ids.length === 0) return;
    dirtyRef.current = new Set();
    setSaveState('saving');
    try {
      await saveAnswers(attemptId, ids.map(toInput));
      setSaveState('saved');
    } catch (err) {
      ids.forEach((id) => dirtyRef.current.add(id));
      setSaveState('error');
      throw err;
    }
  }, [attemptId, commitSpent, toInput]);

  const finishAttempt = useCallback(
    async (flushFirst: boolean) => {
      setSubmitting(true);
      setError('');
      try {
        if (flushFirst) {
          try {
            await flush();
          } catch (err) {
            if (!isClosedError(err)) throw err;
          }
        }
        await submitAttempt(attemptId);
        forgetAttempt(attemptId);
        navigate(`/student/results/${attemptId}`, { replace: true });
      } catch (err) {
        if (isClosedError(err)) {
          forgetAttempt(attemptId);
          navigate(`/student/results/${attemptId}`, { replace: true });
          return;
        }
        setError(err instanceof ApiRequestError ? err.message : 'Could not submit the test.');
        setSubmitting(false);
      }
    },
    [attemptId, flush, navigate]
  );

  const { remaining, expired } = useAttemptTimer(
    attempt.expiresAt,
    attempt.secondsRemaining,
    () => {
      void finishAttempt(false);
    }
  );

  useEffect(
    () => () => {
      window.clearTimeout(saveTimerRef.current);
    },
    []
  );

  const scheduleSave = (questionId: string) => {
    dirtyRef.current.add(questionId);
    setSaveState('idle');
    window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      flush().catch((err: unknown) => {
        if (isClosedError(err)) void finishAttempt(false);
      });
    }, SAVE_DEBOUNCE_MS);
  };

  const question = questions[current];
  const answerFor = (questionId: string): LocalAnswer =>
    answers[questionId] ?? { selectedOptionId: null, numeric: '' };

  const setAnswer = (questionId: string, value: LocalAnswer) => {
    setAnswers((existing) => ({ ...existing, [questionId]: value }));
    // answersRef updates on render; make the value visible to the debounced save immediately.
    answersRef.current = { ...answersRef.current, [questionId]: value };
    scheduleSave(questionId);
  };

  const isAnswered = (questionId: string) => {
    const local = answers[questionId];
    return Boolean(local && (local.selectedOptionId || local.numeric.trim() !== ''));
  };

  const goTo = (index: number) => {
    commitSpent();
    setCurrent(index);
    currentRef.current = index;
  };

  const handleSubmit = () => {
    const unanswered = questions.filter((q) => !isAnswered(q.questionId)).length;
    const message =
      unanswered > 0
        ? `You have ${unanswered} unanswered question${unanswered === 1 ? '' : 's'}. Submit anyway?`
        : 'Submit your test now?';
    if (window.confirm(message)) void finishAttempt(true);
  };

  if (!question) {
    return (
      <p className="form-error" role="alert">
        This test has no questions.
      </p>
    );
  }

  const local = answerFor(question.questionId);
  const hasOptions = question.options.length > 0;

  return (
    <div className="test-attempt-page__workspace">
      <section className="test-attempt-page__question">
        <div className="test-attempt-page__timer">
          <span>TIME REMAINING</span>
          <strong aria-live="off">{expired ? 'Time is up' : formatDuration(remaining)}</strong>
        </div>
        <div className="test-attempt-page__question-body">
          <span className="eyebrow">
            QUESTION {current + 1} OF {questions.length} · {question.marks} MARK
            {question.marks === 1 ? '' : 'S'}
          </span>
          <p>{question.questionText}</p>
        </div>
        {hasOptions ? (
          <ul className="choice-list">
            {question.options.map((option) => (
              <li key={option.id}>
                <label
                  className={`choice${local.selectedOptionId === option.id ? ' choice--selected' : ''}`}
                >
                  <input
                    type="radio"
                    name={`attempt-question-${question.questionId}`}
                    checked={local.selectedOptionId === option.id}
                    disabled={submitting}
                    onChange={() =>
                      setAnswer(question.questionId, { selectedOptionId: option.id, numeric: '' })
                    }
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
              value={local.numeric}
              disabled={submitting}
              onChange={(event) =>
                setAnswer(question.questionId, {
                  selectedOptionId: null,
                  numeric: event.target.value,
                })
              }
            />
          </label>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="row" style={{ marginTop: 15 }}>
          <button
            className="button button--secondary"
            type="button"
            disabled={current === 0}
            onClick={() => goTo(current - 1)}
          >
            Previous
          </button>
          <button
            className="button button--secondary"
            type="button"
            disabled={current >= questions.length - 1}
            onClick={() => goTo(current + 1)}
          >
            Next
          </button>
          <button
            className="button button--primary"
            type="button"
            disabled={submitting}
            onClick={handleSubmit}
          >
            {submitting ? 'Submitting…' : 'Submit test'}
          </button>
        </div>
        <p className="muted" role="status">
          {saveState === 'saving' && 'Saving…'}
          {saveState === 'saved' && 'All answers saved.'}
          {saveState === 'error' && 'Could not save. We will retry on your next change.'}
        </p>
      </section>
      <aside className="test-attempt-page__navigator" aria-label="Question navigation">
        <h2>Questions</h2>
        <p>
          {questions.filter((q) => isAnswered(q.questionId)).length} of {questions.length} answered
        </p>
        <div className="question-nav">
          {questions.map((q, index) => (
            <button
              key={q.questionId}
              type="button"
              className={`${isAnswered(q.questionId) ? 'is-answered' : ''}${index === current ? ' is-current' : ''}`}
              aria-label={`Go to question ${index + 1}`}
              aria-current={index === current ? 'true' : undefined}
              onClick={() => goTo(index)}
            >
              {index + 1}
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

function TestAttemptPage() {
  const { attemptId = '' } = useParams<{ attemptId: string }>();
  const location = useLocation();
  const navigate = useNavigate();

  const loaded = useAsyncResource<LoadedAttempt>(async () => {
    const statePayload = (location.state as { payload?: StartTestPayload } | null)?.payload;
    if (statePayload && statePayload.attempt.id === attemptId) {
      return { kind: 'running', payload: statePayload };
    }

    const testId = recallAttempt(attemptId);
    if (!testId) {
      throw new Error(
        'This attempt could not be restored in this browser session. Open Tests and resume it from there.'
      );
    }

    // A finished attempt has a result; a running one answers 409 and is resumed by starting again.
    try {
      await getAttemptResult(attemptId);
      return { kind: 'finished' };
    } catch (err) {
      if (!(err instanceof ApiRequestError) || err.code !== 'ATTEMPT_IN_PROGRESS') throw err;
    }

    const resumed = await startTest(testId);
    if (resumed.attempt.id !== attemptId) {
      throw new Error('This attempt is no longer in progress. Open Tests to start again.');
    }
    return { kind: 'running', payload: resumed };
  }, [attemptId]);

  const finished = loaded.data?.kind === 'finished';
  useEffect(() => {
    if (finished) navigate(`/student/results/${attemptId}`, { replace: true });
  }, [finished, attemptId, navigate]);

  const running = loaded.data?.kind === 'running' ? loaded.data.payload : null;

  return (
    <div className="test-attempt-page page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">TIMED ASSESSMENT</span>
          <h1>{running?.attempt.title ?? 'Test attempt'}</h1>
          <p>Answers are saved automatically. Submit before the timer ends.</p>
        </div>
      </div>
      <AsyncState status={loaded.status} error={loaded.error} onRetry={loaded.reload}>
        {running && <AttemptRunner key={running.attempt.id} payload={running} />}
      </AsyncState>
      <Link className="test-attempt-page__back-link" to="/student/tests">
        Return to Tests
      </Link>
    </div>
  );
}

export default TestAttemptPage;
