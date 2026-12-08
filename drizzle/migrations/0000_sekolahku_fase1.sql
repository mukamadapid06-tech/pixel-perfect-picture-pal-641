
create type public.app_role as enum ('super_admin');
create type public.school_role as enum ('admin', 'guru', 'bendahara');
create type public.student_status as enum ('aktif', 'lulus', 'pindah', 'keluar');
create type public.attendance_status as enum ('sakit', 'izin', 'alpa');
create type public.fee_period as enum ('bulanan', 'sekali');
create type public.invoice_status as enum ('belum', 'sebagian', 'lunas', 'batal');
create type public.payment_method as enum ('tunai', 'transfer');

-- ========== TABLES ==========
create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  level text,
  npsn text,
  address text,
  phone text,
  logo_path text,
  onboarding_done boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.school_subscriptions (
  school_id uuid primary key references public.schools(id) on delete cascade,
  plan text not null default 'dasar',
  trial_ends_at timestamptz not null default (now() + interval '30 days'),
  paid_until timestamptz,
  is_active boolean not null default true
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  created_at timestamptz not null default now()
);

create table public.school_members (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.school_role not null,
  created_at timestamptz not null default now(),
  unique (school_id, user_id)
);
create index school_members_user_idx on public.school_members (user_id);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);

create table public.academic_years (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  start_date date not null,
  end_date date not null,
  active_semester smallint not null default 1 check (active_semester in (1, 2)),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  unique (school_id, name)
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  name text not null,
  grade_level smallint not null default 1,
  homeroom_teacher_id uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (academic_year_id, name)
);
create index classes_school_idx on public.classes (school_id);
create index classes_teacher_idx on public.classes (homeroom_teacher_id);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  nis text not null,
  nisn text,
  name text not null,
  gender text not null check (gender in ('L', 'P')),
  birth_place text,
  birth_date date,
  address text,
  guardian_name text,
  guardian_whatsapp text,
  status public.student_status not null default 'aktif',
  photo_path text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (school_id, nis)
);

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  unique (student_id, academic_year_id)
);
create index enrollments_school_idx on public.enrollments (school_id);
create index enrollments_class_idx on public.enrollments (class_id);
create index enrollments_year_idx on public.enrollments (academic_year_id);

create table public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  date date not null,
  recorded_by uuid,
  created_at timestamptz not null default now(),
  unique (class_id, date)
);
create index attendance_sessions_school_date_idx on public.attendance_sessions (school_id, date);

create table public.attendance_absences (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  session_id uuid not null references public.attendance_sessions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  status public.attendance_status not null,
  note text,
  unique (session_id, student_id)
);
create index attendance_absences_school_idx on public.attendance_absences (school_id);
create index attendance_absences_student_idx on public.attendance_absences (student_id);

create table public.fee_types (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  period public.fee_period not null,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index fee_types_school_idx on public.fee_types (school_id);

create table public.fee_rates (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  fee_type_id uuid not null references public.fee_types(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  amount bigint not null check (amount >= 0),
  unique (fee_type_id, class_id)
);
create index fee_rates_school_idx on public.fee_rates (school_id);
create index fee_rates_class_idx on public.fee_rates (class_id);

create table public.student_discounts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  fee_type_id uuid not null references public.fee_types(id) on delete cascade,
  amount bigint not null check (amount >= 0),
  reason text,
  unique (student_id, fee_type_id)
);
create index student_discounts_school_idx on public.student_discounts (school_id);
create index student_discounts_fee_idx on public.student_discounts (fee_type_id);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  fee_type_id uuid not null references public.fee_types(id),
  period date,
  amount bigint not null check (amount >= 0),
  discount bigint not null default 0 check (discount >= 0),
  paid_amount bigint not null default 0 check (paid_amount >= 0),
  status public.invoice_status not null default 'belum',
  created_at timestamptz not null default now(),
  constraint invoices_unique_bill unique nulls not distinct (student_id, fee_type_id, period),
  constraint invoices_not_overpaid check (paid_amount <= amount - discount),
  constraint invoices_discount_max check (discount <= amount)
);
create index invoices_school_status_idx on public.invoices (school_id, status);
create index invoices_fee_idx on public.invoices (fee_type_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  receipt_no text not null,
  student_id uuid not null references public.students(id),
  paid_at timestamptz not null default now(),
  method public.payment_method not null,
  total bigint not null check (total > 0),
  note text,
  received_by uuid,
  voided_at timestamptz,
  void_reason text,
  unique (school_id, receipt_no)
);
create index payments_school_paid_idx on public.payments (school_id, paid_at);
create index payments_student_idx on public.payments (student_id);

create table public.payment_items (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  payment_id uuid not null references public.payments(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id),
  amount bigint not null check (amount > 0)
);
create index payment_items_payment_idx on public.payment_items (payment_id);
create index payment_items_invoice_idx on public.payment_items (invoice_id);
create index payment_items_school_idx on public.payment_items (school_id);

create table public.receipt_counters (
  school_id uuid not null references public.schools(id) on delete cascade,
  year int not null,
  last_no int not null default 0,
  primary key (school_id, year)
);

create table public.finance_logs (
  id bigint generated always as identity primary key,
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid,
  action text not null,
  table_name text not null,
  row_id uuid,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index finance_logs_school_idx on public.finance_logs (school_id, created_at);

-- ========== HELPER FUNCTIONS ==========
create function public.is_member(_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.school_members where school_id = _school and user_id = auth.uid())
$$;

create function public.can_manage_school(_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.school_members where school_id = _school and user_id = auth.uid() and role = 'admin')
$$;

create function public.can_teach(_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.school_members where school_id = _school and user_id = auth.uid() and role in ('admin', 'guru'))
$$;

create function public.can_finance(_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.school_members where school_id = _school and user_id = auth.uid() and role in ('admin', 'bendahara'))
$$;

create function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'super_admin')
$$;

create function public.shares_school(_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.school_members a
    join public.school_members b on b.school_id = a.school_id
    where a.user_id = auth.uid() and b.user_id = _user)
$$;

revoke execute on function public.is_member(uuid), public.can_manage_school(uuid), public.can_teach(uuid),
  public.can_finance(uuid), public.is_super_admin(), public.shares_school(uuid) from public, anon;
grant execute on function public.is_member(uuid), public.can_manage_school(uuid), public.can_teach(uuid),
  public.can_finance(uuid), public.is_super_admin(), public.shares_school(uuid) to authenticated, service_role;

-- ========== GRANTS ==========
grant select, update on public.schools to authenticated;
grant select, insert, update, delete on public.school_subscriptions, public.school_members,
  public.academic_years, public.classes, public.students, public.enrollments,
  public.attendance_sessions, public.attendance_absences, public.fee_types, public.fee_rates,
  public.student_discounts, public.invoices to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.user_roles, public.payments, public.payment_items, public.finance_logs to authenticated;
grant all on public.schools, public.school_subscriptions, public.profiles, public.school_members, public.user_roles,
  public.academic_years, public.classes, public.students, public.enrollments, public.attendance_sessions,
  public.attendance_absences, public.fee_types, public.fee_rates, public.student_discounts, public.invoices,
  public.payments, public.payment_items, public.receipt_counters, public.finance_logs to service_role;

-- ========== RLS ==========
alter table public.schools enable row level security;
alter table public.school_subscriptions enable row level security;
alter table public.profiles enable row level security;
alter table public.school_members enable row level security;
alter table public.user_roles enable row level security;
alter table public.academic_years enable row level security;
alter table public.classes enable row level security;
alter table public.students enable row level security;
alter table public.enrollments enable row level security;
alter table public.attendance_sessions enable row level security;
alter table public.attendance_absences enable row level security;
alter table public.fee_types enable row level security;
alter table public.fee_rates enable row level security;
alter table public.student_discounts enable row level security;
alter table public.invoices enable row level security;
alter table public.payments enable row level security;
alter table public.payment_items enable row level security;
alter table public.receipt_counters enable row level security;
alter table public.finance_logs enable row level security;

create policy "Anggota melihat sekolahnya" on public.schools for select to authenticated
  using (public.is_member(id) or public.is_super_admin());
create policy "Admin mengubah profil sekolah" on public.schools for update to authenticated
  using (public.can_manage_school(id)) with check (public.can_manage_school(id));

create policy "Anggota melihat langganan" on public.school_subscriptions for select to authenticated
  using (public.is_member(school_id) or public.is_super_admin());
create policy "Super admin mengelola langganan" on public.school_subscriptions for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy "Melihat profil sendiri dan rekan sekolah" on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_school(id));
create policy "Membuat profil sendiri" on public.profiles for insert to authenticated
  with check (id = auth.uid());
create policy "Mengubah profil sendiri" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "Anggota melihat daftar anggota" on public.school_members for select to authenticated
  using (user_id = auth.uid() or public.is_member(school_id) or public.is_super_admin());
create policy "Admin mengubah anggota" on public.school_members for update to authenticated
  using (public.can_manage_school(school_id)) with check (public.can_manage_school(school_id));
create policy "Admin menghapus anggota" on public.school_members for delete to authenticated
  using (public.can_manage_school(school_id) and user_id <> auth.uid());

create policy "Melihat peran sendiri" on public.user_roles for select to authenticated
  using (user_id = auth.uid());

create policy "Anggota melihat tahun ajaran" on public.academic_years for select to authenticated
  using (public.is_member(school_id));
create policy "Admin mengelola tahun ajaran" on public.academic_years for all to authenticated
  using (public.can_manage_school(school_id)) with check (public.can_manage_school(school_id));

create policy "Anggota melihat kelas" on public.classes for select to authenticated
  using (public.is_member(school_id));
create policy "Admin mengelola kelas" on public.classes for all to authenticated
  using (public.can_manage_school(school_id)) with check (public.can_manage_school(school_id));

create policy "Anggota melihat siswa" on public.students for select to authenticated
  using (public.is_member(school_id));
create policy "Admin dan guru mengelola siswa" on public.students for all to authenticated
  using (public.can_teach(school_id)) with check (public.can_teach(school_id));

create policy "Anggota melihat riwayat kelas" on public.enrollments for select to authenticated
  using (public.is_member(school_id));
create policy "Admin dan guru mengelola riwayat kelas" on public.enrollments for all to authenticated
  using (public.can_teach(school_id)) with check (public.can_teach(school_id));

create policy "Anggota melihat absensi" on public.attendance_sessions for select to authenticated
  using (public.is_member(school_id));
create policy "Admin dan guru mengisi absensi" on public.attendance_sessions for all to authenticated
  using (public.can_teach(school_id)) with check (public.can_teach(school_id));

create policy "Anggota melihat ketidakhadiran" on public.attendance_absences for select to authenticated
  using (public.is_member(school_id));
create policy "Admin dan guru mengisi ketidakhadiran" on public.attendance_absences for all to authenticated
  using (public.can_teach(school_id)) with check (public.can_teach(school_id));

create policy "Keuangan mengelola jenis tagihan" on public.fee_types for all to authenticated
  using (public.can_finance(school_id)) with check (public.can_finance(school_id));
create policy "Keuangan mengelola nominal" on public.fee_rates for all to authenticated
  using (public.can_finance(school_id)) with check (public.can_finance(school_id));
create policy "Keuangan mengelola diskon" on public.student_discounts for all to authenticated
  using (public.can_finance(school_id)) with check (public.can_finance(school_id));
create policy "Keuangan mengelola tagihan" on public.invoices for all to authenticated
  using (public.can_finance(school_id)) with check (public.can_finance(school_id));
create policy "Keuangan melihat pembayaran" on public.payments for select to authenticated
  using (public.can_finance(school_id));
create policy "Keuangan melihat rincian pembayaran" on public.payment_items for select to authenticated
  using (public.can_finance(school_id));
create policy "Keuangan melihat log" on public.finance_logs for select to authenticated
  using (public.can_finance(school_id));

-- ========== TRIGGERS ==========
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(coalesce(new.email, ''), '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.set_invoice_status() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'batal' then return new; end if;
  if new.paid_amount >= new.amount - new.discount then new.status := 'lunas';
  elsif new.paid_amount > 0 then new.status := 'sebagian';
  else new.status := 'belum';
  end if;
  return new;
end $$;
revoke execute on function public.set_invoice_status() from public, anon, authenticated;
create trigger invoices_set_status before insert or update on public.invoices
  for each row execute function public.set_invoice_status();

create function public.log_finance_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.finance_logs (school_id, user_id, action, table_name, row_id, new_data)
    values (new.school_id, auth.uid(), tg_op, tg_table_name, new.id, to_jsonb(new));
    return new;
  elsif tg_op = 'UPDATE' then
    insert into public.finance_logs (school_id, user_id, action, table_name, row_id, old_data, new_data)
    values (new.school_id, auth.uid(), tg_op, tg_table_name, new.id, to_jsonb(old), to_jsonb(new));
    return new;
  else
    if exists (select 1 from public.schools where id = old.school_id) then
      insert into public.finance_logs (school_id, user_id, action, table_name, row_id, old_data)
      values (old.school_id, auth.uid(), tg_op, tg_table_name, old.id, to_jsonb(old));
    end if;
    return old;
  end if;
end $$;
revoke execute on function public.log_finance_change() from public, anon, authenticated;
create trigger fee_types_log after insert or update or delete on public.fee_types for each row execute function public.log_finance_change();
create trigger fee_rates_log after insert or update or delete on public.fee_rates for each row execute function public.log_finance_change();
create trigger student_discounts_log after insert or update or delete on public.student_discounts for each row execute function public.log_finance_change();
create trigger invoices_log after insert or update or delete on public.invoices for each row execute function public.log_finance_change();
create trigger payments_log after insert or update or delete on public.payments for each row execute function public.log_finance_change();

-- ========== BUSINESS FUNCTIONS ==========
create function public.create_school(_name text, _level text default null, _address text default null, _phone text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _id uuid;
begin
  if _uid is null then raise exception 'Silakan masuk terlebih dahulu'; end if;
  if coalesce(trim(_name), '') = '' then raise exception 'Nama sekolah wajib diisi'; end if;
  if exists (select 1 from public.school_members where user_id = _uid) then
    raise exception 'Akun ini sudah terdaftar di sebuah sekolah';
  end if;
  insert into public.profiles (id) values (_uid) on conflict (id) do nothing;
  insert into public.schools (name, level, address, phone)
  values (trim(_name), _level, _address, _phone) returning id into _id;
  insert into public.school_members (school_id, user_id, role) values (_id, _uid, 'admin');
  insert into public.school_subscriptions (school_id) values (_id);
  return _id;
end $$;

create function public.generate_invoices(_school uuid, _fee_type uuid, _period date)
returns int language plpgsql set search_path = public as $$
declare _n int; _ft public.fee_types; _p date;
begin
  select * into _ft from public.fee_types where id = _fee_type and school_id = _school and deleted_at is null;
  if not found then raise exception 'Jenis tagihan tidak ditemukan'; end if;
  _p := case when _ft.period = 'bulanan' then date_trunc('month', _period)::date else null end;
  insert into public.invoices (school_id, student_id, fee_type_id, period, amount, discount)
  select _school, s.id, _fee_type, _p, r.amount, least(coalesce(d.amount, 0), r.amount)
  from public.students s
  join public.enrollments e on e.student_id = s.id
  join public.academic_years y on y.id = e.academic_year_id and y.is_active
  join public.fee_rates r on r.class_id = e.class_id and r.fee_type_id = _fee_type
  left join public.student_discounts d on d.student_id = s.id and d.fee_type_id = _fee_type
  where s.school_id = _school and s.status = 'aktif' and s.deleted_at is null and r.amount > 0
  on conflict on constraint invoices_unique_bill do nothing;
  get diagnostics _n = row_count;
  return _n;
end $$;

create function public.record_payment(_school uuid, _student uuid, _method public.payment_method, _items jsonb, _note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  _pid uuid := gen_random_uuid(); _total bigint; _it jsonb; _inv public.invoices; _amt bigint; _yr int; _no int;
begin
  if not public.can_finance(_school) then raise exception 'Anda tidak punya izin mencatat pembayaran'; end if;
  if _items is null or jsonb_typeof(_items) <> 'array' or jsonb_array_length(_items) = 0 then
    raise exception 'Pilih minimal satu tagihan';
  end if;
  select coalesce(sum((e ->> 'amount')::bigint), 0) into _total from jsonb_array_elements(_items) e;
  if _total <= 0 then raise exception 'Jumlah bayar harus lebih dari nol'; end if;
  _yr := extract(year from (now() at time zone 'Asia/Jakarta'))::int;
  insert into public.receipt_counters (school_id, year, last_no) values (_school, _yr, 1)
    on conflict (school_id, year) do update set last_no = public.receipt_counters.last_no + 1
    returning last_no into _no;
  insert into public.payments (id, school_id, receipt_no, student_id, method, total, note, received_by)
  values (_pid, _school, 'KW-' || _yr || '-' || lpad(_no::text, 6, '0'), _student, _method, _total, nullif(trim(coalesce(_note, '')), ''), auth.uid());
  for _it in select * from jsonb_array_elements(_items) loop
    _amt := (_it ->> 'amount')::bigint;
    select * into _inv from public.invoices
      where id = (_it ->> 'invoice_id')::uuid and school_id = _school and student_id = _student for update;
    if not found then raise exception 'Tagihan tidak ditemukan'; end if;
    if _inv.status = 'batal' then raise exception 'Tagihan sudah dibatalkan'; end if;
    if _amt <= 0 then raise exception 'Jumlah bayar harus lebih dari nol'; end if;
    if _amt > _inv.amount - _inv.discount - _inv.paid_amount then
      raise exception 'Jumlah bayar melebihi sisa tagihan';
    end if;
    insert into public.payment_items (school_id, payment_id, invoice_id, amount) values (_school, _pid, _inv.id, _amt);
    update public.invoices set paid_amount = paid_amount + _amt where id = _inv.id;
  end loop;
  return _pid;
end $$;

create function public.void_payment(_payment uuid, _reason text)
returns void language plpgsql security definer set search_path = public as $$
declare _p public.payments; _it record;
begin
  select * into _p from public.payments where id = _payment for update;
  if not found then raise exception 'Pembayaran tidak ditemukan'; end if;
  if not public.can_finance(_p.school_id) then raise exception 'Anda tidak punya izin membatalkan pembayaran'; end if;
  if _p.voided_at is not null then raise exception 'Pembayaran ini sudah dibatalkan'; end if;
  if coalesce(trim(_reason), '') = '' then raise exception 'Alasan pembatalan wajib diisi'; end if;
  for _it in select invoice_id, amount from public.payment_items where payment_id = _payment loop
    update public.invoices set paid_amount = greatest(paid_amount - _it.amount, 0) where id = _it.invoice_id;
  end loop;
  update public.payments set voided_at = now(), void_reason = trim(_reason) where id = _payment;
end $$;

create function public.seed_demo_data(_school uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  _year uuid; _cid uuid; _c uuid[] := '{}'; _spp uuid; _keg uuid; _i int; _sid uuid; _inv record;
  _today date := (now() at time zone 'Asia/Jakarta')::date;
  _this date := date_trunc('month', (now() at time zone 'Asia/Jakarta'))::date;
  _prev date := (date_trunc('month', (now() at time zone 'Asia/Jakarta')) - interval '1 month')::date;
  _y int := case when extract(month from (now() at time zone 'Asia/Jakarta')) >= 7
                 then extract(year from (now() at time zone 'Asia/Jakarta'))::int
                 else extract(year from (now() at time zone 'Asia/Jakarta'))::int - 1 end;
  _cls text[] := array['VII-A', 'VII-B', 'VIII-A'];
  _lvl int[] := array[7, 7, 8];
  _names text[] := array[
    'Ahmad Fauzi','Aisyah Putri','Bagus Prasetyo','Citra Lestari','Dimas Saputra','Dewi Anggraini','Eko Nugroho','Fitri Handayani','Galih Ramadhan','Hana Salsabila',
    'Ilham Maulana','Indah Permata','Joko Susilo','Kartika Sari','Lukman Hakim','Laila Nur Azizah','Muhammad Rizki','Nabila Zahra','Naufal Hidayat','Nur Halimah',
    'Oki Firmansyah','Putri Ayu','Rafi Ahmad','Rina Wulandari','Satria Wibowo','Siti Aminah','Taufik Hidayat','Umi Kalsum','Wahyu Kurniawan','Zahra Khairunnisa'];
  _wali text[] := array[
    'Bapak Sutrisno','Ibu Nurhayati','Bapak Hartono','Ibu Sumarni','Bapak Mulyadi','Ibu Rohimah','Bapak Suparman','Ibu Khadijah','Bapak Rahmat','Ibu Maryam'];
begin
  if not public.can_manage_school(_school) then raise exception 'Hanya admin sekolah yang bisa mengisi data contoh'; end if;
  if exists (select 1 from public.students where school_id = _school) then
    raise exception 'Data contoh hanya bisa diisi saat data siswa masih kosong';
  end if;
  select id into _year from public.academic_years where school_id = _school and is_active limit 1;
  if _year is null then
    insert into public.academic_years (school_id, name, start_date, end_date, is_active)
    values (_school, _y || '/' || (_y + 1), make_date(_y, 7, 13), make_date(_y + 1, 6, 30), true)
    on conflict (school_id, name) do update set is_active = true
    returning id into _year;
  end if;
  for _i in 1..3 loop
    insert into public.classes (school_id, academic_year_id, name, grade_level)
    values (_school, _year, _cls[_i], _lvl[_i])
    on conflict (academic_year_id, name) do update set deleted_at = null
    returning id into _cid;
    _c := _c || _cid;
  end loop;
  for _i in 1..30 loop
    insert into public.students (school_id, nis, nisn, name, gender, birth_place, birth_date, address, guardian_name, guardian_whatsapp)
    values (_school, _y || lpad(_i::text, 3, '0'), '00' || (71234500 + _i)::text, _names[_i],
      case when _i % 2 = 1 then 'L' else 'P' end, 'Bandung', make_date(_y - 13, ((_i - 1) % 12) + 1, ((_i * 3) % 27) + 1),
      'Jl. Contoh No. ' || _i || ', Bandung', _wali[((_i - 1) % 10) + 1], '62812000001' || lpad(_i::text, 2, '0'))
    returning id into _sid;
    insert into public.enrollments (school_id, student_id, class_id, academic_year_id)
    values (_school, _sid, _c[((_i - 1) / 10) + 1], _year);
  end loop;
  insert into public.fee_types (school_id, name, period) values (_school, 'SPP', 'bulanan') returning id into _spp;
  insert into public.fee_types (school_id, name, period) values (_school, 'Uang Kegiatan', 'sekali') returning id into _keg;
  insert into public.fee_rates (school_id, fee_type_id, class_id, amount) values
    (_school, _spp, _c[1], 150000), (_school, _spp, _c[2], 150000), (_school, _spp, _c[3], 175000),
    (_school, _keg, _c[1], 250000), (_school, _keg, _c[2], 250000), (_school, _keg, _c[3], 250000);
  perform public.generate_invoices(_school, _spp, _prev);
  perform public.generate_invoices(_school, _spp, _this);
  perform public.generate_invoices(_school, _keg, _today);
  for _inv in
    select i.id, i.student_id, i.amount - i.discount as due
    from public.invoices i join public.students s on s.id = i.student_id
    where i.school_id = _school and i.fee_type_id = _spp
      and ((i.period = _prev and s.nis <= _y || '022') or (i.period = _this and s.nis <= _y || '008'))
    order by i.period, s.nis
  loop
    perform public.record_payment(_school, _inv.student_id, 'tunai',
      jsonb_build_array(jsonb_build_object('invoice_id', _inv.id, 'amount', _inv.due)), 'Data contoh');
  end loop;
  select i.id, i.student_id into _inv from public.invoices i join public.students s on s.id = i.student_id
    where i.school_id = _school and i.fee_type_id = _spp and i.period = _this and s.nis = _y || '009';
  if found then
    perform public.record_payment(_school, _inv.student_id, 'transfer',
      jsonb_build_array(jsonb_build_object('invoice_id', _inv.id, 'amount', 50000)), 'Data contoh (cicilan)');
  end if;
  update public.schools set onboarding_done = true where id = _school;
end $$;

revoke execute on function public.create_school(text, text, text, text), public.generate_invoices(uuid, uuid, date),
  public.record_payment(uuid, uuid, public.payment_method, jsonb, text), public.void_payment(uuid, text),
  public.seed_demo_data(uuid) from public, anon;
grant execute on function public.create_school(text, text, text, text), public.generate_invoices(uuid, uuid, date),
  public.record_payment(uuid, uuid, public.payment_method, jsonb, text), public.void_payment(uuid, text),
  public.seed_demo_data(uuid) to authenticated, service_role;
