import type { ReactNode } from 'react';
import type { AsyncStatus } from '../types/api';
import UnavailableState from './UnavailableState';

type AsyncStateProps = {
  status: AsyncStatus;
  error?: string | null;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDetail?: string;
  onRetry?: () => void;
  children: ReactNode;
};

function AsyncState({
  status,
  error,
  isEmpty = false,
  emptyTitle = 'Nothing here yet.',
  emptyDetail,
  onRetry,
  children,
}: AsyncStateProps) {
  if (status === 'idle' || status === 'loading') {
    return (
      <div className="page-content" role="status" aria-live="polite">
        Loading…
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="page-content">
        <UnavailableState
          title={error ?? 'Failed to load.'}
          detail={onRetry ? 'You can try again.' : undefined}
        />
        {onRetry && (
          <button className="button button--primary" type="button" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    );
  }

  if (isEmpty) {
    return <UnavailableState title={emptyTitle} detail={emptyDetail} />;
  }

  return <>{children}</>;
}

export default AsyncState;
