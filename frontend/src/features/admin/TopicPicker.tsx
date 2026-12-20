import { useState } from 'react';
import { useAsyncResource } from '../../lib/query';
import { listParts, listSubjects, listTopics } from '../learning/catalog.api';

type TopicPickerProps = {
  /** Called with the chosen topic id, or '' when no topic is selected. */
  onTopicChange: (topicId: string) => void;
  /** Bump to reload catalog lists (e.g. after creating a part/subject/topic). */
  refreshKey?: number;
  /** Notified of the chosen part and subject ids as they change. */
  onPathChange?: (path: { partId: string; subjectId: string }) => void;
};

/** Cascading part -> subject -> topic selects backed by the public catalog endpoints. */
function TopicPicker({ onTopicChange, refreshKey = 0, onPathChange }: TopicPickerProps) {
  const [partId, setPartId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [topicId, setTopicId] = useState('');

  const parts = useAsyncResource(() => listParts(), [refreshKey]);
  const subjects = useAsyncResource(() => listSubjects(partId), [partId, refreshKey], {
    enabled: Boolean(partId),
  });
  const topics = useAsyncResource(() => listTopics(subjectId), [subjectId, refreshKey], {
    enabled: Boolean(subjectId),
  });

  const changePart = (value: string) => {
    setPartId(value);
    setSubjectId('');
    setTopicId('');
    onTopicChange('');
    onPathChange?.({ partId: value, subjectId: '' });
  };
  const changeSubject = (value: string) => {
    setSubjectId(value);
    setTopicId('');
    onTopicChange('');
    onPathChange?.({ partId, subjectId: value });
  };
  const changeTopic = (value: string) => {
    setTopicId(value);
    onTopicChange(value);
  };

  return (
    <div className="filter-row">
      <label className="form-field">
        <span>CMA part</span>
        <select value={partId} onChange={(event) => changePart(event.target.value)}>
          <option value="">Select a part</option>
          {(parts.data ?? []).map((part) => (
            <option key={part.id} value={part.id}>
              {part.title}
            </option>
          ))}
        </select>
      </label>
      <label className="form-field">
        <span>Subject</span>
        <select
          value={subjectId}
          disabled={!partId}
          onChange={(event) => changeSubject(event.target.value)}
        >
          <option value="">Select a subject</option>
          {(partId ? (subjects.data ?? []) : []).map((subject) => (
            <option key={subject.id} value={subject.id}>
              {subject.title}
            </option>
          ))}
        </select>
      </label>
      <label className="form-field">
        <span>Topic</span>
        <select
          value={topicId}
          disabled={!subjectId}
          onChange={(event) => changeTopic(event.target.value)}
        >
          <option value="">Select a topic</option>
          {(subjectId ? (topics.data ?? []) : []).map((topic) => (
            <option key={topic.id} value={topic.id}>
              {topic.title}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export default TopicPicker;
