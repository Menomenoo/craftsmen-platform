-- =====================================================================
-- منصة الصنايعية — مخطط قاعدة البيانات (الملف الأساسي 01 من سلسلة 01..09)
-- =====================================================================
-- التثبيت الجديد: نفّذ الملفات بالترتيب 01 ثم 02 ... حتى 09 في Supabase
-- SQL Editor. الملف ده لوحده مش هو الحالة الحالية: الدوال اللي اتبدلت
-- بعد كده (تسجيل برقم سري، إنشاء طلب بمعرّف محاولة وحد أقصى، حذف إداري)
-- موجودة في 02..09، وإعادة تشغيل 01 لوحده على قاعدة شغالة هترجّع دوال
-- قديمة — ممنوع. على القاعدة الحالية كل الملفات مطبقة بالفعل.
--
-- نموذج الأمان (كله على السيرفر، مش في الواجهة):
--   * RLS مفعّلة على كل جداول cr_ من غير أي سياسة عامة: الوصول المباشر
--     للجداول ممنوع، والباب الوحيد دوال RPC بـ security definer.
--   * الرقم السري للصنايعي لا يُخزّن صريحاً أبداً: pin_hash بـ bcrypt
--     (pgcrypto crypt/gen_salt('bf') في 02)، والتحقق داخل الدالة نفسها.
--   * قفل المحاولات: 5 محاولات رقم سري غلط = قفل 15 دقيقة (02).
--   * مفيش تعيين أول رقم سري من العميل: cr_set_pin_first اتشالت في 04،
--     والإدارة بس تعيّن/تصفّر الرقم السري بعد التأكد من الهوية.
--   * رقم موبايل الصنايعي لا يخرج في البحث أو الملف العام (cr_public_card
--     من غير phone) — بيظهر للعميل بعد إرسال طلب فقط.
--   * حدود إنشاء الطلبات على السيرفر في 09: 5/ساعة لنفس العميل،
--     3/يوم لنفس العميل مع نفس الصنايعي، 30/ساعة لنفس الصنايعي.
--   * إيقاف تلقائي: 3 شكاوى مؤكدة أو 3 رسوم غير مسددة (التقييم
--     المنخفض لا يوقف الحساب). طلب معلق أكتر من 48 ساعة يمنع طلبات جديدة.
--   * مفيش أي سر في الملف ده أو باقي ملفات sql/: لا مفاتيح ولا كلمات سر،
--     والمفتاح الوحيد في الواجهة هو publishable key في config.js.
-- =====================================================================

-- منصة الصنايعية — قاعدة البيانات العامة
-- جداول مستقلة تماماً عن Nightfall (بادئة cr_) وتبدأ فاضية: لا بيانات تجريبية.
-- كل الوصول من الموقع عبر دوال RPC فقط، والجداول مقفولة بـ RLS بدون أي سياسة عامة.

create extension if not exists pgcrypto;

create table if not exists public.cr_craftsmen (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) >= 2),
  phone text not null unique check (phone ~ '^01[0125][0-9]{8}$'),
  trade text not null,
  city text not null,
  district text not null,
  years int not null default 0 check (years >= 0 and years <= 60),
  bio text not null default '',
  price_from int check (price_from is null or price_from >= 0),
  manual_suspended boolean not null default false,
  suspended boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.cr_jobs (
  id uuid primary key default gen_random_uuid(),
  order_no bigint generated always as identity unique,
  craftsman_id uuid not null references public.cr_craftsmen(id) on delete cascade,
  client_name text not null check (char_length(trim(client_name)) >= 2),
  client_phone text not null check (client_phone ~ '^01[0125][0-9]{8}$'),
  description text not null check (char_length(trim(description)) >= 3),
  status text not null default 'new' check (status in ('new','done','cancelled')),
  amount int check (amount is null or amount >= 0),
  fee int not null default 0,
  fee_paid boolean not null default false,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index if not exists cr_jobs_craftsman_idx on public.cr_jobs(craftsman_id, status);
create index if not exists cr_jobs_client_idx on public.cr_jobs(client_phone);

create table if not exists public.cr_reviews (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null unique references public.cr_jobs(id) on delete cascade,
  craftsman_id uuid not null references public.cr_craftsmen(id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  comment text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.cr_complaints (
  id uuid primary key default gen_random_uuid(),
  craftsman_id uuid not null references public.cr_craftsmen(id) on delete cascade,
  job_id uuid references public.cr_jobs(id) on delete set null,
  client_phone text not null check (client_phone ~ '^01[0125][0-9]{8}$'),
  text text not null check (char_length(trim(text)) >= 3),
  status text not null default 'pending' check (status in ('pending','confirmed','rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
-- شكوى معلقة واحدة فقط من نفس الرقم ضد نفس الصنايعي
create unique index if not exists cr_complaints_one_pending
  on public.cr_complaints(craftsman_id, client_phone) where status = 'pending';

-- قائمة إيميلات الإدارة: لا يدخل لوحة الإدارة إلا إيميل موجود هنا
create table if not exists public.cr_admins (
  email text primary key,
  created_at timestamptz not null default now()
);

alter table public.cr_craftsmen enable row level security;
alter table public.cr_jobs enable row level security;
alter table public.cr_reviews enable row level security;
alter table public.cr_complaints enable row level security;
alter table public.cr_admins enable row level security;
-- لا سياسات عامة: الوصول المباشر ممنوع، والدوال التالية هي الباب الوحيد.

-- إعادة حساب حالة الإيقاف: 3 شكاوى مؤكدة أو 3 رسوم غير مسددة أو إيقاف يدوي.
-- التقييم المنخفض لا يوقف الحساب أبداً (قرار مينا 2026-12-18).
create or replace function public.cr_refresh_status(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_complaints int; v_fees int; v_manual boolean;
begin
  select count(*) into v_complaints from cr_complaints
    where craftsman_id = p_id and status = 'confirmed';
  select count(*) into v_fees from cr_jobs
    where craftsman_id = p_id and status = 'done' and fee > 0 and not fee_paid;
  select manual_suspended into v_manual from cr_craftsmen where id = p_id;
  update cr_craftsmen
     set suspended = (v_manual or v_complaints >= 3 or v_fees >= 3)
   where id = p_id;
end $$;

create or replace function public.cr_public_card(c public.cr_craftsmen)
returns jsonb language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'trade', c.trade, 'city', c.city,
    'district', c.district, 'years', c.years, 'bio', c.bio,
    'price_from', c.price_from, 'suspended', c.suspended,
    'rating', coalesce((select round(avg(stars)::numeric,1) from cr_reviews where craftsman_id = c.id), 0),
    'reviews_count', (select count(*) from cr_reviews where craftsman_id = c.id),
    'done_count', (select count(*) from cr_jobs where craftsman_id = c.id and status = 'done')
  )
$$;
-- ملحوظة: رقم الموبايل لا يخرج في البطاقة العامة أبداً، يظهر للعميل بعد إرسال الطلب فقط.

create or replace function public.cr_search(p_city text default '', p_district text default '', p_trade text default '')
returns jsonb language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(cr_public_card(c) order by
      (select coalesce(avg(stars),0) from cr_reviews where craftsman_id = c.id) desc, c.created_at), '[]'::jsonb)
  from cr_craftsmen c
  where not c.suspended
    and (coalesce(p_city,'') = '' or c.city = p_city)
    and (coalesce(p_district,'') = '' or c.district = p_district)
    and (coalesce(p_trade,'') = '' or c.trade = p_trade)
$$;

create or replace function public.cr_profile(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.cr_craftsmen;
begin
  select * into c from cr_craftsmen where id = p_id;
  if not found then return jsonb_build_object('error','not_found'); end if;
  return jsonb_build_object(
    'craftsman', cr_public_card(c),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object(
        'stars', stars, 'comment', comment, 'created_at', created_at) order by created_at desc)
      from cr_reviews where craftsman_id = c.id), '[]'::jsonb)
  );
end $$;

create or replace function public.cr_register(
  p_name text, p_phone text, p_trade text, p_city text, p_district text,
  p_years int default 0, p_bio text default '', p_price_from int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_phone !~ '^01[0125][0-9]{8}$' then return jsonb_build_object('error','bad_phone'); end if;
  if char_length(trim(coalesce(p_name,''))) < 2 then return jsonb_build_object('error','bad_name'); end if;
  if coalesce(trim(p_district),'') = '' then return jsonb_build_object('error','no_district'); end if;
  if exists (select 1 from cr_craftsmen where phone = p_phone) then
    return jsonb_build_object('error','duplicate_phone');
  end if;
  insert into cr_craftsmen(name, phone, trade, city, district, years, bio, price_from)
  values (trim(p_name), p_phone, p_trade, p_city, trim(p_district),
          greatest(0, least(60, coalesce(p_years,0))), coalesce(p_bio,''), p_price_from)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
exception when unique_violation then
  return jsonb_build_object('error','duplicate_phone');
end $$;

create or replace function public.cr_create_job(
  p_craftsman_id uuid, p_client_name text, p_client_phone text, p_description text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.cr_craftsmen; v_order bigint;
begin
  select * into c from cr_craftsmen where id = p_craftsman_id;
  if not found then return jsonb_build_object('error','not_found'); end if;
  if c.suspended then return jsonb_build_object('error','suspended'); end if;
  if p_client_phone !~ '^01[0125][0-9]{8}$' then return jsonb_build_object('error','bad_phone'); end if;
  if char_length(trim(coalesce(p_client_name,''))) < 2 then return jsonb_build_object('error','bad_name'); end if;
  if char_length(trim(coalesce(p_description,''))) < 3 then return jsonb_build_object('error','bad_description'); end if;
  if p_client_phone = c.phone then return jsonb_build_object('error','self_request'); end if;
  -- قاعدة الطلب المعلق على السيرفر: طلب مفتوح عدى عليه أكتر من 48 ساعة يمنع طلبات جديدة
  if exists (select 1 from cr_jobs where craftsman_id = c.id and status = 'new'
             and created_at < now() - interval '48 hours') then
    return jsonb_build_object('error','pending_block');
  end if;
  insert into cr_jobs(craftsman_id, client_name, client_phone, description)
  values (c.id, trim(p_client_name), p_client_phone, trim(p_description))
  returning order_no into v_order;
  -- الرقم يظهر للعميل بعد إرسال الطلب فقط
  return jsonb_build_object('ok', true, 'order_no', v_order,
    'craftsman_name', c.name, 'craftsman_phone', c.phone);
end $$;

create or replace function public.cr_my_job(p_order_no bigint, p_phone text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare j public.cr_jobs; c public.cr_craftsmen;
begin
  select * into j from cr_jobs where order_no = p_order_no and client_phone = p_phone;
  if not found then return jsonb_build_object('error','not_found'); end if;
  select * into c from cr_craftsmen where id = j.craftsman_id;
  return jsonb_build_object(
    'order_no', j.order_no, 'status', j.status,
    'stale', (j.status = 'new' and j.created_at < now() - interval '48 hours'),
    'description', j.description, 'amount', j.amount, 'created_at', j.created_at,
    'craftsman_name', c.name, 'craftsman_trade', c.trade,
    'craftsman_phone', c.phone,
    'has_review', exists(select 1 from cr_reviews where job_id = j.id),
    'complaint_status', (select status from cr_complaints where job_id = j.id order by created_at desc limit 1)
  );
end $$;

create or replace function public.cr_close_job(
  p_order_no bigint, p_phone text, p_outcome text, p_amount int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare j public.cr_jobs;
begin
  select * into j from cr_jobs where order_no = p_order_no and client_phone = p_phone for update;
  if not found then return jsonb_build_object('error','not_found'); end if;
  if j.status <> 'new' then return jsonb_build_object('error','already_closed'); end if;
  if p_outcome = 'done' then
    if p_amount is null or p_amount < 0 then return jsonb_build_object('error','no_amount'); end if;
    update cr_jobs set status = 'done', amount = p_amount, fee = 30, closed_at = now()
     where id = j.id;
  elsif p_outcome = 'cancelled' then
    update cr_jobs set status = 'cancelled', fee = 0, closed_at = now() where id = j.id;
  else
    return jsonb_build_object('error','bad_outcome');
  end if;
  perform cr_refresh_status(j.craftsman_id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.cr_review(
  p_order_no bigint, p_phone text, p_stars int, p_comment text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare j public.cr_jobs;
begin
  select * into j from cr_jobs where order_no = p_order_no and client_phone = p_phone;
  if not found then return jsonb_build_object('error','not_found'); end if;
  if j.status <> 'done' then return jsonb_build_object('error','not_done'); end if;
  if p_stars < 1 or p_stars > 5 then return jsonb_build_object('error','bad_stars'); end if;
  if exists (select 1 from cr_reviews where job_id = j.id) then
    return jsonb_build_object('error','already_reviewed');
  end if;
  insert into cr_reviews(job_id, craftsman_id, stars, comment)
  values (j.id, j.craftsman_id, p_stars, coalesce(p_comment,''));
  return jsonb_build_object('ok', true);
exception when unique_violation then
  return jsonb_build_object('error','already_reviewed');
end $$;

create or replace function public.cr_complaint(
  p_order_no bigint, p_phone text, p_text text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare j public.cr_jobs;
begin
  select * into j from cr_jobs where order_no = p_order_no and client_phone = p_phone;
  if not found then return jsonb_build_object('error','not_found'); end if;
  if char_length(trim(coalesce(p_text,''))) < 3 then return jsonb_build_object('error','bad_text'); end if;
  insert into cr_complaints(craftsman_id, job_id, client_phone, text)
  values (j.craftsman_id, j.id, p_phone, trim(p_text));
  return jsonb_build_object('ok', true);
exception when unique_violation then
  return jsonb_build_object('error','duplicate_complaint');
end $$;

create or replace function public.cr_craftsman_home(p_phone text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.cr_craftsmen;
begin
  select * into c from cr_craftsmen where phone = p_phone;
  if not found then return jsonb_build_object('error','not_found'); end if;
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

create or replace function public.cr_update_profile(
  p_phone text, p_name text, p_new_phone text, p_trade text, p_city text,
  p_district text, p_years int, p_bio text, p_price_from int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.cr_craftsmen;
begin
  select * into c from cr_craftsmen where phone = p_phone;
  if not found then return jsonb_build_object('error','not_found'); end if;
  if p_new_phone !~ '^01[0125][0-9]{8}$' then return jsonb_build_object('error','bad_phone'); end if;
  if char_length(trim(coalesce(p_name,''))) < 2 then return jsonb_build_object('error','bad_name'); end if;
  if coalesce(trim(p_district),'') = '' then return jsonb_build_object('error','no_district'); end if;
  if p_new_phone <> p_phone and exists (select 1 from cr_craftsmen where phone = p_new_phone) then
    return jsonb_build_object('error','duplicate_phone');
  end if;
  update cr_craftsmen set name = trim(p_name), phone = p_new_phone, trade = p_trade,
    city = p_city, district = trim(p_district),
    years = greatest(0, least(60, coalesce(p_years,0))),
    bio = coalesce(p_bio,''), price_from = p_price_from
   where id = c.id;
  return jsonb_build_object('ok', true, 'phone', p_new_phone);
exception when unique_violation then
  return jsonb_build_object('error','duplicate_phone');
end $$;

-- ===== الإدارة: دخول Supabase Auth + الإيميل لازم يكون في cr_admins =====
create or replace function public.cr_is_admin()
returns boolean language sql security definer set search_path = public as $$
  select exists (select 1 from cr_admins
                 where lower(email) = lower(coalesce(auth.jwt() ->> 'email','')))
$$;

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

create or replace function public.cr_admin_decide_complaint(p_id uuid, p_confirm boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.cr_complaints;
begin
  if not cr_is_admin() then return jsonb_build_object('error','forbidden'); end if;
  select * into x from cr_complaints where id = p_id for update;
  if not found then return jsonb_build_object('error','not_found'); end if;
  if x.status <> 'pending' then return jsonb_build_object('error','already_decided'); end if;
  update cr_complaints set status = case when p_confirm then 'confirmed' else 'rejected' end,
    decided_at = now() where id = p_id;
  perform cr_refresh_status(x.craftsman_id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.cr_admin_mark_fee_paid(p_order_no bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare j public.cr_jobs;
begin
  if not cr_is_admin() then return jsonb_build_object('error','forbidden'); end if;
  select * into j from cr_jobs where order_no = p_order_no for update;
  if not found then return jsonb_build_object('error','not_found'); end if;
  update cr_jobs set fee_paid = true where id = j.id;
  perform cr_refresh_status(j.craftsman_id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.cr_admin_set_suspended(p_id uuid, p_suspend boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not cr_is_admin() then return jsonb_build_object('error','forbidden'); end if;
  update cr_craftsmen set manual_suspended = p_suspend where id = p_id;
  if not found then return jsonb_build_object('error','not_found'); end if;
  perform cr_refresh_status(p_id);
  return jsonb_build_object('ok', true,
    'suspended', (select suspended from cr_craftsmen where id = p_id));
end $$;

-- صلاحيات التنفيذ (دوال cr_ فقط — لا نمس أي دالة أخرى في المشروع)
revoke execute on function public.cr_refresh_status(uuid) from public, anon, authenticated;
revoke execute on function public.cr_public_card(public.cr_craftsmen) from public, anon, authenticated;
revoke execute on function public.cr_is_admin() from public, anon;
grant execute on function public.cr_search(text,text,text) to anon, authenticated;
grant execute on function public.cr_profile(uuid) to anon, authenticated;
grant execute on function public.cr_register(text,text,text,text,text,int,text,int) to anon, authenticated;
grant execute on function public.cr_create_job(uuid,text,text,text) to anon, authenticated;
grant execute on function public.cr_my_job(bigint,text) to anon, authenticated;
grant execute on function public.cr_close_job(bigint,text,text,int) to anon, authenticated;
grant execute on function public.cr_review(bigint,text,int,text) to anon, authenticated;
grant execute on function public.cr_complaint(bigint,text,text) to anon, authenticated;
grant execute on function public.cr_craftsman_home(text) to anon, authenticated;
grant execute on function public.cr_update_profile(text,text,text,text,text,text,int,text,int) to anon, authenticated;
grant execute on function public.cr_admin_overview() to authenticated;
grant execute on function public.cr_admin_decide_complaint(uuid,boolean) to authenticated;
grant execute on function public.cr_admin_mark_fee_paid(bigint) to authenticated;
grant execute on function public.cr_admin_set_suspended(uuid,boolean) to authenticated;
