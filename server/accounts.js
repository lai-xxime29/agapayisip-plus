// Administrator creates and resets accounts. Written so it can be tested without a real login service:
// `sb` is a Supabase client with the secret key (it can use sb.auth.admin).

const ROLES = ['bhw', 'psychiatrist', 'coordinator', 'administrator', 'patient']
const EMAIL_DOMAIN = 'agapayisip.local'

export class InputError extends Error {}

export function checkNewAccount(b) {
  const username = String(b.username ?? '').trim().toLowerCase()
  const full_name = String(b.full_name ?? '').trim().replace(/\s+/g, ' ')
  const role = String(b.role ?? '')
  const password = String(b.password ?? '')
  const purok = b.purok ? String(b.purok) : null
  const patient_id = b.patient_id ? String(b.patient_id) : null
  if (!/^[a-z0-9._-]{4,40}$/.test(username)) throw new InputError('Username must be 4 to 40 characters: letters, numbers, dot, dash or underscore.')
  if (full_name.length < 2 || full_name.length > 100) throw new InputError('Enter the full name.')
  if (!ROLES.includes(role)) throw new InputError('Choose a role.')
  if (password.length < 10) throw new InputError('The temporary password needs at least 10 characters.')
  if (role === 'bhw' && !purok) throw new InputError('A BHW needs an assigned purok.')
  if (role === 'patient' && !patient_id) throw new InputError('Choose which patient record this login belongs to.')
  return { username, full_name, role, password, purok: role === 'bhw' ? purok : null, patient_id: role === 'patient' ? patient_id : null }
}

async function audit(sb, adminId, action, entityId) {
  await sb.from('audit_log').insert({ user_id: adminId, action, entity: 'user', entity_id: entityId })
}

export async function createAccount(sb, adminId, body) {
  const a = checkNewAccount(body)

  if (a.role === 'patient') {
    const { data: pt } = await sb.from('patients').select('patient_id, user_id, is_archived').eq('patient_id', a.patient_id).maybeSingle()
    if (!pt || pt.is_archived) throw new InputError('That patient record was not found.')
    if (pt.user_id) throw new InputError('That patient already has a login.')
  }
  const { data: taken } = await sb.from('profiles').select('user_id').eq('username', a.username).maybeSingle()
  if (taken) throw new InputError('That username is already used.')

  const { data: created, error: e1 } = await sb.auth.admin.createUser({
    email: `${a.username}@${EMAIL_DOMAIN}`, password: a.password, email_confirm: true,
  })
  if (e1 || !created?.user) throw new InputError(/already|registered/i.test(e1?.message ?? '') ? 'That username is already used.' : `Could not create the login: ${e1?.message ?? 'unknown error'}`)
  const uid = created.user.id

  const undo = async () => { await sb.from('profiles').delete().eq('user_id', uid); await sb.auth.admin.deleteUser(uid) }
  const { error: e2 } = await sb.from('profiles').insert({ user_id: uid, username: a.username, full_name: a.full_name, role: a.role, purok_assigned: a.purok })
  if (e2) { await sb.auth.admin.deleteUser(uid); throw new InputError(`Could not save the profile: ${e2.message}`) }

  if (a.role === 'patient') {
    const { data: linked, error: e3 } = await sb.from('patients').update({ user_id: uid }).eq('patient_id', a.patient_id).is('user_id', null).select('patient_id')
    if (e3 || !linked?.length) { await undo(); throw new InputError('Could not link the login to the patient record.') }
  }
  await audit(sb, adminId, 'create_account', uid)
  return { user_id: uid, username: a.username }
}

export async function resetPassword(sb, adminId, userId, password) {
  if (String(password ?? '').length < 10) throw new InputError('The new password needs at least 10 characters.')
  const { data: target } = await sb.from('profiles').select('user_id, username').eq('user_id', userId).maybeSingle()
  if (!target) throw new InputError('User not found.')
  const { error } = await sb.auth.admin.updateUserById(userId, { password })
  if (error) throw new InputError(`Could not change the password: ${error.message}`)
  await sb.from('login_attempts').delete().eq('username', target.username)  // lift any lockout
  await audit(sb, adminId, 'reset_password', userId)
  return { ok: true }
}
