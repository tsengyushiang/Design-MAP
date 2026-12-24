/** A framed element with a comment pinned to its corner, and the prompt it becomes. */
export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 32 32" role="img" aria-label="Design MAP">
      <rect width="32" height="32" rx="8" fill="#7c3aed" />
      <rect x="8.5" y="8.5" width="17" height="17" rx="3.5" fill="none" stroke="#fff" strokeWidth="2.2" />
      <path d="m15 13.5 4.5 3.5-4.5 3.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="8.5" cy="8.5" r="4.5" fill="#fbbf24" stroke="#7c3aed" strokeWidth="1.6" />
    </svg>
  )
}
