import { useEffect, useState } from 'react'
import { readAddress } from './address.ts'
import { routeOf } from './route.ts'

/** The page named in the address. `onChange` runs when the user moves to another one. */
export function usePage(onChange: () => void) {
  const [hash, setHash] = useState(location.hash)

  useEffect(() => {
    const listen = () => {
      setHash(location.hash)
      onChange()
    }
    addEventListener('hashchange', listen)
    return () => removeEventListener('hashchange', listen)
  }, [onChange])

  return routeOf(hash === location.hash ? readAddress() : hash)
}
