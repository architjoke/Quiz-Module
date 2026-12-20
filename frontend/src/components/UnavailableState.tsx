import { CircleOff } from 'lucide-react';

type UnavailableStateProps = {
  title: string;
  detail?: string;
};

function UnavailableState({ title, detail }: UnavailableStateProps) {
  return (
    <div className="unavailable-state" role="status">
      <span className="unavailable-state__icon" aria-hidden="true">
        <CircleOff size={18} strokeWidth={1.7} />
      </span>
      <div>
        <p className="unavailable-state__title">{title}</p>
        {detail && <p className="unavailable-state__detail">{detail}</p>}
      </div>
    </div>
  );
}

export default UnavailableState;
