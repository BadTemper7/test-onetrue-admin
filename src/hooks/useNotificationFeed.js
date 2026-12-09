import { useCallback, useEffect, useRef, useState } from "react"
import { api, getApiError } from "../lib/api"

// The server is authoritative for both notification IDs and unread counts.
// Refreshing the same event never increments the badge twice.
export function useNotificationFeed({ userId, portal }) {
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [notificationLoading, setNotificationLoading] = useState(true)
  const [notificationError, setNotificationError] = useState("")
  const [notificationToast, setNotificationToast] = useState(null)
  const sessionRef = useRef(null)
  const endpoint = `/${portal}/notifications`

  const loadNotifications = useCallback(async ({ silent = false } = {}) => {
    const session = sessionRef.current
    if (!userId || !session || session.userId !== userId) return
    session.controller?.abort()
    const controller = new AbortController()
    session.controller = controller
    if (!silent) setNotificationLoading(true)
    try {
      const { data } = await api.get(`${endpoint}?limit=40`, { signal: controller.signal, timeout: 10000 })
      if (controller.signal.aborted || sessionRef.current !== session) return
      const items = Array.isArray(data.notifications) ? data.notifications : []
      const nextIds = new Set(items.map((item) => item.id))
      const newItem = session.initialized && items.find((item) => !item.isRead && !session.ids.has(item.id))
      if (newItem) setNotificationToast(newItem)
      session.ids = nextIds
      session.initialized = true
      setNotifications(items)
      setUnreadCount(Number(data.unreadCount) || 0)
      setNotificationError("")
    } catch (error) {
      if (!controller.signal.aborted && sessionRef.current === session) setNotificationError(getApiError(error))
    } finally {
      if (!controller.signal.aborted && sessionRef.current === session) setNotificationLoading(false)
    }
  }, [endpoint, userId])

  useEffect(() => {
    const session = { userId, ids: new Set(), initialized: false, controller: null }
    sessionRef.current = session
    setNotifications([])
    setUnreadCount(0)
    setNotificationToast(null)
    setNotificationError("")
    setNotificationLoading(Boolean(userId))
    if (!userId) return undefined
    void loadNotifications()
    let timer
    const schedule = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void loadNotifications({ silent: true }), 200)
    }
    const refreshVisible = () => { if (document.visibilityState !== "hidden") schedule() }
    window.addEventListener("otli:notification", schedule)
    window.addEventListener("focus", refreshVisible)
    document.addEventListener("visibilitychange", refreshVisible)
    const interval = window.setInterval(refreshVisible, 60000)
    return () => {
      sessionRef.current = null
      session.controller?.abort()
      window.clearTimeout(timer)
      window.clearInterval(interval)
      window.removeEventListener("otli:notification", schedule)
      window.removeEventListener("focus", refreshVisible)
      document.removeEventListener("visibilitychange", refreshVisible)
    }
  }, [userId, loadNotifications])

  useEffect(() => {
    if (!notificationToast) return undefined
    const timer = window.setTimeout(() => setNotificationToast(null), 7000)
    return () => window.clearTimeout(timer)
  }, [notificationToast])

  const markNotificationRead = async (notification) => {
    if (!notification || notification.isRead) return
    const session = sessionRef.current
    try {
      await api.patch(`${endpoint}/${notification.id}/read`, {}, { timeout: 10000 })
      if (sessionRef.current === session) await loadNotifications({ silent: true })
    } catch (error) {
      if (sessionRef.current === session) setNotificationError(getApiError(error))
    }
  }
  const handleMarkAllRead = async () => {
    const session = sessionRef.current
    try {
      await api.patch(`${endpoint}/read-all`, {}, { timeout: 10000 })
      if (sessionRef.current === session) await loadNotifications({ silent: true })
    } catch (error) {
      if (sessionRef.current === session) setNotificationError(getApiError(error))
    }
  }
  return { notifications, unreadCount, notificationLoading, notificationError, notificationToast,
    dismissNotificationToast: () => setNotificationToast(null), loadNotifications, markNotificationRead, handleMarkAllRead }
}
