// So every screen shows loading, error, empty and success the same way.
import { useEffect } from "react";

export function Loading({ label = "Loading..." }) {
  return (
    <p className="meta loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" /> {label}
    </p>
  );
}

export function ErrorBox({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="error" role="alert">
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="secondary small" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Empty({ children }) {
  return <p className="empty">{children}</p>;
}

// Success confirmation.
export function Success({ message }) {
  if (!message) return null;
  return (
    <p className="success" role="status">
      {message}
    </p>
  );
}

export function FieldError({ id, message }) {
  if (!message) return null;
  return (
    <p className="field-error" id={id} role="alert">
      {message}
    </p>
  );
}

export function usePageTitle(title) {
  useEffect(() => {
    document.title = `${title} | DNE Dietary Planner`;
  }, [title]);
}

export function PageHeader({ title, intro }) {
  usePageTitle(title);
  return (
    <header className="page-head">
      <h1>{title}</h1>
      {intro && <p>{intro}</p>}
    </header>
  );
}
