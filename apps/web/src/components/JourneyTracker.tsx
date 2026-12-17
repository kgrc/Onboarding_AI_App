import type { JourneyStep } from "../api";

interface Props {
  steps: JourneyStep[];
  selectedStepId?: string;
  onSelectStep?: (id: string) => void;
}

const statusLabels = { completed: "Completed", current: "In progress", upcoming: "Not started" } as const;

export function JourneyTracker({ steps, selectedStepId, onSelectStep }: Props) {
  const currentIndex = steps.findIndex((s) => s.status === "current");
  const fill = steps.length > 1 && currentIndex > 0 ? (currentIndex / (steps.length - 1)) * 100 : 0;
  const current = steps[currentIndex];
  const selectedId = selectedStepId ?? current?.id;

  return (
    <section className="journey" aria-labelledby="journey-heading">
      <h2 id="journey-heading">Your hiring journey</h2>
      <div className="journey-track">
        <div className="journey-bar" aria-hidden="true">
          <div className="journey-bar-fill" style={{ width: `${fill}%` }} />
        </div>
        <ol className="journey-steps">
          {steps.map((step) => (
            <li
              key={step.id}
              className={`journey-step ${step.status}`}
              aria-current={step.status === "current" ? "step" : undefined}
            >
              <button
                type="button"
                className="journey-step-button"
                aria-pressed={step.id === selectedId}
                onClick={() => onSelectStep?.(step.id)}
              >
                <span className="journey-step-marker" aria-hidden="true">
                  {step.status === "completed" ? "✓" : ""}
                </span>
                <span className="journey-step-name">{step.name}</span>
                <span className="journey-step-status">{statusLabels[step.status]}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      {current && (
        <p className="journey-summary">
          Step {currentIndex + 1} of {steps.length}: {current.name}
        </p>
      )}
    </section>
  );
}
