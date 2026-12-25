import { createContext, useContext } from 'react'

export interface Link {
  href: string
  label: string
}

interface Feedback {
  /** Shows a short success message, optionally with a place to go next. */
  notify: (message: string, link?: Link) => void
  clearError: () => void
  /** Asks before something that cannot be undone. */
  confirm: (message: string, action: string) => Promise<boolean>
}

export const FeedbackContext = createContext<Feedback>({
  notify: () => {},
  clearError: () => {},
  confirm: async () => false,
})
export const useFeedback = () => useContext(FeedbackContext)
