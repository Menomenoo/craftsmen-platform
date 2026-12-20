-- إصلاح أمني 2026-12-18 (2): قفل ثغرة تعيين الرقم السري لأول مرة + حذف من الإدارة.
-- قبل كده cr_set_pin_first كانت بتسمح لأي حد يعرف رقم موبايل صنايعي قديم
-- (مسجل قبل الرقم السري) إنه يعيّن له رقم سري ويدخل مكانه ويشوف عملاءه.
-- دلوقتي: الدالة العامة اتشالت نهائياً من السيرفر. الصنايعي القديم من غير
-- رقم سري حسابه مقفول لحد ما الإدارة تتحقق من هويته (واتساب) وتعيّن له
-- الرقم السري بنفسها عبر cr_admin_reset_pin (إدارة فقط). التسجيل الجديد
-- بالرقم السري زي ما هو من غير تغيير.

drop function if exists public.cr_set_pin_first(text,text);

-- ===== حذف من لوحة الإدارة: إدارة فقط، وكل حذف بيعيد حساب حالة الإيقاف =====
-- حذف طلب: التقييم المرتبط بيتمسح معاه (cascade)، والشكوى المرتبطة بتفضل
-- موجودة بس من غير ربط بالطلب (set null). الرسم المرتبط بالطلب بيتمسح معاه.
create or replace function public.cr_admin_delete_job(p_order_no bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare j public.cr_jobs;
begin
  if not cr_is_admin() then return jsonb_build_object('error','forbidden'); end if;
  select * into j from cr_jobs where order_no = p_order_no for update;
  if not found then return jsonb_build_object('error','not_found'); end if;
  delete from cr_jobs where id = j.id;
  perform cr_refresh_status(j.craftsman_id);
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.cr_admin_delete_job(bigint) to authenticated;

-- حذف صنايعي: طلباته وتقييماته وشكاواه بتتمسح معاه نهائياً (cascade).
create or replace function public.cr_admin_delete_craftsman(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not cr_is_admin() then return jsonb_build_object('error','forbidden'); end if;
  delete from cr_craftsmen where id = p_id;
  if not found then return jsonb_build_object('error','not_found'); end if;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.cr_admin_delete_craftsman(uuid) to authenticated;

-- حذف تقييم: متوسط تقييم الصنايعي بيتحسب من جديد تلقائياً في البطاقة العامة.
create or replace function public.cr_admin_delete_review(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not cr_is_admin() then return jsonb_build_object('error','forbidden'); end if;
  delete from cr_reviews where id = p_id;
  if not found then return jsonb_build_object('error','not_found'); end if;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.cr_admin_delete_review(uuid) to authenticated;

-- حذف شكوى: لو كانت مؤكدة، حذفها ممكن يرفع الإيقاف عن الصنايعي.
create or replace function public.cr_admin_delete_complaint(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.cr_complaints;
begin
  if not cr_is_admin() then return jsonb_build_object('error','forbidden'); end if;
  select * into x from cr_complaints where id = p_id for update;
  if not found then return jsonb_build_object('error','not_found'); end if;
  delete from cr_complaints where id = p_id;
  perform cr_refresh_status(x.craftsman_id);
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.cr_admin_delete_complaint(uuid) to authenticated;

-- نظرة الإدارة: زي ما هي + قائمة التقييمات عشان الإدارة تقدر تمسح تقييم غلط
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
      from cr_complaints x join cr_craftsmen c on c.id = x.craftsman_id), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object(
        'id', r.id, 'craftsman_name', c.name, 'stars', r.stars,
        'comment', r.comment, 'order_no', j.order_no, 'created_at', r.created_at)
        order by r.created_at desc)
      from cr_reviews r
      join cr_craftsmen c on c.id = r.craftsman_id
      join cr_jobs j on j.id = r.job_id), '[]'::jsonb)
  );
end $$;

-- تشديد صلاحيات الحذف: لا تنفيذ من public/anon أصلاً، والدالة نفسها بتتحقق cr_is_admin
revoke execute on function public.cr_admin_delete_job(bigint) from public, anon;
revoke execute on function public.cr_admin_delete_craftsman(uuid) from public, anon;
revoke execute on function public.cr_admin_delete_review(uuid) from public, anon;
revoke execute on function public.cr_admin_delete_complaint(uuid) from public, anon;
grant execute on function public.cr_admin_delete_job(bigint) to authenticated;
grant execute on function public.cr_admin_delete_craftsman(uuid) to authenticated;
grant execute on function public.cr_admin_delete_review(uuid) to authenticated;
grant execute on function public.cr_admin_delete_complaint(uuid) to authenticated;
