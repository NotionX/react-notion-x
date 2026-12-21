// Imported from https://github.com/streamich/react-use
import {
  type Dispatch,
  type EffectCallback,
  type SetStateAction,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from 'react'

const isBrowser = !!globalThis.window
const useIsomorphicLayoutEffect = isBrowser ? useLayoutEffect : useEffect

export const useWindowSize = (
  initialWidth = Infinity,
  initialHeight = Infinity
) => {
  const [state, setState] = useRafState<{ width: number; height: number }>({
    width: isBrowser ? globalThis.window.innerWidth : initialWidth,
    height: isBrowser ? globalThis.window.innerHeight : initialHeight
  })

  useEffect((): (() => void) | void => {
    if (isBrowser) {
      const handler = () => {
        setState({
          width: globalThis.window.innerWidth,
          height: globalThis.window.innerHeight
        })
      }

      globalThis.window.addEventListener('resize', handler)

      return () => {
        globalThis.window.removeEventListener('resize', handler)
      }
    }
  }, [setState])

  return state
}

export const useEffectOnce = (effect: EffectCallback) => {
  const effectRef = useRef(effect)
  useEffect(() => effectRef.current(), [])
}

export const useUnmount = (fn: () => void): void => {
  const fnRef = useRef(fn)

  // Use the latest callback when finally unmounting.
  fnRef.current = fn

  useEffectOnce(() => () => fnRef.current())
}

export const useRafState = <S>(
  initialState: S | (() => S)
): [S, Dispatch<SetStateAction<S>>] => {
  const frame = useRef(0)
  const [state, setState] = useState(initialState)

  const setRafState = useCallback((value: S | ((prevState: S) => S)) => {
    cancelAnimationFrame(frame.current)

    frame.current = requestAnimationFrame(() => {
      setState(value)
    })
  }, [])

  useUnmount(() => {
    cancelAnimationFrame(frame.current)
  })

  return [state, setRafState]
}

type parserOptions<T> =
  | {
      raw: true
    }
  | {
      raw: false
      serializer: (value: T) => string
      deserializer: (value: string) => T
    }

export const useLocalStorage = <T>(
  key: string,
  initialValue?: T,
  options?: parserOptions<T>
): [T | undefined, Dispatch<SetStateAction<T | undefined>>, () => void] => {
  if (isBrowser && !key) {
    throw new Error('useLocalStorage key may not be falsy')
  }

  const deserializer = useCallback(
    (value: string): T =>
      options
        ? options.raw
          ? (value as T)
          : options.deserializer(value)
        : (JSON.parse(value) as T),
    [options]
  )

  const initializer = useRef((key: string): T | undefined => {
    if (!isBrowser) return initialValue

    try {
      const serializer = options
        ? options.raw
          ? String
          : options.serializer
        : JSON.stringify

      const localStorageValue = localStorage.getItem(key)

      if (localStorageValue !== null) {
        return deserializer(localStorageValue)
      } else {
        if (initialValue) {
          localStorage.setItem(key, serializer(initialValue))
        }

        return initialValue
      }
    } catch {
      // If user is in private mode or has storage restriction
      // localStorage can throw. JSON.parse and JSON.stringify
      // can throw, too.
      return initialValue
    }
  })

  const [state, setState] = useState<T | undefined>(() =>
    initializer.current(key)
  )

  useIsomorphicLayoutEffect(() => {
    if (isBrowser) setState(initializer.current(key))
  }, [key])

  const set: Dispatch<SetStateAction<T | undefined>> = useCallback(
    (valOrFunc) => {
      if (!isBrowser) return

      try {
        const newState =
          typeof valOrFunc === 'function'
            ? (valOrFunc as (current: T | undefined) => T | undefined)(state)
            : valOrFunc

        if (newState === undefined) return
        let value: string

        if (options)
          if (options.raw)
            if (typeof newState === 'string') value = newState
            else value = JSON.stringify(newState)
          else if (options.serializer) value = options.serializer(newState)
          else value = JSON.stringify(newState)
        else value = JSON.stringify(newState)

        localStorage.setItem(key, value)
        setState(deserializer(value))
      } catch {
        // If user is in private mode or has storage restriction
        // localStorage can throw. Also JSON.stringify can throw.
      }
    },
    [key, options, state, deserializer]
  )

  const remove = useCallback(() => {
    if (!isBrowser) return

    try {
      localStorage.removeItem(key)
      setState(undefined)
    } catch {
      // If user is in private mode or has storage restriction
      // localStorage can throw.
    }
  }, [key, setState])

  return [state, set, remove]
}

// Style mismatches between server rendering and client hydration can act
// unpredictably. Styles that depend on client state should use this hook to prevent
// a hydration mismatch by preserving the server style until the component is mounted.
// More details here:
// https://github.com/vercel/next.js/issues/17463
export const useClientStyle = (
  clientStyle: React.CSSProperties,
  serverStyle: React.CSSProperties = {}
) => {
  const [isMounted, setIsMounted] = useState(false)

  useEffect(() => {
    setIsMounted(true)
  }, [])

  return isMounted ? clientStyle : serverStyle
}
