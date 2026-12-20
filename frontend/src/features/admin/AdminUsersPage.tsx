import { useState } from 'react';
import type { FormEvent } from 'react';
import AsyncState from '../../components/AsyncState';
import { ApiRequestError } from '../../lib/api';
import { useAsyncResource } from '../../lib/query';
import { useAuthStore } from '../auth/auth.store';
import { listUsers, updateUserStatus } from './admin.api';
import Pager from './Pager';

function AdminUsersPage() {
  const currentUserId = useAuthStore((state) => state.user?.id);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const users = useAsyncResource(
    () => listUsers({ page, search: search || undefined, status: status || undefined }),
    [page, search, status]
  );
  const items = users.data?.items ?? [];

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const toggle = async (userId: string, current: string) => {
    setBusyId(userId);
    setError('');
    try {
      const updated = await updateUserStatus(userId, current === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE');
      users.setData((existing) =>
        existing
          ? {
              ...existing,
              items: existing.items.map((item) =>
                item.id === userId ? { ...item, status: updated.status } : item
              ),
            }
          : existing
      );
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not update this user.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">ADMIN</span>
          <h1>Users</h1>
          <p>Search accounts and suspend or reactivate access.</p>
        </div>
      </div>
      <form className="filter-row" onSubmit={handleSearch}>
        <label className="form-field">
          <span>Search name or email</span>
          <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
        </label>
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
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
        </label>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <button className="button button--secondary" type="submit">
            Search
          </button>
        </div>
      </form>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <AsyncState
        status={users.status}
        error={users.error}
        onRetry={users.reload}
        isEmpty={items.length === 0}
        emptyTitle="No users match your search."
      >
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Joined</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {items.map((user) => (
                <tr key={user.id}>
                  <td>{user.fullName}</td>
                  <td>{user.email}</td>
                  <td>{user.role ?? 'none'}</td>
                  <td>
                    <span
                      className={`chip${user.status === 'ACTIVE' ? ' chip--ok' : ' chip--warn'}`}
                    >
                      {user.status.toLowerCase()}
                    </span>
                  </td>
                  <td>{new Date(user.createdAt).toLocaleDateString()}</td>
                  <td>
                    <div className="data-table__actions">
                      {user.status !== 'DELETED' && user.id !== currentUserId && (
                        <button
                          className={`button button--small ${user.status === 'ACTIVE' ? 'button--danger' : 'button--primary'}`}
                          type="button"
                          disabled={busyId === user.id}
                          onClick={() => void toggle(user.id, user.status)}
                        >
                          {user.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager meta={users.data?.meta} onPage={setPage} />
      </AsyncState>
    </div>
  );
}

export default AdminUsersPage;
