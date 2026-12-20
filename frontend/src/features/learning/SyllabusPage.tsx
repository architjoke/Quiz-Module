import { useState } from 'react';
import { Link } from 'react-router-dom';
import AsyncState from '../../components/AsyncState';
import { useAsyncResource } from '../../lib/query';
import { useAuthStore } from '../auth/auth.store';
import { listParts, listSubjects, listTopics } from './catalog.api';
import type { Subject, Topic } from './learning.types';
import '../../styles/syllabus.css';

type SubjectWithTopics = { subject: Subject; topics: Topic[] };

function SyllabusPage() {
  const preferredPartId = useAuthStore((state) => state.user?.selectedCmaPartId ?? null);
  const [chosenPartId, setChosenPartId] = useState<string | null>(null);

  const parts = useAsyncResource(() => listParts(), []);
  const partList = parts.data ?? [];
  const partId =
    chosenPartId ??
    (preferredPartId && partList.some((part) => part.id === preferredPartId)
      ? preferredPartId
      : (partList[0]?.id ?? null));
  const selectedPart = partList.find((part) => part.id === partId);

  const syllabus = useAsyncResource<SubjectWithTopics[]>(
    async () => {
      if (!partId) return [];
      const subjects = await listSubjects(partId);
      return Promise.all(
        subjects.map(async (subject) => ({ subject, topics: await listTopics(subject.id) }))
      );
    },
    [partId],
    { enabled: Boolean(partId) }
  );

  return (
    <div className="syllabus-page page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">LEARNING LIBRARY</span>
          <h1>Explore the syllabus</h1>
          <p>Choose a CMA part to browse its subjects and topics.</p>
        </div>
        <label className="syllabus-page__selector">
          <span>CMA part</span>
          <select
            value={partId ?? ''}
            disabled={partList.length === 0}
            onChange={(event) => setChosenPartId(event.target.value)}
          >
            {partList.map((part) => (
              <option key={part.id} value={part.id}>
                {part.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      <AsyncState
        status={parts.status}
        error={parts.error}
        onRetry={parts.reload}
        isEmpty={partList.length === 0}
        emptyTitle="No CMA parts are available yet."
        emptyDetail="Parts will appear here once they are published."
      >
        <section className="syllabus-page__content">
          <div className="syllabus-page__part-label">
            {(selectedPart?.slug ?? '').replace(/-/g, ' ').toUpperCase() || 'CMA PART'}
          </div>
          <h2>{selectedPart?.title}</h2>
          <AsyncState
            status={syllabus.status}
            error={syllabus.error}
            onRetry={syllabus.reload}
            isEmpty={(syllabus.data ?? []).length === 0}
            emptyTitle="No subjects have been added to this part yet."
          >
            {(syllabus.data ?? []).map(({ subject, topics }) => (
              <div key={subject.id}>
                <h3 className="subject-title">{subject.title}</h3>
                {topics.length === 0 ? (
                  <p className="muted">No topics yet.</p>
                ) : (
                  <ul className="topic-list">
                    {topics.map((topic) => (
                      <li key={topic.id}>
                        <Link
                          to={`/student/learn/${topic.id}`}
                          state={{ topicTitle: topic.title, subjectTitle: subject.title }}
                        >
                          {topic.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </AsyncState>
        </section>
      </AsyncState>
    </div>
  );
}

export default SyllabusPage;
