import type { PaginationMeta } from '../../types/api';

type PagerProps = {
  meta: PaginationMeta | undefined;
  onPage: (page: number) => void;
};

function Pager({ meta, onPage }: PagerProps) {
  if (!meta || meta.totalPages <= 1) {
    return meta ? <p className="pager">{meta.total} total</p> : null;
  }
  return (
    <div className="pager">
      <span>
        Page {meta.page} of {meta.totalPages} · {meta.total} total
      </span>
      <button
        className="button button--secondary button--small"
        type="button"
        disabled={!meta.hasPreviousPage}
        onClick={() => onPage(meta.page - 1)}
      >
        Previous
      </button>
      <button
        className="button button--secondary button--small"
        type="button"
        disabled={!meta.hasNextPage}
        onClick={() => onPage(meta.page + 1)}
      >
        Next
      </button>
    </div>
  );
}

export default Pager;
