"use client";

export default function Problem({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="notice-page" role="alert">
      <h1>A clerk has dropped something.</h1>
      <p>Nothing about your lamp has changed.</p>
      <button type="button" className="button button-primary" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
