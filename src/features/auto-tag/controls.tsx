import { useId } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { clamp } from '@/lib/auto-tag'

export function TagSelect({ label, value, options, onChange, disabled }: { label: string, value: string, options: { value: string, label: string }[], onChange: (value: string) => void, disabled?: boolean }) {
  return <Select value={value} onValueChange={value => { if (value !== null) onChange(value) }} items={options} disabled={disabled}><SelectTrigger aria-label={label} className="h-10 w-full min-w-0"><SelectValue /></SelectTrigger><SelectContent>{options.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select>
}
export function TagNumber({ label, value, min, max, step = 1, onChange, disabled }: { label: string, value: number, min: number, max: number, step?: number, onChange: (value: number) => void, disabled?: boolean }) {
  const id = useId()
  return <div className="min-w-0 space-y-2"><Label htmlFor={id} className="text-xs">{label}</Label><Input key={value} id={id} type="number" defaultValue={Number(value.toFixed(2))} min={min} max={max} step={step} disabled={disabled} className="h-10" onBlur={e => { const n = e.currentTarget.valueAsNumber; if (Number.isFinite(n)) onChange(clamp(n, min, max)); else e.currentTarget.value = String(value) }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} /></div>
}
export function TagTick({ label, checked, onChange, disabled }: { label: string, checked: boolean, onChange: (value: boolean) => void, disabled?: boolean }) {
  const id = useId()
  return <div className="flex items-center gap-3"><Checkbox id={id} checked={checked} onCheckedChange={value => onChange(value === true)} disabled={disabled} /><Label htmlFor={id} className="text-xs leading-relaxed">{label}</Label></div>
}
export function TagColor({ label, value, onChange }: { label: string, value: string, onChange: (value: string) => void }) {
  const id = useId()
  return <div className="space-y-2"><Label htmlFor={id} className="text-xs">{label}</Label><div className="flex items-center gap-2"><Input id={id} type="color" className="h-10 w-14 cursor-pointer p-1" value={value} onChange={e => onChange(e.target.value)} /><span className="text-xs text-muted-foreground">{value.toUpperCase()}</span></div></div>
}
