import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { dateWithYear } from '../lib/format'
import { useLang } from '../lib/i18n'

// The patient's own medicine list, as written by the psychiatrist. Consultation notes stay private.
export default function MyMedicines() {
  const { t } = useLang()
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase.rpc('my_medicines').then(({ data, error }) => { if (error) setError(error.message); else setRows(data) })
  }, [])

  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl">{t('My medicines')}</h1>
      <p className="text-sm text-muted mt-1">{t('This is what your doctor wrote down for you. Do not change or stop a medicine without asking your doctor.')}</p>
      {error && <p role="alert" className="text-sm text-st-red mt-4">{error}</p>}
      {!error && rows === null && <p className="text-sm text-muted mt-4">{t('Loading…')}</p>}
      {rows && (
        <ul className="mt-5 rounded-xl border border-line bg-white divide-y divide-line">
          {rows.length === 0 && <li className="p-5 text-sm text-muted">{t('No medicines have been written down yet.')}</li>}
          {rows.map((r, i) => (
            <li key={i} className="px-5 py-4 text-sm">
              <p className="text-xs text-muted">{dateWithYear(r.consulted_at)}{r.clinician ? `, ${r.clinician}` : ''}</p>
              <p className="mt-1 whitespace-pre-wrap">{r.medications_noted}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
