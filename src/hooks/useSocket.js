import { useEffect, useState } from "react"
import { io } from "socket.io-client"
import { api, SOCKET_URL } from "../lib/api"

const PORTAL = "admin"
const SYNC_INTERVAL_MS = 15000
const EVENT_PREFIXES = /^(client|account|admin|billing_rate|yard|inventory|storage|preAdvice|gateIn|booking|report|socket):/

export const useSocket = ({ token, enabled = true }) => {
  const [connected, setConnected] = useState(false)
  const [events, setEvents] = useState([])

  useEffect(() => {
    setConnected(false)
    setEvents([])
    if (!enabled || !token) return undefined
    let stopped = false
    let inFlight = false
    let pendingForce = false
    let controller
    let bookingRevision = null
    let notificationRevision = null
    let lastFallback = 0

    const publish = (type, payload) => {
      if (stopped) return
      const item = { type, payload, time: new Date().toISOString() }
      if (type.startsWith("notification:")) {
        window.dispatchEvent(new CustomEvent("otli:notification", { detail: item }))
        return
      }
      if (!EVENT_PREFIXES.test(type)) return
      if (type !== "booking:sync") setEvents((prev) => [item, ...prev.slice(0, 49)])
      window.dispatchEvent(new CustomEvent("otli:realtime", { detail: item }))
    }

    // Socket.IO is fast, but is not durable across a disconnect or multiple
    // hosting workers. Check a small MongoDB-backed revision even when connected.
    const sync = async ({ force = false } = {}) => {
      if (stopped || (!force && document.visibilityState === "hidden")) return
      if (inFlight) { if (force) pendingForce = true; return }
      inFlight = true
      controller = new AbortController()
      try {
        const { data } = await api.get(`/${PORTAL}/realtime/revision`, {
          signal: controller.signal, timeout: 10000,
        })
        if (stopped) return
        if (typeof data.bookingRevision !== "string" || typeof data.notificationRevision !== "string") throw new Error("Invalid realtime revision")
        if (force || bookingRevision !== data.bookingRevision) publish("booking:sync", { source: "revision" })
        if (force || notificationRevision !== data.notificationRevision) publish("notification:sync", { source: "revision" })
        bookingRevision = data.bookingRevision
        notificationRevision = data.notificationRevision
      } catch (error) {
        if (stopped || controller.signal.aborted) return
        // During a partial deployment or a temporary probe failure, keep the
        // existing read APIs usable instead of silently stopping refreshes.
        if (Date.now() - lastFallback >= 30000) {
          lastFallback = Date.now()
          publish("booking:sync", { source: "fallback" })
          publish("notification:sync", { source: "fallback" })
        }
      } finally {
        inFlight = false
        if (!stopped && pendingForce) { pendingForce = false; void sync({ force: true }) }
      }
    }

    const socket = io(SOCKET_URL, {
      path: "/socket.io",
      auth: { token },
      transports: ["polling", "websocket"],
      tryAllTransports: true,
      upgrade: true,
      rememberUpgrade: false,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 15000,
      timeout: 15000,
      autoConnect: false,
    })
    const handleConnect = () => {
      setConnected(true)
      void sync({ force: true })
    }
    const handleDisconnect = () => {
      setConnected(false)
      void sync()
    }
    const handleConnectError = () => setConnected(false)
    // No fixed booking-event list: newly added server events are not dropped.
    const handleEvent = (type, payload) => publish(type, payload)
    socket.on("connect", handleConnect)
    socket.on("disconnect", handleDisconnect)
    socket.on("connect_error", handleConnectError)
    socket.onAny(handleEvent)
    socket.connect()

    const resume = () => { if (document.visibilityState !== "hidden") void sync({ force: true }) }
    const interval = window.setInterval(() => void sync(), SYNC_INTERVAL_MS)
    window.addEventListener("focus", resume)
    window.addEventListener("online", resume)
    document.addEventListener("visibilitychange", resume)
    void sync()

    return () => {
      stopped = true
      controller?.abort()
      window.clearInterval(interval)
      window.removeEventListener("focus", resume)
      window.removeEventListener("online", resume)
      document.removeEventListener("visibilitychange", resume)
      socket.offAny(handleEvent)
      socket.off("connect", handleConnect)
      socket.off("disconnect", handleDisconnect)
      socket.off("connect_error", handleConnectError)
      socket.disconnect()
    }
  }, [enabled, token])

  return { connected, events }
}
