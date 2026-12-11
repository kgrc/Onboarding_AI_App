type Props = { done: number; total: number };

export function ProgressBar({ done, total }: Props) {
  if (total === 0) return null;
  const percent = Math.round((done / total) * 100);

  return (
    <div className="progress-bar-wrapper">
      <div className="progress-bar-row">
        <div
          className="progress-bar"
          role="progressbar"
          aria-label="Onboarding progress"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="progress-bar-fill" style={{ width: `${percent}%` }} />
        </div>
        <span className="progress-bar-percent">{percent}%</span>
      </div>
      {percent === 100 && <p className="progress-complete">You're all set! Onboarding complete.</p>}
    </div>
  );
}
