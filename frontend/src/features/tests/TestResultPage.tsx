import { Link, useParams } from 'react-router-dom';
import AsyncState from '../../components/AsyncState';
import { useAsyncResource } from '../../lib/query';
import { getAttemptResult } from './tests.api';
import type { ResultQuestion } from './tests.types';
import '../../styles/test-result.css';

function optionClass(question: ResultQuestion, optionId: string) {
  if (optionId === question.correctOptionId) return ' choice--correct';
  if (optionId === question.selectedOptionId) return ' choice--wrong';
  return '';
}

function TestResultPage() {
  const { attemptId = '' } = useParams<{ attemptId: string }>();
  const result = useAsyncResource(() => getAttemptResult(attemptId), [attemptId], {
    enabled: Boolean(attemptId),
  });
  const data = result.data;

  return (
    <div className="test-result-page page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">ASSESSMENT REVIEW</span>
          <h1>{data?.attempt.title ?? 'Test results'}</h1>
          <p>Your score summary and answer review.</p>
        </div>
      </div>
      <AsyncState status={result.status} error={result.error} onRetry={result.reload}>
        {data && (
          <>
            <div className="test-result-page__sections">
              <section>
                <h2>Score summary</h2>
                <p>
                  <strong style={{ fontSize: 24, color: 'var(--color-ink)' }}>
                    {data.summary.score}/{data.summary.totalMarks}
                  </strong>
                </p>
                <p>
                  {data.summary.percentage}% · pass mark {data.summary.passingScore}
                </p>
                <p>
                  <span className={`chip ${data.summary.passed ? 'chip--ok' : 'chip--warn'}`}>
                    {data.summary.passed ? 'Passed' : 'Not passed yet'}
                  </span>
                </p>
              </section>
              <section>
                <h2>Answer review</h2>
                <p>{data.summary.correct} correct</p>
                <p>{data.summary.incorrect} incorrect</p>
                <p>{data.summary.unanswered} unanswered</p>
              </section>
              <section>
                <h2>Topic breakdown</h2>
                {data.topicResults.length === 0 ? (
                  <p>No topic results.</p>
                ) : (
                  <ul className="simple-list">
                    {data.topicResults.map((topic) => (
                      <li key={topic.topic.id}>
                        <span>{topic.topic.title}</span>
                        <span>
                          {topic.correctCount}/{topic.totalQuestions} ({topic.accuracy}%)
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <div className="stack" style={{ marginBottom: 18 }}>
              {data.questions.map((question, index) => (
                <article className="panel" key={question.questionId}>
                  <div className="row">
                    <span className="eyebrow">QUESTION {index + 1}</span>
                    <span
                      className={`chip ${
                        question.isCorrect === true
                          ? 'chip--ok'
                          : question.isCorrect === false
                            ? 'chip--bad'
                            : ''
                      }`}
                    >
                      {question.isCorrect === true
                        ? 'Correct'
                        : question.isCorrect === false
                          ? 'Incorrect'
                          : 'Unanswered'}
                    </span>
                    <span className="muted">
                      {question.marksAwarded}/{question.marks} marks
                    </span>
                  </div>
                  <p>{question.questionText}</p>
                  {question.options.length > 0 ? (
                    <ul className="choice-list">
                      {question.options.map((option) => (
                        <li key={option.id}>
                          <div className={`choice${optionClass(question, option.id)}`}>
                            <span>{option.optionText}</span>
                            {option.id === question.selectedOptionId && (
                              <span className="muted">(your answer)</span>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">
                      Your answer: {question.numericAnswer ?? 'none'} · Correct answer:{' '}
                      {question.correctNumeric ?? 'n/a'}
                    </p>
                  )}
                  {question.explanation && <p className="muted">{question.explanation}</p>}
                </article>
              ))}
            </div>
          </>
        )}
      </AsyncState>
      <Link className="button button--secondary" to="/student/tests">
        Return to Tests
      </Link>
    </div>
  );
}

export default TestResultPage;
