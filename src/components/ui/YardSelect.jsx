import { useId } from "react"
import { ChevronDown, Warehouse } from "lucide-react"
import { useYards, yardLabel } from "../../hooks/useYards"

export const YardSelectField = ({ yards = [], loading, error, value, onChange, allowAll = true, allowUnassigned = false, disabled = false, label = "Yard", hint, required = false }) => {
  const id = useId()
  const initialLoading = loading && yards.length === 0
  const unavailable = !loading && yards.length === 0
  const message = error || (initialLoading ? "Loading yards..." : unavailable ? "No yards available. Configure a yard in Yard Setup." : hint)
  return (
    <div className="otli-yard-field">
      <label htmlFor={id} className="otli-yard-field-label">{label}{required && <span className="ml-1 text-red-700" aria-hidden="true">*</span>}</label>
      <div className="otli-yard-field-control">
        <Warehouse size={17} className="otli-yard-field-icon" aria-hidden="true" />
        <select id={id} className="input" value={value || ""} onChange={(e) => onChange(e.target.value)} disabled={disabled || initialLoading} aria-required={required || undefined} aria-describedby={message ? `${id}-message` : undefined} aria-busy={initialLoading || undefined}>
          <option value="">{allowAll ? "All Yards" : initialLoading ? "Loading yards..." : "Select a yard"}</option>
          {allowUnassigned && <option value="unassigned">Awaiting yard assignment</option>}
          {yards.map((yard) => <option key={yard.id} value={yard.id}>{yardLabel(yard)}{yard.status === "inactive" ? " - inactive" : ""}</option>)}
          {value && value !== "unassigned" && !yards.some((yard) => yard.id === value) && <option value={value}>Previously selected yard</option>}
        </select>
        <ChevronDown size={16} className="otli-yard-field-chevron" aria-hidden="true" />
      </div>
      {message && <p id={`${id}-message`} role={error ? "alert" : undefined} className={`otli-yard-field-message ${error ? "otli-yard-field-message--error" : ""}`}>{message}</p>}
    </div>
  )
}
export default function YardSelect(props) {
  const directory = useYards()
  return <YardSelectField {...directory} {...props} />
}
