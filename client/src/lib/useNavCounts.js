import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { supabase } from './supabase'

// Small number badges for the sidebar. Counted by the database (row-level security applies, so each
// person only counts what they are allowed to see). Refreshed on page change and once a minute.
const QUERIES = {
  bhw: {
    '/referrals': () => supabase.from('referrals').select('referral_id', { count: 'exact', head: true }).in('status', ['referred', 'not_arrived']),
    '/home-visits': () => supabase.from('home_visit_tasks').select('task_id', { count: 'exact', head: true }).in('status', ['open', 'overdue']),
    '/reminders': () => supabase.from('notifications').select('notification_id', { count: 'exact', head: true })
      .in('delivery_status', ['failed', 'no_subscription']).gte('sent_at', new Date(Date.now() - 7 * 86400000).toISOString()),
  },
  psychiatrist: {
    '/referrals': () => supabase.from('referrals').select('referral_id', { count: 'exact', head: true }).in('status', ['referred', 'not_arrived']),
    '/reschedules': () => supabase.from('appointments').select('appointment_id', { count: 'exact', head: true }).eq('status', 'reschedule_requested'),
  },
}

export function useNavCounts(role) {
  const [counts, setCounts] = useState({})
  const { pathname } = useLocation()

  useEffect(() => {
    const defs = QUERIES[role]
    if (!defs) return
    let live = true
    const run = async () => {
      if (!navigator.onLine) return
      const entries = await Promise.all(Object.entries(defs).map(async ([to, q]) => {
        const { count, error } = await q()
        return [to, error ? null : count]
      }))
      if (live) setCounts(Object.fromEntries(entries.filter(([, c]) => c != null)))
    }
    run()
    const id = setInterval(run, 60000)
    return () => { live = false; clearInterval(id) }
  }, [role, pathname])

  return counts
}
