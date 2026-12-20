import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  FileText,
  Gauge,
  Percent,
  RotateCcw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import AsyncState from '../../components/AsyncState';
import { useAsyncResource } from '../../lib/query';
import { useAuthStore } from '../auth/auth.store';
import { getDashboardSummary } from './dashboard.api';
import '../../styles/dashboard.css';

function formatDate(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString();
}

function DashboardPage() {
  const user = useAuthStore((state) => state.user);
  const summary = useAsyncResource(() => getDashboardSummary(), []);
  const data = summary.data;

  const firstName = (data?.profile.fullName ?? user?.fullName ?? '').split(' ')[0];

  const metrics = [
    {
      label: 'Questions attempted',
      icon: ClipboardCheck,
      value: data ? String(data.practice.distinctQuestionsAttempted) : '',
    },
    {
      label: 'Accuracy',
      icon: Percent,
      value: data ? `${data.practice.accuracy}%` : '',
    },
    {
      label: 'Readiness score',
      icon: Gauge,
      value: data ? `${Math.round(data.readiness.score)}%` : '',
    },
  ];

  return (
    <div className="dashboard-page page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR STUDY SPACE</span>
          <h1>{firstName ? `Good to have you here, ${firstName}.` : 'Good to have you here.'}</h1>
          <p>
            {data?.profile.selectedCmaPart
              ? `${data.profile.selectedCmaPart.title}${
                  data.profile.daysUntilExam !== null
                    ? ` · ${data.profile.daysUntilExam} days until your exam`
                    : ''
                }`
              : 'A calm place to keep your CMA preparation moving.'}
          </p>
        </div>
      </div>

      <AsyncState status={summary.status} error={summary.error} onRetry={summary.reload}>
        <section className="dashboard-page__metrics" aria-label="Study overview">
          {metrics.map(({ label, icon: Icon, value }) => (
            <article className="dashboard-page__metric" key={label}>
              <span className="dashboard-page__metric-icon" aria-hidden="true">
                <Icon size={18} strokeWidth={1.8} />
              </span>
              <span className="dashboard-page__metric-label">{label}</span>
              <strong>{value}</strong>
            </article>
          ))}
        </section>

        <div className="dashboard-page__columns">
          <section className="dashboard-page__panel">
            <div className="dashboard-page__panel-heading">
              <div>
                <span className="eyebrow">PICK UP A SUBJECT</span>
                <h2>Keep learning</h2>
              </div>
              <BookOpen size={19} aria-hidden="true" />
            </div>
            <p>Browse the CMA parts and find the material you want to study.</p>
            <Link className="text-link" to="/student/learn">
              Browse learning <ArrowRight size={16} />
            </Link>
          </section>
          <section className="dashboard-page__panel">
            <div className="dashboard-page__panel-heading">
              <div>
                <span className="eyebrow">ASSESS YOUR KNOWLEDGE</span>
                <h2>Test day, when ready</h2>
              </div>
              <FileText size={19} aria-hidden="true" />
            </div>
            <p>
              {data
                ? `${data.tests.completed} test${data.tests.completed === 1 ? '' : 's'} completed, ${data.tests.passed} passed. Best score ${data.tests.bestPercentage}%.`
                : ''}
            </p>
            <Link className="text-link" to="/student/tests">
              View tests <ArrowRight size={16} />
            </Link>
          </section>
        </div>

        <div className="dashboard-page__columns dashboard-page__columns--secondary">
          <section className="dashboard-page__list-panel">
            <div className="dashboard-page__panel-heading">
              <h2>Recent tests</h2>
              <FileText size={18} aria-hidden="true" />
            </div>
            {data && data.tests.recent.length > 0 ? (
              <ul className="simple-list">
                {data.tests.recent.map((test) => (
                  <li key={test.attemptId}>
                    <Link className="text-link" to={`/student/results/${test.attemptId}`}>
                      {test.title}
                    </Link>
                    <span>
                      {test.percentage}% {test.passed ? '(passed)' : ''}{' '}
                      <span className="muted">{formatDate(test.submittedAt)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="dashboard-page__empty">You have not completed any tests yet.</p>
            )}
          </section>
          <section className="dashboard-page__list-panel">
            <div className="dashboard-page__panel-heading">
              <h2>Weak areas</h2>
              <RotateCcw size={18} aria-hidden="true" />
            </div>
            {data && data.weakAreas.length > 0 ? (
              <ul className="simple-list">
                {data.weakAreas.map((area) => (
                  <li key={area.topic.id}>
                    <span>{area.topic.title}</span>
                    <span>{area.accuracy}%</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="dashboard-page__empty">
                No weak areas yet. Practise some questions to see where to focus.
              </p>
            )}
            <p className="muted">{data ? `${data.mistakes.open} open mistakes to review.` : ''}</p>
            <Link className="text-link" to="/student/revision">
              Open revision <ArrowRight size={16} />
            </Link>
          </section>
        </div>
      </AsyncState>
    </div>
  );
}

export default DashboardPage;
