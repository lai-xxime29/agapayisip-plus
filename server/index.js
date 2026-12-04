import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import webpush from 'web-push'
import { createClient } from '@supabase/supabase-js'
import { runReminders, pushToUser, notifyReschedule } from './reminders.js'
import { createAccount, resetPassword, InputError } from './accounts.js'

const app = express()
const PORT = process.env.PORT || 4000

// Only the React site may call this server from a browser.
const allowed = (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => s.trim())
app.use(cors({ origin: allowed }))
app.use(express.json())

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET } = process.env
const ready = SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY && VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY && CRON_SECRET
const sb = ready ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }) : null
if (ready) webpush.setVapidDetails(VAPID_SUBJECT || 'mailto:admin@agapayisip.local', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)
else console.warn('Push is OFF: set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and CRON_SECRET')

const send = (sub, payload) => webpush.sendNotification(sub, payload)

// Health check: Render uses it, and you can open it in a browser to confirm the server is awake.
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'agapayisip-server', push: Boolean(ready), time: new Date().toISOString() })
})

// Called every 5 minutes by the database scheduler (it also wakes this server up).
app.post('/api/run-reminders', async (req, res) => {
  if (!ready) return res.status(503).json({ error: 'Push is not configured' })
  if (req.get('x-cron-secret') !== CRON_SECRET) return res.status(401).json({ error: 'Not allowed' })
  try { res.json(await runReminders(sb, send)) } catch (e) { console.error(e); res.status(500).json({ error: e.message }) }
})

// A signed-in user asks for a test message on their own devices (used in the demo).
const lastTest = new Map()
app.post('/api/push/test', async (req, res) => {
  if (!ready) return res.status(503).json({ error: 'Push is not configured' })
  const token = (req.get('authorization') || '').replace(/^Bearer /, '')
  const { data, error } = await sb.auth.getUser(token)
  if (error || !data?.user) return res.status(401).json({ error: 'Please sign in again' })
  const uid = data.user.id
  if (Date.now() - (lastTest.get(uid) ?? 0) < 10000) return res.status(429).json({ error: 'Please wait a few seconds' })
  lastTest.set(uid, Date.now())
  try {
    const r = await pushToUser(sb, send, uid, { title: 'AgapayIsip+', body: 'Test: your reminders are working. / Pagsulay: molihok ang imong mga pahibalo.', url: '/my-appointments' })
    res.json({ devices: r.devices, delivered: r.results.filter((x) => x.ok).length })
  } catch (e) { console.error(e); res.status(500).json({ error: e.message }) }
})

// The psychiatrist's browser calls this right after choosing a new date, so the patient gets a message.
const lastResched = new Map()
app.post('/api/push/reschedule', async (req, res) => {
  if (!ready) return res.status(503).json({ error: 'Push is not configured' })
  const token = (req.get('authorization') || '').replace(/^Bearer /, '')
  const { data, error } = await sb.auth.getUser(token)
  if (error || !data?.user) return res.status(401).json({ error: 'Please sign in again' })
  const uid = data.user.id
  const { data: prof } = await sb.from('profiles').select('role, status').eq('user_id', uid).maybeSingle()
  if (prof?.role !== 'psychiatrist' || prof.status !== 'active') return res.status(403).json({ error: 'Not allowed' })
  const id = String(req.body?.appointment_id ?? '')
  if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'Invalid appointment' })
  if (Date.now() - (lastResched.get(uid) ?? 0) < 2000) return res.status(429).json({ error: 'Please wait a moment' })
  lastResched.set(uid, Date.now())
  try { res.json(await notifyReschedule(sb, send, uid, id)) } catch (e) { console.error(e); res.status(500).json({ error: e.message }) }
})

// Administrator-only: create a login and its profile, or set a new password.
async function adminOnly(req, res) {
  if (!ready) { res.status(503).json({ error: 'The server is not configured' }); return null }
  const token = (req.get('authorization') || '').replace(/^Bearer /, '')
  const { data, error } = await sb.auth.getUser(token)
  if (error || !data?.user) { res.status(401).json({ error: 'Please sign in again' }); return null }
  const { data: prof } = await sb.from('profiles').select('role, status').eq('user_id', data.user.id).maybeSingle()
  if (prof?.role !== 'administrator' || prof.status !== 'active') { res.status(403).json({ error: 'Only the Administrator can do this' }); return null }
  return data.user.id
}
const adminFail = (res, e) => {
  if (e instanceof InputError) return res.status(400).json({ error: e.message })
  console.error(e); res.status(500).json({ error: 'Something went wrong. Please try again.' })
}
app.post('/api/admin/create-user', async (req, res) => {
  const adminId = await adminOnly(req, res); if (!adminId) return
  try { res.json(await createAccount(sb, adminId, req.body ?? {})) } catch (e) { adminFail(res, e) }
})
app.post('/api/admin/reset-password', async (req, res) => {
  const adminId = await adminOnly(req, res); if (!adminId) return
  try { res.json(await resetPassword(sb, adminId, String(req.body?.user_id ?? ''), req.body?.password)) } catch (e) { adminFail(res, e) }
})

app.listen(PORT, () => console.log(`AgapayIsip+ server listening on port ${PORT}`))
