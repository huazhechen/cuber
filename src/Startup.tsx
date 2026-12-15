export function Startup() {
  return (
    <div className="startup" role="status" aria-live="polite">
      <div className="startup-panel">
        <svg className="startup-icon" viewBox="0 0 64 64" aria-hidden="true">
          <rect x="3" y="3" width="58" height="58" rx="18" fill="#e3edff" />
          <path d="M32 12 49 21.5 32 31 15 21.5Z" fill="#729ff1" />
          <path d="M15 24.5 30.5 33.2v18L15 42.3Z" fill="#3872d4" />
          <path d="M49 24.5 33.5 33.2v18L49 42.3Z" fill="#234d9e" />
        </svg>
        <h1>正在打开魔方栈</h1>
      </div>
    </div>
  );
}
