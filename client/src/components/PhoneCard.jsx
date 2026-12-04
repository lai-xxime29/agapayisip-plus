import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Card } from './ui'

// A staff member saves their own contact number. Patients see only their own BHW's number.
export default function PhoneCard() {
  const [phone, setPhone] = useState('')
  const [saved, setSaved] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.rpc('my_phone').then(({ data }) => { setPhone(data ?? ''); setSaved(data ?? ''); setLoaded(true) })
  }, [])

  async function save(e) {
    e.preventDefault(); setBusy(true); setMsg('')
    const { error } = await supabase.rpc('set_my_phone', { p_phone: phone })
    setBusy(false)
    if (error) { setMsg(error.message.includes('phone_check') ? 'Use digits only, for example 0917 123 4567.' : error.message); return }
    setSaved(phone.trim()); setMsg(phone.trim() ? 'Saved. Your patients can now call you from their app.' : 'Number removed.')
  }

  if (!loaded) return null
  return (
    <Card title="My contact number">
      <form onSubmit={save} className="px-5 pb-5 space-y-2">
        <p className="text-xs text-muted">Patients assigned to you see this number on their "Contact my BHW" button.</p>
        <div className="flex gap-2">
          <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" aria-label="Contact number" placeholder="0917 123 4567"
            className="flex-1 min-w-0 rounded-lg border border-line bg-field px-3 py-2 text-sm" />
          <button disabled={busy || phone.trim() === saved} className="rounded-lg bg-brand-teal text-white px-4 py-2 text-sm font-semibold disabled:opacity-50">Save</button>
        </div>
        {msg && <p role="status" className="text-xs text-muted">{msg}</p>}
      </form>
    </Card>
  )
}
