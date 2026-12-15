interface Props {
  detail: string;
  onRetry: () => void;
}

export function LoadError({ detail, onRetry }: Props) {
  return (
    <div className="load-error">
      <div role="alert">
        <p>We couldn't load your onboarding plan.</p>
        <p>
          <small className="error-detail">{detail}</small>
        </p>
      </div>
      <button type="button" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
