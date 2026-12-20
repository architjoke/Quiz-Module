import { useState } from 'react';
import type { FormEvent } from 'react';
import AsyncState from '../../components/AsyncState';
import { ApiRequestError } from '../../lib/api';
import { useAsyncResource } from '../../lib/query';
import { useAuthStore } from '../auth/auth.store';
import { listParts, listSubjects, listTopics } from '../learning/catalog.api';
import { attemptQuestion, listQuestions } from './practice.api';
import type { AttemptFeedback, Difficulty, PracticeQuestion } from './practice.api';
import '../../styles/practice.css';

type TopicOption = { id: string; label: string };

function PracticeSession({
  questions,
  onExit,
}: {
  questions: PracticeQuestion[];
  onExit: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState('');
  const [numeric, setNumeric] = useState('');
  const [feedback, setFeedback] = useState<AttemptFeedback | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [correctCount, setCorrectCount] = useState(0);
  const [done, setDone] = useState(false);

  const question = questions[index];
  const hasOptions = (question?.options.length ?? 0) > 0;

  if (done || !question) {
    return (
      <div className="stack">
        <h2>Practice complete</h2>
        <p>
          You answered {correctCount} of {questions.length} correctly.
        </p>
        <button className="button button--primary" type="button" onClick={onExit}>
          Back to filters
        </button>
      </div>
    );
  }

  const canSubmit = hasOptions ? selectedOptionId !== '' : numeric.trim() !== '';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit || feedback) return;
    setSubmitting(true);
    setError('');
    try {
      const result = await attemptQuestion(
        question.id,
        hasOptions ? { selectedOptionId } : { numericAnswer: Number(numeric) }
      );
      setFeedback(result);
      if (result.isCorrect) setCorrectCount((count) => count + 1);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not submit your answer.');
    } finally {
      setSubmitting(false);
    }
  };

  const next = () => {
    if (index + 1 >= questions.length) {
      setDone(true);
      return;
    }
    setIndex(index + 1);
    setSelectedOptionId('');
    setNumeric('');
    setFeedback(null);
    setError('');
  };

  const optionClass = (optionId: string) => {
    if (!feedback) return optionId === selectedOptionId ? ' choice--selected' : '';
    if (optionId === feedback.correctOptionId) return ' choice--correct';
    if (optionId === feedback.selectedOptionId) return ' choice--wrong';
    return '';
  };

  return (
    <form className="stack" onSubmit={(event) => void handleSubmit(event)}>
      <div className="row">
        <span className="eyebrow">
          QUESTION {index + 1} OF {questions.length}
        </span>
        <span className="chip">{question.difficulty}</span>
        <span className="chip">{question.topic.title}</span>
      </div>
      <p>{question.questionText}</p>
      {hasOptions ? (
        <ul className="choice-list">
          {question.options.map((option) => (
            <li key={option.id}>
              <label
                className={`choice${optionClass(option.id)}`}
                aria-disabled={feedback ? 'true' : undefined}
              >
                <input
                  type="radio"
                  name={`question-${question.id}`}
                  value={option.id}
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
        <div className="panel" role="status">
          <h3>{feedback.isCorrect ? 'Correct' : 'Not quite'}</h3>
          {!hasOptions && feedback.correctNumeric !== null && (
            <p>Correct answer: {feedback.correctNumeric}</p>
          )}
          {feedback.explanation && <p>{feedback.explanation}</p>}
        </div>
      )}
      <div className="row">
        {feedback ? (
          <button className="button button--primary" type="button" onClick={next}>
            {index + 1 >= questions.length ? 'Finish' : 'Next question'}
          </button>
        ) : (
          <button
            className="button button--primary"
            type="submit"
            disabled={!canSubmit || submitting}
          >
            {submitting ? 'Checking…' : 'Submit answer'}
          </button>
        )}
        <button className="button button--secondary" type="button" onClick={onExit}>
          End session
        </button>
      </div>
    </form>
  );
}

function PracticePage() {
  const preferredPartId = useAuthStore((state) => state.user?.selectedCmaPartId ?? null);
  const [chosenPartId, setChosenPartId] = useState<string | null>(null);
  const [topicId, setTopicId] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty | ''>('');
  const [sessionQuestions, setSessionQuestions] = useState<PracticeQuestion[] | null>(null);

  const parts = useAsyncResource(() => listParts(), []);
  const partList = parts.data ?? [];
  const partId =
    chosenPartId ??
    (preferredPartId && partList.some((part) => part.id === preferredPartId)
      ? preferredPartId
      : (partList[0]?.id ?? null));

  const topics = useAsyncResource<TopicOption[]>(
    async () => {
      if (!partId) return [];
      const subjects = await listSubjects(partId);
      const groups = await Promise.all(
        subjects.map(async (subject) =>
          (await listTopics(subject.id)).map((topic) => ({
            id: topic.id,
            label: `${subject.title} · ${topic.title}`,
          }))
        )
      );
      return groups.flat();
    },
    [partId],
    { enabled: Boolean(partId) }
  );

  const questions = useAsyncResource(
    () =>
      listQuestions({
        cmaPartId: partId ?? undefined,
        topicId: topicId || undefined,
        difficulty,
        limit: 50,
      }),
    [partId, topicId, difficulty],
    { enabled: Boolean(partId) }
  );

  const questionItems = questions.data?.items ?? [];

  return (
    <div className="practice-page page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">QUESTION PRACTICE</span>
          <h1>Practice by topic</h1>
          <p>Focus your practice on the areas you want to strengthen.</p>
        </div>
      </div>

      <AsyncState
        status={parts.status}
        error={parts.error}
        onRetry={parts.reload}
        isEmpty={partList.length === 0}
        emptyTitle="No CMA parts are available yet."
      >
        {sessionQuestions ? (
          <section className="practice-page__questions">
            <PracticeSession
              questions={sessionQuestions}
              onExit={() => {
                setSessionQuestions(null);
                questions.reload();
              }}
            />
          </section>
        ) : (
          <>
            <section
              className="practice-page__filter-panel"
              aria-labelledby="practice-filters-heading"
            >
              <div className="practice-page__panel-title">
                <h2 id="practice-filters-heading">Choose your practice</h2>
                <p>Pick a part, topic and difficulty, then start a session.</p>
              </div>
              <div className="practice-page__filters">
                <label className="form-field">
                  <span>CMA part</span>
                  <select
                    value={partId ?? ''}
                    onChange={(event) => {
                      setChosenPartId(event.target.value);
                      setTopicId('');
                    }}
                  >
                    {partList.map((part) => (
                      <option key={part.id} value={part.id}>
                        {part.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="form-field">
                  <span>Topic</span>
                  <select
                    value={topicId}
                    onChange={(event) => setTopicId(event.target.value)}
                    disabled={topics.status === 'loading'}
                  >
                    <option value="">All topics</option>
                    {(topics.data ?? []).map((topic) => (
                      <option key={topic.id} value={topic.id}>
                        {topic.label}
                      </option>
                    ))}
                  </select>
                  {topics.status === 'error' && topics.error ? (
                    <span className="form-field__error" role="alert">
                      Could not load topics. {topics.error}{' '}
                      <button type="button" onClick={topics.reload}>
                        Retry
                      </button>
                    </span>
                  ) : null}
                </label>
                <label className="form-field">
                  <span>Difficulty</span>
                  <select
                    value={difficulty}
                    onChange={(event) => setDifficulty(event.target.value as Difficulty | '')}
                  >
                    <option value="">Any difficulty</option>
                    <option value="EASY">Easy</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HARD">Hard</option>
                  </select>
                </label>
              </div>
            </section>
            <section className="practice-page__questions">
              <AsyncState
                status={questions.status}
                error={questions.error}
                onRetry={questions.reload}
                isEmpty={questionItems.length === 0}
                emptyTitle="No practice questions match these filters."
                emptyDetail="Try a different topic or difficulty."
              >
                <p>
                  {questions.data?.meta.total ?? questionItems.length} question
                  {(questions.data?.meta.total ?? questionItems.length) === 1 ? '' : 's'} available.
                  {questionItems.length < (questions.data?.meta.total ?? 0) &&
                    ` A session uses the first ${questionItems.length}.`}
                </p>
                <button
                  className="button button--primary"
                  type="button"
                  onClick={() => setSessionQuestions(questionItems)}
                >
                  Start practice
                </button>
              </AsyncState>
            </section>
          </>
        )}
      </AsyncState>
    </div>
  );
}

export default PracticePage;
