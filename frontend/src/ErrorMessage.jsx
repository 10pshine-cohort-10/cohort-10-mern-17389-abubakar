import React from 'react';

export default function ErrorMessage({ message, onRetry, className = '' }) {
  if (!message) return null;

  return (
    <div className={`error-message ${className}`} role="alert">
      <span>{message}</span>
      {onRetry && (
        <button className="button button-quiet" type="button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
