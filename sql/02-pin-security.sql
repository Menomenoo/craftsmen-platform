-- إصلاح أمني 2026-12-18: رقم سري للصنايعي يتحقق منه السيرفر.
-- قبل كده cr_craftsman_home كانت بترجع أسماء وأرقام العملاء برقم الموبايل لوحده.
-- دلوقتي: التسجيل بيطلب رقم سري 4 أرقام (بيتخزن bcrypt)، وطلبات واردة وتعديل
-- البيانات بيطلبوه وبيتحقق منه على السيرفر، مع قفل مؤقت بعد 5 محاولات غلط.
-- الحسابات القديمة من غير رقم سري مقفولة لحد ما الإدارة تفعّل لها رقم سري.

alter table public.cr_craftsmen add column if not exists pin_hash text;
alter table public.cr_craftsmen add column if not exists pin_attempts int not null default 0;
alter table public.cr_craftsmen add column if not exists pin_locked_until timestamptz;

-- تحقق داخلي: بيرجع ok / bad_pin / pin_locked / pin_setup_required
create or replace function public.cr_check_pin(p_id uuid, p_pin text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare c public.cr_craftsmen;
begin
  select * into c from cr_craftsmen where id = p_id for update;
  if not found then return 'bad_pin'; end if;
  if c.pin_hash is null then return 'pin_setup_required'; end if;
  if c.pin_locked_until is not null and c.pin_locked_until > now() then
    return 'pin_locked';
  end if;
  if coalesce(p_pin,'') ~ '^[0-9]{4}$' and c.pin_hash = crypt(p_pin, c.pin_hash) then
    update cr_craftsmen set pin_attempts = 0, pin_locked_until = null where id = c.id;
    return 'ok';
  end if;
  update cr_craftsmen
     set pin_attempts = pin_attempts + 1,
         pin_locked_until = case when pin_attempts + 1 >= 5
                                 then now() + interval '15 minutes' else pin_locked_until end
   where id = c.id;
  return 'bad_pin';
end $$;
revoke execute on function public.cr_check_pin(uuid,text) from public, anon, authenticated;

-- التسجيل: رقم سري إجباري
drop function if exists public.cr_register(text,text,text,text,text,int,text,int);
create or replace function public.cr_register(
  p_name text, p_phone text, p_pin text, p_trade text, p_city text, p_district text,
  p_years int default 0, p_bio text default '', p_price_from int default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  if p_phone !~ '^01[0125][0-9]{8}$' then return jsonb_build_object('error','bad_phone'); end if;
  if coalesce(p_pin,'') !~ '^[0-9]{4}$' then return jsonb_build_object('error','bad_pin_format'); end if;
  if char_length(trim(coalesce(p_name,''))) < 2 then return jsonb_build_object('error','bad_name'); end if;
  if coalesce(trim(p_district),'') = '' then return jsonb_build_object('error','no_district'); end if;
  if exists (select 1 from cr_craftsmen where phone = p_phone) then
    return jsonb_build_object('error','duplicate_phone');
  end if;
  insert into cr_craftsmen(name, phone, pin_hash, trade, city, district, years, bio, price_from)
  values (trim(p_name), p_phone, crypt(p_pin, gen_salt('bf')), p_trade, p_city, trim(p_district),
          greatest(0, least(60, coalesce(p_years,0))), coalesce(p_bio,''), p_price_from)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
exception when unique_violation then
  return jsonb_build_object('error','duplicate_phone');
end $$;
grant execute on function public.cr_register(text,text,text,text,text,text,int,text,int) to anon, authenticated;

-- طلبات واردة: الرقم السري شرط على السيرفر، ومن غيره مفيش أي بيانات عملاء
drop function if exists public.cr_craftsman_home(text);
create or replace function public.cr_craftsman_home(p_phone text, p_pin text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.cr_craftsmen; v_check text;
begin
  select * into c from cr_craftsmen where phone = p_phone;
  if not found then return jsonb_build_object('error','bad_credentials'); end if;
  v_check := cr_check_pin(c.id, p_pin);
  if v_check <> 'ok' then return jsonb_build_object('error', v_check); end if;
  select * into c from cr_craftsmen where id = c.id;
  return jsonb_build_object(
    'craftsman', cr_public_card(c) || jsonb_build_object('phone', c.phone),
    'unpaid_fees', (select count(*) from cr_jobs where craftsman_id = c.id
                     and status = 'done' and fee > 0 and not fee_paid),
    'unpaid_fees_total', (select coalesce(sum(fee),0) from cr_jobs where craftsman_id = c.id
                     and status = 'done' and fee > 0 and not fee_paid),
    'jobs', coalesce((select jsonb_agg(jsonb_build_object(
        'order_no', order_no, 'client_name', client_name, 'client_phone', client_phone,
        'description', description, 'status', status, 'amount', amount,
        'stale', (status = 'new' and created_at < now() - interval '48 hours'),
        'created_at', created_at) order by created_at desc)
      from cr_jobs where craftsman_id = c.id), '[]'::jsonb)
  );
end $$;
grant execute on function public.cr_craftsman_home(text,text) to anon, authenticated;

-- تعديل البيانات: الرقم السري الحالي شرط، وتغيير الرقم السري اختياري
drop function if exists public.cr_update_profile(text,text,text,text,text,text,int,text,int);
create or replace function public.cr_update_profile(
  p_phone text, p_pin text, p_name text, p_new_phone text, p_trade text, p_city text,
  p_district text, p_years int, p_bio text, p_price_from int, p_new_pin text default '')
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare c public.cr_craftsmen; v_check text;
begin
  select * into c from cr_craftsmen where phone = p_phone;
  if not found then return jsonb_build_object('error','bad_credentials'); end if;
  v_check := cr_check_pin(c.id, p_pin);
  if v_check <> 'ok' then return jsonb_build_object('error', v_check); end if;
  if p_new_phone !~ '^01[0125][0-9]{8}$' then return jsonb_build_object('error','bad_phone'); end if;
  if coalesce(p_new_pin,'') <> '' and p_new_pin !~ '^[0-9]{4}$' then
    return jsonb_build_object('error','bad_pin_format');
  end if;
  if char_length(trim(coalesce(p_name,''))) < 2 then return jsonb_build_object('error','bad_name'); end if;
  if coalesce(trim(p_district),'') = '' then return jsonb_build_object('error','no_district'); end if;
  if p_new_phone <> p_phone and exists (select 1 from cr_craftsmen where phone = p_new_phone) then
    return jsonb_build_object('error','duplicate_phone');
  end if;
  update cr_craftsmen set name = trim(p_name), phone = p_new_phone, trade = p_trade,
    city = p_city, district = trim(p_district),
    years = greatest(0, least(60, coalesce(p_years,0))),
    bio = coalesce(p_bio,''), price_from = p_price_from,
    pin_hash = case when coalesce(p_new_pin,'') <> ''
                    then crypt(p_new_pin, gen_salt('bf')) else pin_hash end
   where id = c.id;
  return jsonb_build_object('ok', true, 'phone', p_new_phone);
exception when unique_violation then
  return jsonb_build_object('error','duplicate_phone');
end $$;
grant execute on function public.cr_update_profile(text,text,text,text,text,text,text,int,text,int,text) to anon, authenticated;

-- الإدارة تفعّل/تعيد تعيين الرقم السري (للحسابات القديمة أو النسيان)
create or replace function public.cr_admin_reset_pin(p_id uuid, p_pin text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  if not cr_is_admin() then return jsonb_build_object('error','forbidden'); end if;
  if coalesce(p_pin,'') !~ '^[0-9]{4}$' then return jsonb_build_object('error','bad_pin_format'); end if;
  update cr_craftsmen set pin_hash = crypt(p_pin, gen_salt('bf')),
    pin_attempts = 0, pin_locked_until = null where id = p_id;
  if not found then return jsonb_build_object('error','not_found'); end if;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.cr_admin_reset_pin(uuid,text) to authenticated;

-- نظرة الإدارة: هل الصنايعي عنده رقم سري ولا لسه (من غير كشف الرقم نفسه)
create or replace function public.cr_admin_overview()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not cr_is_admin() then return jsonb_build_object('error','forbidden'); end if;
  return jsonb_build_object(
    'craftsmen_count', (select count(*) from cr_craftsmen),
    'jobs_count', (select count(*) from cr_jobs),
    'jobs_new', (select count(*) from cr_jobs where status = 'new'),
    'jobs_done', (select count(*) from cr_jobs where status = 'done'),
    'jobs_cancelled', (select count(*) from cr_jobs where status = 'cancelled'),
    'jobs_stale', (select count(*) from cr_jobs where status = 'new'
                    and created_at < now() - interval '48 hours'),
    'fees_unpaid_total', (select coalesce(sum(fee),0) from cr_jobs
                    where status = 'done' and fee > 0 and not fee_paid),
    'complaints_pending', (select count(*) from cr_complaints where status = 'pending'),
    'jobs', coalesce((select jsonb_agg(jsonb_build_object(
        'order_no', j.order_no, 'client_name', j.client_name, 'client_phone', j.client_phone,
        'description', j.description, 'craftsman_name', c.name, 'craftsman_trade', c.trade,
        'status', j.status, 'amount', j.amount, 'fee', j.fee, 'fee_paid', j.fee_paid,
        'stale', (j.status = 'new' and j.created_at < now() - interval '48 hours'),
        'created_at', j.created_at) order by j.created_at desc)
      from cr_jobs j join cr_craftsmen c on c.id = j.craftsman_id), '[]'::jsonb),
    'craftsmen', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'phone', c.phone, 'trade', c.trade,
        'city', c.city, 'district', c.district, 'suspended', c.suspended,
        'has_pin', (c.pin_hash is not null),
        'unpaid_fees', (select count(*) from cr_jobs where craftsman_id = c.id
                         and status = 'done' and fee > 0 and not fee_paid),
        'confirmed_complaints', (select count(*) from cr_complaints
                         where craftsman_id = c.id and status = 'confirmed'))
        order by c.created_at desc) from cr_craftsmen c), '[]'::jsonb),
    'complaints', coalesce((select jsonb_agg(jsonb_build_object(
        'id', x.id, 'craftsman_name', c.name, 'client_phone', x.client_phone,
        'text', x.text, 'status', x.status, 'created_at', x.created_at)
        order by x.created_at desc)
      from cr_complaints x join cr_craftsmen c on c.id = x.craftsman_id), '[]'::jsonb)
  );
end $$;
