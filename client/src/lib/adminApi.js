import { supabase } from './supabase'

const SERVER_URL = (import.meta.env.VITE_SERVER_URL || '').replace(/\/$/, '')

// Calls the reminder server (it holds the secret key). Only an Administrator's login is accepted.
async function call(path, body) {
  if (!SERVER_URL) throw new Error('The server address is not set (VITE_SERVER_URL).')
  const { data } = await supabase.auth.getSession()
  let res
  try {
    res = await fetch(`${SERVER_URL}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${data.session?.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch { throw new Error('Could not reach the server. It may be waking up; wait a minute and try again.') }
  const out = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(out.error || 'Request failed')
  return out
}

export const createUser = (fields) => call('/api/admin/create-user', fields)
export const resetUserPassword = (user_id, password) => call('/api/admin/reset-password', { user_id, password })

// Easy to read out loud, no look-alike characters
export function tempPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyzACDEFGHJKLMNPQRTUVWXYZ2346789'
  const a = new Uint32Array(12); crypto.getRandomValues(a)
  return [...a].map((n) => chars[n % chars.length]).join('')
}
