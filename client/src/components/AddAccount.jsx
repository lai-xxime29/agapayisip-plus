import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { ROLE_LABELS } from '../lib/nav'
import { createUser, tempPassword } from '../lib/adminApi'
import { Card } from './ui'

const input = 'mt-1 w-full rounded-lg border border-line bg-field px-3 py-2 text-sm'
const blank = () => ({ full_name: '', username: '', role: 'bhw', purok: '', patient_id: '', password: tempPassword() })

// Administrator creates a login. The temporary password is shown once, to hand to the person.
export default function AddAccount({ onCreated, onClose }) {
  const [f, setF] = useState(blank)
  const [puroks, setPuroks] = useState([])
  const [patients, setPatients] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(null)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  useEffect(() => {
    supabase.from('puroks').select('name').order('name').then(({ data }) => setPuroks(data ?? []))
    supabase.from('patients').select('patient_id, initials, purok').is('user_id', null).eq('is_archived', false).order('patient_id')
      .then(({ data }) => setPatients(data ?? []))
  }, [])

  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('')
    try {
      const r = await createUser(f)
      setDone({ username: r.username, password: f.password, name: f.full_name })
      onCreated?.()
    } catch (err) { setError(err.message) }
    setBusy(false)
  }

  if (done) {
    return (
      <Card title="Account created" className="mb-5">
        <div className="px-5 pb-5 space-y-3 text-sm">
          <p><b>{done.name}</b> can now sign in. Give them these details in person or by a private message. The password is shown only now.</p>
          <div className="rounded-lg bg-field border border-line p-3 font-mono text-sm">
            <p>Username: {done.username}</p>
            <p>Temporary password: {done.password}</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => navigator.clipboard?.writeText(`Username: ${done.username}\nTemporary password: ${done.password}`)}
              className="rounded-lg border border-line bg-white px-3 py-2 font-semibold">Copy</button>
            <button type="button" onClick={() => { setDone(null); setF(blank()) }} className="rounded-lg border border-line bg-white px-3 py-2 font-semibold">Add another</button>
            <button type="button" onClick={onClose} className="rounded-lg bg-brand-teal text-white px-3 py-2 font-semibold">Done</button>
          </div>
        </div>
      </Card>
    )
  }

  return (
    <Card title="Add an account" className="mb-5">
      <form onSubmit={submit} className="px-5 pb-5 grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-semibold">Full name
          <input required value={f.full_name} onChange={set('full_name')} className={input} />
        </label>
        <label className="block text-xs font-semibold">Username
          <input required value={f.username} onChange={set('username')} autoCapitalize="none" autoComplete="off" placeholder="for example lmontecillo" className={input} />
        </label>
        <label className="block text-xs font-semibold">Role
          <select value={f.role} onChange={set('role')} className={input}>
            {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        {f.role === 'bhw' && (
          <label className="block text-xs font-semibold">Assigned purok
            <select required value={f.purok} onChange={set('purok')} className={input}>
              <option value="">Choose…</option>
              {puroks.map((p) => <option key={p.name}>{p.name}</option>)}
            </select>
          </label>
        )}
        {f.role === 'patient' && (
          <label className="block text-xs font-semibold">Patient record
            <select required value={f.patient_id} onChange={set('patient_id')} className={input}>
              <option value="">Choose…</option>
              {patients.map((p) => <option key={p.patient_id} value={p.patient_id}>{p.patient_id} ({p.initials}, {p.purok})</option>)}
            </select>
            <span className="block mt-1 font-normal text-muted">Only records without a login are listed. Names stay hidden from the Administrator.</span>
          </label>
        )}
        <label className="block text-xs font-semibold sm:col-span-2">Temporary password
          <div className="flex gap-2">
            <input required minLength={10} value={f.password} onChange={set('password')} autoComplete="off" className={`${input} font-mono`} />
            <button type="button" onClick={() => setF((x) => ({ ...x, password: tempPassword() }))} className="mt-1 rounded-lg border border-line bg-white px-3 text-sm font-semibold">New</button>
          </div>
          <span className="block mt-1 font-normal text-muted">At least 10 characters. Ask the person to keep it private.</span>
        </label>
        {error && <p role="alert" className="text-sm text-st-red sm:col-span-2">{error}</p>}
        <div className="sm:col-span-2 flex gap-2">
          <button disabled={busy} className="rounded-lg bg-brand-teal text-white px-4 py-2 text-sm font-semibold disabled:opacity-60">{busy ? 'Creating…' : 'Create account'}</button>
          <button type="button" onClick={onClose} className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-semibold">Cancel</button>
        </div>
      </form>
    </Card>
  )
}
