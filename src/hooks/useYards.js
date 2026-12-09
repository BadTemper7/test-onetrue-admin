import { useCallback, useEffect, useRef, useState } from "react"
import { api, getApiError } from "../lib/api"

export const useYards = () => {
  const [yards, setYards] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const request = useRef(null)
  const refresh = useCallback(async () => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setLoading(true); setError("")
    try {
      const { data } = await api.get("/admin/yards", { signal: controller.signal })
      if (!controller.signal.aborted) setYards(data.yards || [])
    } catch (err) {
      if (!controller.signal.aborted) setError(getApiError(err))
    } finally { if (!controller.signal.aborted) setLoading(false) }
  }, [])
  useEffect(() => {
    refresh()
    const handle = (event) => {
      if (["yard:created", "yard:updated", "booking:sync"].includes(event.detail?.type)) refresh()
    }
    window.addEventListener("otli:realtime", handle)
    return () => { request.current?.abort(); window.removeEventListener("otli:realtime", handle) }
  }, [refresh])
  return { yards, loading, error, refresh }
}
export const yardLabel = (yard) => yard ? `${yard.name} (${yard.code})` : "All Yards"
