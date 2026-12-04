-- 09: "Contact my BHW" (phone numbers) and "My medicines" for the patient.
-- Run once in the Supabase SQL Editor (safe to run again).

-- Staff phone numbers live in their own table. Nobody can read it directly:
-- a patient only gets the phone of their own BHW through my_bhw_contact().
create table if not exists staff_contacts (
  user_id uuid primary key references profiles(user_id) on delete cascade,
  phone   text not null check (phone ~ '^[0-9+() -]{7,20}$'),
  updated_at timestamptz not null default now()
);
alter table staff_contacts enable row level security;
revoke all on staff_contacts from anon, authenticated;

-- A BHW (or any staff member) saves their own number
create or replace function set_my_phone(p_phone text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth_role() is null or auth_role() = 'patient' then raise exception 'Only staff can save a contact number'; end if;
  if nullif(trim(p_phone), '') is null then
    delete from staff_contacts where user_id = auth.uid();
  else
    insert into staff_contacts(user_id, phone) values (auth.uid(), trim(p_phone))
    on conflict (user_id) do update set phone = excluded.phone, updated_at = now();
  end if;
  perform log_audit('set_my_phone', 'user', auth.uid()::text);
end $$;

create or replace function my_phone()
returns text language sql stable security definer set search_path = public as $$
  select phone from staff_contacts where user_id = auth.uid()
$$;

-- The signed-in patient's own BHW: name and phone only
create or replace function my_bhw_contact()
returns table (full_name text, phone text) language sql stable security definer set search_path = public as $$
  select pr.full_name, sc.phone
    from patients p
    join profiles pr on pr.user_id = p.assigned_bhw and pr.status = 'active'
    left join staff_contacts sc on sc.user_id = pr.user_id
   where p.user_id = auth.uid() and auth_role() = 'patient'
$$;

-- Medicines the psychiatrist wrote down at consultations, for the patient's own record only.
-- The consultation notes and evaluation stay private; only the medicines line and the date are returned.
create or replace function my_medicines()
returns table (consulted_at timestamptz, medications_noted text, clinician text)
language sql stable security definer set search_path = public as $$
  select c.consulted_at, c.medications_noted, pr.full_name
    from consultations c
    join patients p on p.patient_id = c.patient_id
    left join profiles pr on pr.user_id = c.psychiatrist_id
   where p.user_id = auth.uid() and auth_role() = 'patient'
     and nullif(trim(c.medications_noted), '') is not null
   order by c.consulted_at desc
   limit 20
$$;

revoke execute on function set_my_phone(text), my_phone(), my_bhw_contact(), my_medicines() from public, anon, authenticated;
grant  execute on function set_my_phone(text), my_phone(), my_bhw_contact(), my_medicines() to authenticated;
