import { useState } from 'react';
import type { FormEvent } from 'react';
import AsyncState from '../../components/AsyncState';
import { ApiRequestError } from '../../lib/api';
import { useAsyncResource } from '../../lib/query';
import { useAuthStore } from '../auth/auth.store';
import type { AuthUser } from '../auth/auth.types';
import { listParts } from '../learning/catalog.api';
import type { CmaPart } from '../learning/learning.types';
import { getProfile, updateProfile } from './profile.api';
import '../../styles/profile.css';

type ProfileValues = {
  name: string;
  email: string;
  part: string;
  examDate: string;
  weeklyHours: string;
};

function toValues(user: AuthUser): ProfileValues {
  return {
    name: user.fullName ?? '',
    email: user.email ?? '',
    part: user.selectedCmaPartId ?? '',
    examDate: user.targetExamDate ? user.targetExamDate.slice(0, 10) : '',
    weeklyHours:
      user.weeklyStudyHours === null || user.weeklyStudyHours === undefined
        ? ''
        : String(user.weeklyStudyHours),
  };
}

function ProfileForm({ user, parts }: { user: AuthUser; parts: CmaPart[] }) {
  const setUser = useAuthStore((state) => state.setUser);
  const [values, setValues] = useState<ProfileValues>(() => toValues(user));
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const updateField = (field: keyof ProfileValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setMessage('');
    setError('');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const hours = values.weeklyHours.trim();
      const updated = await updateProfile({
        fullName: values.name.trim(),
        selectedCmaPartId: values.part || null,
        targetExamDate: values.examDate || null,
        weeklyStudyHours: hours === '' ? null : Number(hours),
      });
      setUser(updated);
      setValues(toValues(updated));
      setMessage('Your profile has been saved.');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="profile-page__form" onSubmit={(event) => void handleSubmit(event)}>
      <section className="profile-page__section">
        <div className="profile-page__section-heading">
          <h2>About you</h2>
          <p>Your profile details for the student portal.</p>
        </div>
        <div className="profile-page__fields">
          <label className="form-field">
            <span>Full name</span>
            <input
              autoComplete="name"
              required
              minLength={2}
              value={values.name}
              onChange={(event) => updateField('name', event.target.value)}
            />
          </label>
          <label className="form-field">
            <span>
              Email address <small>Read only</small>
            </span>
            <input autoComplete="email" readOnly type="email" value={values.email} />
          </label>
        </div>
      </section>
      <section className="profile-page__section">
        <div className="profile-page__section-heading">
          <h2>Study preferences</h2>
          <p>These details can be changed when you are ready.</p>
        </div>
        <div className="profile-page__fields">
          <label className="form-field">
            <span>Selected CMA part</span>
            <select
              value={values.part}
              onChange={(event) => updateField('part', event.target.value)}
            >
              <option value="">No part selected</option>
              {parts.map((part) => (
                <option key={part.id} value={part.id}>
                  {part.title}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>
              Target exam date <small>Optional</small>
            </span>
            <input
              type="date"
              value={values.examDate}
              onChange={(event) => updateField('examDate', event.target.value)}
            />
          </label>
          <label className="form-field">
            <span>
              Weekly study availability (hours) <small>Optional</small>
            </span>
            <input
              inputMode="numeric"
              max="168"
              min="0"
              step="1"
              type="number"
              value={values.weeklyHours}
              onChange={(event) => updateField('weeklyHours', event.target.value)}
            />
          </label>
        </div>
      </section>
      <div className="profile-page__actions">
        <button className="button button--primary" type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
        {message && (
          <p className="form-message" role="status">
            {message}
          </p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}

function ProfilePage() {
  const profile = useAsyncResource(async () => {
    const [user, parts] = await Promise.all([getProfile(), listParts()]);
    return { user, parts };
  }, []);

  return (
    <div className="profile-page page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR ACCOUNT</span>
          <h1>Study preferences</h1>
          <p>Set the details and study goals you would like to use.</p>
        </div>
      </div>
      <AsyncState status={profile.status} error={profile.error} onRetry={profile.reload}>
        {profile.data && <ProfileForm user={profile.data.user} parts={profile.data.parts} />}
      </AsyncState>
    </div>
  );
}

export default ProfilePage;
