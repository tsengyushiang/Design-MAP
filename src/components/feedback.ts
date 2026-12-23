import { createContext, useContext } from 'react'

export interface Link {
  href: string
  label: string
}

interface Feedback {
  /** Shows a short success message, optionally with a place to go next. */
  notify: (message: string, link?: Link) => void
  clearError: () => void
}

export const FeedbackContext = createContext<Feedback>({ notify: () => {}, clearError: () => {} })
export const useFeedback = () => useContext(FeedbackContext)
