import { useEffect, useMemo, useState } from "react"
import {
  Boxes,
  CalendarRange,
  Container,
  Download,
  FileText,
  LayoutDashboard,
  ListFilter,
  Printer,
  RefreshCw,
  Ship,
  Warehouse,
} from "lucide-react"
import Alert from "../../components/Alert"
import ModalCloseButton from "../../components/ui/ModalCloseButton"
import TableCrudActions from "../../components/table/TableCrudActions"
import Pagination from "../../components/table/Pagination"
import ContainerClassificationBadges from "../../components/ui/ContainerClassificationBadges"
import ContainerClassificationFilters from "../../components/ui/ContainerClassificationFilters"
import ModernDateInput from "../../components/ModernDateInput"
import { api, getApiError } from "../../lib/api"
import { usePagination } from "../../hooks/usePagination"
import TableLoadingRow from "../../components/table/TableLoadingRow"
import { YardSelectField } from "../../components/ui/YardSelect"
import { useYards, yardLabel } from "../../hooks/useYards"

const emptyCounts = { 20: 0, 40: 0, total: 0 }
const emptyReport = {
  totalContainersInYard: 0,
  legacyContainers: 0,
  empty: emptyCounts,
  laden: emptyCounts,
  international: emptyCounts,
  local: emptyCounts,
  totalTeu: 0,
  totalFeu: 0,
  releasedContainers: 0,
  totalRecordedRevenue: 0,
  clientRevenue: [],
  clientOptions: [],
}

const periodOptions = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
  { value: "specific_date", label: "Specific Date" },
  { value: "all_time", label: "All Time" },
]

const contentOptions = [
  { value: "all", label: "All Analytics" },
  { value: "overview", label: "Overview Cards" },
  { value: "containers", label: "Container Breakdown" },
  { value: "revenue", label: "Revenue by Client" },
  { value: "releases", label: "Release Reports" },
  { value: "capacity", label: "Capacity Summary" },
]

const formatDateTime = (value) => {
  if (!value) return "-"
  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  }).format(new Date(value))
}

const formatDateOnly = (value) => {
  if (!value) return ""
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

const formatPeriodDate = (value) => {
  if (!value) return ""
  return new Intl.DateTimeFormat("en-PH", { dateStyle: "medium" }).format(new Date(`${value}T00:00:00`))
}

const getPeriodRange = (period, referenceDate = new Date(), specificDate = "") => {
  const end = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate())
  let start = new Date(end)

  if (period === "specific_date") {
    const selected = specificDate || formatDateOnly(end)
    return { startDate: selected, endDate: selected }
  }

  if (period === "daily") {
    return { startDate: formatDateOnly(start), endDate: formatDateOnly(end) }
  }

  if (period === "weekly") {
    const mondayOffset = (start.getDay() + 6) % 7
    start.setDate(start.getDate() - mondayOffset)
    return { startDate: formatDateOnly(start), endDate: formatDateOnly(end) }
  }

  if (period === "monthly") {
    start = new Date(end.getFullYear(), end.getMonth(), 1)
    return { startDate: formatDateOnly(start), endDate: formatDateOnly(end) }
  }

  if (period === "yearly") {
    start = new Date(end.getFullYear(), 0, 1)
    return { startDate: formatDateOnly(start), endDate: formatDateOnly(end) }
  }

  return { startDate: "", endDate: "" }
}

const formatCurrency = (value) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0)

const initialFilters = { yardId: "", startDate: "", endDate: "", clientId: "", loadStatus: "all", rateType: "all", recordSource: "all" }

// Keep the icon and value in one compact row on phones, then give labels their
// own full-width line. Longer totals get a full-width mobile card.
const ReportOverviewCard = ({ icon: Icon, label, value, expanded = false }) => (
  <article
    className={`card grid min-w-0 max-w-full grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1 overflow-hidden border border-slate-200/80 p-4 sm:grid-cols-[2.75rem_minmax(0,1fr)] sm:gap-x-3 sm:p-5 print:border print:shadow-none ${
      expanded ? "col-span-2 sm:col-span-1" : ""
    }`}
  >
    <span className="row-start-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-950 text-white sm:row-span-2 sm:h-11 sm:w-11 sm:rounded-2xl">
      <Icon size={19} aria-hidden="true" />
    </span>
    <p
      className="min-w-0 max-w-full text-xl font-black leading-tight tracking-tight tabular-nums text-slate-950 sm:text-2xl [overflow-wrap:anywhere]"
      title={String(value)}
    >
      {value}
    </p>
    <p className="col-span-2 mt-1 max-w-full text-[10px] font-bold uppercase leading-snug tracking-wide text-slate-600 sm:col-span-1 sm:mt-0 sm:text-xs [overflow-wrap:break-word]">
      {label}
    </p>
  </article>
)

const AdminReports = () => {
  const directory = useYards()
  // Draft values change with the controls. Queries and exports always use the
  // filters last applied by the user, never unsaved form changes.
  const [filters, setFilters] = useState(initialFilters)
  const [appliedFilters, setAppliedFilters] = useState(initialFilters)
  const [datePeriod, setDatePeriod] = useState("all_time")
  const [specificDate, setSpecificDate] = useState(formatDateOnly(new Date()))
  const [contentView, setContentView] = useState("all")
  const [report, setReport] = useState(emptyReport)
  const [generatedAt, setGeneratedAt] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [releaseItems, setReleaseItems] = useState([])
  const [releasePage, setReleasePage] = useState(1)
  const [releasePageSize, setReleasePageSize] = useState(10)
  const [releaseMeta, setReleaseMeta] = useState({ totalItems: 0, totalPages: 1 })
  const [releaseLoading, setReleaseLoading] = useState(false)
  const [releaseError, setReleaseError] = useState("")
  const [exportingSection, setExportingSection] = useState("")
  const [exportError, setExportError] = useState("")
  const [refreshKey, setRefreshKey] = useState(0)
  const [selectedReportRow, setSelectedReportRow] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    const loadOverview = async () => {
      try {
        setLoading(true)
        setError("")
        const { data } = await api.get("/admin/reports/overview", {
          params: appliedFilters, signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setReport(data.report || emptyReport)
        setGeneratedAt(data.generatedAt || new Date().toISOString())
      } catch (err) {
        if (!controller.signal.aborted) setError(getApiError(err))
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    loadOverview()
    return () => controller.abort()
  }, [appliedFilters, refreshKey])

  const showReleases = contentView === "all" || contentView === "releases"
  useEffect(() => {
    if (!showReleases) return undefined
    const controller = new AbortController()
    const loadReleases = async () => {
      try {
        setReleaseLoading(true)
        setReleaseError("")
        setReleaseItems([])
        const { data } = await api.get("/admin/reports/releases", {
          params: { ...appliedFilters, page: releasePage, pageSize: releasePageSize },
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setReleaseItems(data.items || [])
        setReleaseMeta(data.pagination || { totalItems: 0, totalPages: 1 })
        if (data.pagination?.page && data.pagination.page !== releasePage) {
          setReleasePage(data.pagination.page)
        }
      } catch (err) {
        if (!controller.signal.aborted) setReleaseError(getApiError(err))
      } finally {
        if (!controller.signal.aborted) setReleaseLoading(false)
      }
    }
    loadReleases()
    return () => controller.abort()
  }, [appliedFilters, releasePage, releasePageSize, showReleases, refreshKey])

  const reportPaginationKey = `${generatedAt}|${appliedFilters.startDate}|${appliedFilters.endDate}|${appliedFilters.clientId}|${appliedFilters.loadStatus}|${appliedFilters.rateType}|${appliedFilters.recordSource}|${appliedFilters.yardId}`
  const revenuePagination = usePagination(report.clientRevenue || [], 10, `revenue|${reportPaginationKey}`)
  const releasePagination = {
    page: releasePage,
    setPage: setReleasePage,
    pageSize: releasePageSize,
    setPageSize: (value) => { setReleasePageSize(Number(value)); setReleasePage(1) },
    totalItems: releaseMeta.totalItems,
    totalPages: releaseMeta.totalPages,
    startItem: releaseMeta.totalItems ? (releasePage - 1) * releasePageSize + 1 : 0,
    endItem: Math.min(releasePage * releasePageSize, releaseMeta.totalItems),
  }

  const activeRange = useMemo(() => getPeriodRange(datePeriod, new Date(), specificDate), [datePeriod, specificDate])

  const periodLabel = datePeriod === "all_time"
    ? "All available records"
    : activeRange.startDate === activeRange.endDate
      ? formatPeriodDate(activeRange.startDate)
      : `${formatPeriodDate(activeRange.startDate)} to ${formatPeriodDate(activeRange.endDate)}`

  const handlePeriodChange = (period) => {
    const range = getPeriodRange(period, new Date(), specificDate)
    setDatePeriod(period)
    setFilters((current) => ({ ...current, ...range }))
  }

  const handleSpecificDateChange = (event) => {
    const value = event.target.value
    setSpecificDate(value)
    setDatePeriod("specific_date")
    setFilters((current) => ({ ...current, startDate: value, endDate: value }))
  }

  const applyFilters = () => {
    const nextFilters = { ...filters, ...getPeriodRange(datePeriod, new Date(), specificDate) }
    setFilters(nextFilters)
    setReleasePage(1)
    setSelectedReportRow(null)
    setExportError("")
    setAppliedFilters(nextFilters)
  }

  const resetFilters = () => {
    const nextFilters = { ...initialFilters }
    setDatePeriod("all_time")
    setSpecificDate(formatDateOnly(new Date()))
    setContentView("all")
    setFilters(nextFilters)
    setReleasePage(1)
    setSelectedReportRow(null)
    setExportError("")
    setAppliedFilters(nextFilters)
  }

  const exportCsv = async (section = contentView) => {
    if (exportingSection || loading || (showReleases && releaseLoading)) return
    setExportingSection(section)
    setExportError("")
    try {
      // No page/pageSize is supplied: the server streams every record that
      // matches the applied filters, regardless of the visible table page.
      const { data } = await api.get("/admin/reports/export", {
        params: { ...appliedFilters, section },
        responseType: "blob",
        timeout: 0,
      })
      const url = URL.createObjectURL(data)
      const link = document.createElement("a")
      link.href = url
      link.download = `yard-report-${section}-${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      setExportError(getApiError(err))
    } finally {
      setExportingSection("")
    }
  }

  const summaryCards = [
    { label: "Containers in Yard", value: report.totalContainersInYard || 0, icon: Warehouse },
    { label: "Legacy Records", value: report.legacyContainers || 0, icon: FileText },
    { label: "Empty Containers", value: report.empty?.total || 0, icon: Container },
    { label: "Laden Containers", value: report.laden?.total || 0, icon: Boxes },
    { label: "Local Containers", value: report.local?.total || 0, icon: Warehouse },
    { label: "International", value: report.international?.total || 0, icon: Ship },
    { label: "Completed Releases", value: report.releasedContainers || 0, icon: FileText, expanded: true },
    { label: "Recorded Revenue", value: formatCurrency(report.totalRecordedRevenue), icon: Download, expanded: true },
  ]

  const showOverview = contentView === "all" || contentView === "overview"
  const showContainers = contentView === "all" || contentView === "containers"
  const showRevenue = contentView === "all" || contentView === "revenue"
  const showCapacity = contentView === "all" || contentView === "capacity"

  return (
    <div className="space-y-6 print:space-y-4">
      <div className="card p-5 print:shadow-none otli-module-frame">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between otli-module-hero otli-module-hero--plain">
          <div>
            <div className="text-sm font-black uppercase tracking-wide text-emerald-700">Analytics Module</div>
            <h2 className="mt-1 text-2xl font-black text-slate-950">Yard and Revenue Analytics</h2>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500">
              Overview totals cover all matching records. Release history is paginated; CSV exports include every record matching the applied filters.
            </p>
            <p className="mt-2 text-xs font-bold text-slate-400">Generated: {formatDateTime(generatedAt)} • Yard: {appliedFilters.yardId ? yardLabel(directory.yards.find((yard) => yard.id === appliedFilters.yardId) || { name: "Selected yard", code: appliedFilters.yardId }) : "All Yards"}</p>
          </div>

          <div className="flex flex-wrap gap-2 print:hidden">
            <button type="button" className="btn-secondary" onClick={() => setRefreshKey((key) => key + 1)} disabled={loading || releaseLoading}>
              <RefreshCw size={17} /> {loading ? "Loading..." : "Refresh"}
            </button>
            <button type="button" className="btn-secondary" onClick={() => window.print()}>
              <Printer size={17} /> Print
            </button>
            <button type="button" className="btn-primary" onClick={() => exportCsv(contentView)} disabled={loading || releaseLoading || Boolean(exportingSection)}>
              <Download size={17} /> {exportingSection === contentView ? "Exporting..." : "Export CSV"}
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 print:hidden">
          <div className="mb-4 flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-slate-950 text-white"><ListFilter size={17} /></span>
            <div>
              <h3 className="font-black text-slate-900">Analytics Filters</h3>
              <p className="text-xs font-semibold text-slate-500">Use a preset period or select an exact date from the calendar.</p>
            </div>
          </div>

          <div className="otli-report-filter-grid">
            <YardSelectField {...directory} value={filters.yardId} onChange={(yardId) => setFilters((current) => ({ ...current, yardId }))} label="Yard" />
            <label className="block">
              <span className="mb-1.5 block text-xs font-black uppercase tracking-wide text-slate-500">Content to Show</span>
              <select className="input" value={contentView} onChange={(event) => setContentView(event.target.value)}>
                {contentOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-black uppercase tracking-wide text-slate-500">Date Period</span>
              <select className="input" value={datePeriod} onChange={(event) => handlePeriodChange(event.target.value)}>
                {periodOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>

            <div className="relative z-30">
              <ModernDateInput
                label="Specific Date"
                type="date"
                name="specificDate"
                value={specificDate}
                onChange={handleSpecificDateChange}
                clearable={false}
                variant="compact"
                hint="Selecting a date switches the report to that day."
              />
            </div>

            <label className="block">
              <span className="mb-1.5 block text-xs font-black uppercase tracking-wide text-slate-500">Client</span>
              <select className="input" value={filters.clientId} onChange={(event) => setFilters((current) => ({ ...current, clientId: event.target.value }))}>
                <option value="">All Clients</option>
                {(report.clientOptions || []).map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-black uppercase tracking-wide text-slate-500">Record Source</span>
              <select className="input" value={filters.recordSource} onChange={(event) => setFilters((current) => ({ ...current, recordSource: event.target.value }))}>
                <option value="all">All record sources</option>
                <option value="client_booking">Client booking</option>
                <option value="legacy_migration">Legacy migration</option>
                <option value="admin_manual">Admin manual</option>
              </select>
            </label>

            <ContainerClassificationFilters
              loadStatus={filters.loadStatus}
              rateType={filters.rateType}
              onLoadStatusChange={(loadStatus) => setFilters((current) => ({ ...current, loadStatus }))}
              onRateTypeChange={(rateType) => setFilters((current) => ({ ...current, rateType }))}
              selectClassName="input"
            />

            <div className="otli-report-filter-actions">
              <button type="button" className="btn-primary min-w-0" onClick={applyFilters} disabled={loading}>
                <FileText size={17} /> Apply
              </button>
              <button type="button" className="btn-secondary" onClick={resetFilters} disabled={loading}>
                Reset
              </button>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">
            <CalendarRange size={15} className="shrink-0" /> <span>Selected period (click Apply to update): {periodLabel}</span>
          </div>
        </div>

        <div className="mt-4"><Alert type="error">{error}</Alert></div>
      </div>

      {showOverview && (
        <section>
          <div className="mb-3 flex items-center gap-2">
            <LayoutDashboard size={18} className="text-emerald-700" />
            <h3 className="font-black text-slate-900">Overview</h3>
          </div>
          <div className="otli-kpi-grid grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {summaryCards.map(({ label, value, icon, expanded }) => (
              <ReportOverviewCard
                key={label}
                icon={icon}
                label={label}
                value={value}
                expanded={expanded}
              />
            ))}
          </div>
        </section>
      )}

      {showContainers && (
        <section>
          <div className="mb-3">
            <h3 className="font-black text-slate-900">Container Breakdown</h3>
            <p className="text-sm font-semibold text-slate-500">Current yard inventory separated by condition and classification.</p>
          </div>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            <ReportSection title="Total Empty Container" counts={report.empty} />
            <ReportSection title="Laden Container" counts={report.laden} />
            <ReportSection title="Local Container" counts={report.local} />
            <ReportSection title="International Container" counts={report.international} />
          </div>
        </section>
      )}

      {showRevenue && (
        <div className="card overflow-hidden print:border print:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
            <div>
              <h3 className="text-lg font-black text-slate-950">Revenue by Client</h3>
              <p className="mt-1 text-sm font-semibold text-slate-500">Ranks clients across all matching completed releases, not just the visible page.</p>
            </div>
            <button type="button" className="btn-secondary print:hidden" onClick={() => exportCsv("revenue")} disabled={loading || releaseLoading || Boolean(exportingSection)}>
              <Download size={16} /> {exportingSection === "revenue" ? "Exporting..." : "Export All Filtered"}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="otli-data-table w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Rank</th>
                  <th className="px-5 py-3">Client</th>
                  <th className="px-5 py-3">Completed Releases</th>
                  <th className="px-5 py-3">Subtotal</th>
                  <th className="px-5 py-3">VAT</th>
                  <th className="px-5 py-3 text-right">Revenue</th>
                  <th className="px-5 py-3 text-right print:hidden">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading && (report.clientRevenue || []).length === 0 && <TableLoadingRow colSpan={7} rows={6} actionColumn label="Loading revenue report" />}
                {revenuePagination.paginatedItems.map((client, index) => {
                  const rank = (revenuePagination.page - 1) * revenuePagination.pageSize + index + 1
                  return (
                  <tr key={client.clientId}>
                    <td className="px-5 py-4 font-black text-slate-500">#{rank}</td>
                    <td className="px-5 py-4 font-black text-slate-950">{client.clientName}</td>
                    <td className="px-5 py-4 font-bold text-slate-600">{client.bookingCount}</td>
                    <td className="px-5 py-4 font-bold text-slate-600">{formatCurrency(client.subtotal)}</td>
                    <td className="px-5 py-4 font-bold text-slate-600">{formatCurrency(client.vat)}</td>
                    <td className="px-5 py-4 text-right font-black text-emerald-700">{formatCurrency(client.revenue)}</td>
                    <td className="px-5 py-4 print:hidden">
                      <TableCrudActions
                        recordLabel={`${client.clientName || "client"} revenue report`}
                        onView={() => setSelectedReportRow({ type: "client", rank, data: client })}
                        editDisabled
                        deleteDisabled
                        editLabel="Generated report summaries cannot be edited"
                        deleteLabel="Generated report summaries cannot be deleted"
                      />
                    </td>
                  </tr>
                  )
                })}
                {!loading && (report.clientRevenue || []).length === 0 && (
                  <tr>
                    <td colSpan="7" className="px-5 py-10 text-center font-bold text-slate-500">
                      No completed release revenue found for the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="print:hidden">
            <Pagination {...revenuePagination} pageSizeOptions={[10]} />
          </div>
        </div>
      )}

      {showReleases && (
        <div className="card overflow-hidden print:border print:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
            <div>
              <h3 className="text-lg font-black text-slate-950">Release Container History</h3>
              <p className="mt-1 text-sm font-semibold text-slate-500">Showing one page at a time. Export includes all matching Gate-Out completions.</p>
            </div>
            <button type="button" className="btn-secondary print:hidden" onClick={() => exportCsv("releases")} disabled={loading || releaseLoading || Boolean(exportingSection)}>
              <Download size={16} /> {exportingSection === "releases" ? "Exporting..." : "Export All Filtered"}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="otli-data-table w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Report</th>
                  <th className="px-5 py-3">Client</th>
                  <th className="px-5 py-3">Container</th>
                  <th className="px-5 py-3">Load / Market</th>
                  <th className="px-5 py-3">Source</th>
                  <th className="px-5 py-3">Released</th>
                  <th className="px-5 py-3">Billing Days</th>
                  <th className="px-5 py-3">Gate-In Payment</th>
                  <th className="px-5 py-3">Gate-Out Payment</th>
                  <th className="px-5 py-3">Total Billing</th>
                  <th className="px-5 py-3">Subtotal</th>
                  <th className="px-5 py-3">VAT</th>
                  <th className="px-5 py-3 text-right">Revenue</th>
                  <th className="px-5 py-3 text-right print:hidden">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {releaseLoading && <TableLoadingRow colSpan={14} rows={6} actionColumn label="Loading release report" />}
                {!releaseLoading && releaseItems.map((item) => (
                  <tr key={item.id}>
                    <td className="px-5 py-4 font-black text-emerald-700">{item.reportNumber}<p className="text-xs font-semibold text-slate-500">{item.yardName || "Unassigned yard"}</p></td>
                    <td className="px-5 py-4 font-black text-slate-950">{item.clientName}</td>
                    <td className="px-5 py-4"><div className="font-black text-slate-900">{item.containerNumber}</div><div className="text-xs font-semibold text-slate-400">{item.containerSize} FT</div></td>
                    <td className="px-5 py-4"><ContainerClassificationBadges loadStatus={item.containerLoadStatus} rateType={item.rateType} compact /></td>
                    <td className="px-5 py-4">{item.recordSource === "legacy_migration" ? <span className="rounded-full bg-violet-100 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-violet-700">Legacy</span> : <span className="text-xs font-bold text-slate-500">Client Booking</span>}</td>
                    <td className="px-5 py-4 font-semibold text-slate-600">{formatDateTime(item.releasedAt)}</td>
                    <td className="px-5 py-4 font-bold text-slate-600">{item.billingDays || 0}</td>
                    <td className="px-5 py-4 font-bold text-amber-700">{formatCurrency(item.gateInPaymentTotal)}</td>
                    <td className="px-5 py-4 font-bold text-blue-700">{formatCurrency(item.gateOutPaymentTotal)}</td>
                    <td className="px-5 py-4 font-black text-emerald-700">{formatCurrency(item.totalBillingAmount)}</td>
                    <td className="px-5 py-4 font-bold text-slate-600">{formatCurrency(item.billingSubtotal)}</td>
                    <td className="px-5 py-4 font-bold text-slate-600">{formatCurrency(item.vatAmount)}</td>
                    <td className="px-5 py-4 text-right font-black text-emerald-700">{formatCurrency(item.revenueTotal)}</td>
                    <td className="px-5 py-4 print:hidden">
                      <TableCrudActions
                        recordLabel={`release report ${item.reportNumber || item.id || "record"}`}
                        onView={() => setSelectedReportRow({ type: "release", data: item })}
                        editDisabled
                        deleteDisabled
                        editLabel="Completed release reports are immutable and cannot be edited"
                        deleteLabel="Completed release reports are immutable and cannot be deleted"
                      />
                    </td>
                  </tr>
                ))}
                {!releaseLoading && !releaseError && releaseItems.length === 0 && (
                  <tr>
                    <td colSpan="14" className="px-5 py-10 text-center font-bold text-slate-500">
                      No release completion reports found for the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="print:hidden">
            <Pagination {...releasePagination} pageSizeOptions={[10, 20, 50, 100]} />
          </div>
        </div>
      )}

      {showCapacity && (
        <div className="card overflow-hidden print:border print:shadow-none">
          <div className="border-b border-slate-200 p-5">
            <h3 className="text-lg font-black text-slate-950">Capacity Equivalent Summary</h3>
            <p className="mt-1 text-sm font-semibold text-slate-500">20 FT container = 1 TEU or 0.5 FEU. 40 FT container = 2 TEU or 1 FEU.</p>
          </div>
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <CapacityCard label="TEU" description="Twenty-Foot Equivalent Unit" value={report.totalTeu || 0} />
            <CapacityCard label="FEU" description="Forty-Foot Equivalent Unit" value={report.totalFeu || 0} />
          </div>
        </div>
      )}

      {selectedReportRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm print:hidden">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-row-details-title"
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white shadow-2xl"
          >
            <header className="flex items-start justify-between gap-4 border-b border-slate-200 p-6">
              <div>
                <p className="text-xs font-black uppercase tracking-widest text-emerald-700">Read-only report</p>
                <h2 id="report-row-details-title" className="mt-1 text-2xl font-black text-slate-950">
                  {selectedReportRow.type === "client" ? "Client Revenue Details" : "Release Report Details"}
                </h2>
              </div>
              <ModalCloseButton onClick={() => setSelectedReportRow(null)} label="Close report details" />
            </header>

            {selectedReportRow.type === "client" ? (
              <div className="grid gap-4 p-6 sm:grid-cols-2">
                <ReportDetail label="Rank" value={`#${selectedReportRow.rank}`} />
                <ReportDetail label="Client" value={selectedReportRow.data.clientName} />
                <ReportDetail label="Completed Releases" value={selectedReportRow.data.bookingCount || 0} />
                <ReportDetail label="Subtotal" value={formatCurrency(selectedReportRow.data.subtotal)} />
                <ReportDetail label="VAT" value={formatCurrency(selectedReportRow.data.vat)} />
                <ReportDetail label="Total Revenue" value={formatCurrency(selectedReportRow.data.revenue)} emphasis />
              </div>
            ) : (
              <div className="grid gap-4 p-6 sm:grid-cols-2">
                <ReportDetail label="Report Number" value={selectedReportRow.data.reportNumber} />
                <ReportDetail label="Yard" value={selectedReportRow.data.yardName || "Unassigned yard"} />
                <ReportDetail label="Released At" value={formatDateTime(selectedReportRow.data.releasedAt)} />
                <ReportDetail label="Client" value={selectedReportRow.data.clientName} />
                <ReportDetail label="Container" value={selectedReportRow.data.containerNumber} />
                <ReportDetail label="Container Size" value={`${selectedReportRow.data.containerSize || "-"} FT`} />
                <ReportDetail label="Load Status" value={selectedReportRow.data.containerLoadStatus || "Unknown"} capitalize />
                <ReportDetail label="Classification" value={selectedReportRow.data.rateType} capitalize />
                <ReportDetail label="Billing Days" value={selectedReportRow.data.billingDays || 0} />
                <ReportDetail label="Gate-In Payment" value={formatCurrency(selectedReportRow.data.gateInPaymentTotal)} />
                <ReportDetail label="Gate-Out Payment" value={formatCurrency(selectedReportRow.data.gateOutPaymentTotal)} />
                <ReportDetail label="Total Billing" value={formatCurrency(selectedReportRow.data.totalBillingAmount)} emphasis />
                <ReportDetail label="Subtotal" value={formatCurrency(selectedReportRow.data.billingSubtotal)} />
                <ReportDetail label="VAT" value={formatCurrency(selectedReportRow.data.vatAmount)} />
                <ReportDetail label="Recorded Revenue" value={formatCurrency(selectedReportRow.data.revenueTotal)} emphasis />
              </div>
            )}

            <footer className="flex justify-end border-t border-slate-200 p-5">
              <button type="button" className="btn-secondary" onClick={() => setSelectedReportRow(null)}>
                Close
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  )
}

const ReportSection = ({ title, counts = emptyCounts }) => (
  <section className="card overflow-hidden print:border print:shadow-none">
    <div className="border-b border-slate-200 bg-slate-50 px-5 py-4">
      <h3 className="font-black text-slate-950">{title}</h3>
    </div>
    <div className="divide-y divide-slate-100">
      {[20, 40].map((size) => (
        <div key={size} className="flex items-center justify-between px-5 py-3">
          <span className="font-bold text-slate-600">{size} FT</span>
          <span className="text-lg font-black text-slate-950">{counts?.[size] || 0} units</span>
        </div>
      ))}
      <div className="flex items-center justify-between bg-emerald-50 px-5 py-3">
        <span className="font-black text-emerald-800">Total</span>
        <span className="text-lg font-black text-emerald-800">{counts?.total || 0} units</span>
      </div>
    </div>
  </section>
)

const ReportDetail = ({ label, value, capitalize = false, emphasis = false }) => (
  <div className={`rounded-2xl border p-4 ${emphasis ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-slate-50"}`}>
    <p className={`text-xs font-black uppercase tracking-wide ${emphasis ? "text-emerald-600" : "text-slate-400"}`}>{label}</p>
    <p className={`mt-1 break-words font-black ${emphasis ? "text-emerald-800" : "text-slate-800"} ${capitalize ? "capitalize" : ""}`}>
      {value || value === 0 ? value : "-"}
    </p>
  </div>
)

const CapacityCard = ({ label, description, value }) => (
  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
    <div className="text-xs font-black uppercase tracking-widest text-slate-500">{description}</div>
    <div className="mt-2 text-3xl font-black text-slate-950">{value} {label}</div>
  </div>
)

export default AdminReports
