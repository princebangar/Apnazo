import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { developerAPI, errText } from "./api"

/**
 * The server's status, asked once when the panel opens and then every POLL_MS while the tab is being looked at. The header and
 * the dashboard read the same answer.
 */
const POLL_MS = 20_000
const Ctx = createContext(null)

export function ServerProvider({ children }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const running = useRef(null)

  const reload = useCallback(() => {
    running.current ||= (async () => {
      setLoading(true)
      try {
        const next = await developerAPI.overview()
        setData({ ...next, at: Date.now() })
        setError("")
      } catch (err) {
        setError(errText(err, "Could not load the server status"))
      } finally {
        setLoading(false)
        running.current = null
      }
    })()
    return running.current
  }, [])

  useEffect(() => {
    reload()
    const timer = setInterval(() => { if (!document.hidden) reload() }, POLL_MS)
    return () => clearInterval(timer)
  }, [reload])

  const setFlags = useCallback((flags) => setData((d) => (d ? { ...d, flags } : d)), [])
  const value = useMemo(() => ({ data, error, loading, reload, setFlags }), [data, error, loading, reload, setFlags])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useServer = () => useContext(Ctx)
