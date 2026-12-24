export const STATES = ['default', 'hover', 'focus', 'active', 'disabled'] as const
export const STATUSES = ['draft', 'open', 'sent', 'resolved'] as const
/** What the user does in a step. */
export const TRIGGERS = ['click', 'hover', 'focus', 'input', 'keypress'] as const
/** What comes of it. The project's own JavaScript does it: the map only records it. */
export const STEP_TYPES = ['navigate', 'open-modal', 'update'] as const
