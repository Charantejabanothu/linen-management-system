/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'

type NavigateOptions = {
  replace?: boolean
}

type NavigationContextValue = {
  location: string
  navigate: (path: string, options?: NavigateOptions) => void
}

const NavigationContext = createContext<NavigationContextValue | null>(null)

export function NavigationProvider({ children }: { children: ReactNode }) {
  const [location, setLocation] = useState(window.location.pathname)

  useEffect(() => {
    const handlePopState = () => setLocation(window.location.pathname)
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const navigate = useCallback((path: string, options: NavigateOptions = {}) => {
    if (options.replace) {
      window.history.replaceState(null, '', path)
    } else {
      window.history.pushState(null, '', path)
    }
    setLocation(path)
  }, [])

  const value = useMemo(() => ({ location, navigate }), [location, navigate])

  return (
    <NavigationContext.Provider value={value}>
      {children}
    </NavigationContext.Provider>
  )
}

function useNavigation() {
  const context = useContext(NavigationContext)
  if (!context) {
    throw new Error('Navigation hooks must be used inside NavigationProvider')
  }
  return context
}

export function useLocation() {
  return useNavigation().location
}

export function useNavigate() {
  return useNavigation().navigate
}
