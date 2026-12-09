import { useState } from "react"
import { Plus, Pencil, MapPin, X } from "lucide-react"
import { api, getApiError } from "../../lib/api"
import { useAuthStore } from "../../stores/authStore"
import { hasModulePermission } from "../../lib/permissions"
import { YardSelectField } from "./YardSelect"
const empty = { name: "", code: "", address: "" }
export default function YardManager({ directory, value, onChange, disabled }) {
  const user = useAuthStore((state) => state.user)
  const canCreate = hasModulePermission(user, "yard", "create")
  const canEdit = hasModulePermission(user, "yard", "edit")
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(empty)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const selected = directory.yards.find((yard) => yard.id === value)
  const open = (yard) => { setEditing(yard?.id || "new"); setForm(yard ? { name: yard.name, code: yard.code, address: yard.address || "" } : empty); setError("") }
  const close = () => { setEditing(null); setError("") }
  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setError("")
    try {
      const { data } = editing === "new" ? await api.post("/admin/yards", form) : await api.patch(`/admin/yards/${editing}`, form)
      await directory.refresh()
      onChange(data.yard.id); close()
    } catch (err) { setError(getApiError(err)) }
    finally { setSaving(false) }
  }
  return <section className="card otli-yard-manager" aria-label="Yard management">
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Multi-yard management</p>
        <h2 className="text-xl font-black text-slate-950">Yard Setup</h2>
        <p className="text-sm text-slate-500">Create physical sites and select one to configure its areas and capacity.</p>
      </div>
      <div className="flex flex-wrap gap-2 shrink-0">
        {canCreate && <button type="button" className="btn-primary" disabled={saving || disabled} onClick={() => open(null)}><Plus size={16}/> Add Yard</button>}
        {canEdit && selected && <button type="button" className="btn-secondary" disabled={saving || disabled} onClick={() => open(selected)}><Pencil size={16}/> Edit Yard</button>}
      </div>
    </div>
    <div className="grid gap-3 md:grid-cols-2 md:items-end">
      <YardSelectField {...directory} value={value} onChange={onChange} disabled={disabled || saving} label="Manage Yard" />
      <div className="otli-yard-manager-summary rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
        <p className="font-bold flex items-center gap-2"><MapPin size={16} className="shrink-0 text-emerald-700"/>{selected?.name || "All configured yards"}</p>
        <p className="text-xs mt-1 text-slate-500">{selected ? selected.address || "No address configured" : `${directory.yards.length} yard(s). Select one to add areas.`}</p>
      </div>
    </div>
    {editing && <form onSubmit={submit} className="otli-yard-manager-form rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center justify-between"><h3 className="font-bold">{editing === "new" ? "Add new yard" : "Edit yard"}</h3><button type="button" aria-label="Close yard form" disabled={saving} onClick={close}><X size={18}/></button></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)]">
        <label className="block text-sm font-semibold">Yard name<input className="input mt-1" required maxLength={120} value={form.name} onChange={(e) => setForm({...form,name:e.target.value})} placeholder="e.g. North Yard"/></label>
        <label className="block text-sm font-semibold">Yard code<input className="input mt-1" required maxLength={20} pattern="[A-Za-z0-9][A-Za-z0-9\-]{0,19}" value={form.code} onChange={(e) => setForm({...form,code:e.target.value.toUpperCase()})} placeholder="NORTH"/></label>
        <label className="block text-sm font-semibold">Address<input className="input mt-1" maxLength={500} value={form.address} onChange={(e) => setForm({...form,address:e.target.value})} placeholder="Physical location"/></label>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2"><button type="submit" className="btn-primary" disabled={saving}>{saving ? "Saving..." : "Save Yard"}</button><button type="button" className="btn-secondary" onClick={close} disabled={saving}>Cancel</button></div>
    </form>}
  </section>
}
