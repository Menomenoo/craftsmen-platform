-- حد أقصى لإنشاء الطلبات على السيرفر (2026-12-19) — حماية من الإغراق وكشف أرقام
-- الصنايعية بطلبات وهمية، من غير كابتشا مدفوعة أو خدمة خارجية.
-- الحدود (تتطبق على النسختين: 4 معاملات للصفحات القديمة المفتوحة، و5 بمعرّف المحاولة):
--   * نفس رقم العميل: 5 طلبات جديدة كحد أقصى في الساعة.
--   * نفس العميل لنفس الصنايعي: 3 طلبات جديدة كحد أقصى في 24 ساعة.
--   * نفس الصنايعي من كل العملاء: 30 طلباً جديداً كحد أقصى في الساعة.
-- إعادة إرسال نفس المحاولة (نفس المعرّف ونفس البيانات) بترجع الطلب الأصلي
-- قبل فحص الحد، فإعادة المحاولة بعد قطع النت مش بتتحسب ولا بتتقفل.
-- الرفض: {error:'rate_limited'} والواجهة بتعرض رسالة عربية واضحة.

create or replace function public.cr_job_rate_limited(p_craftsman_id uuid, p_client_phone text)
returns boolean language sql security definer set search_path = public as $$
  select
    (select count(*) from cr_jobs
      where client_phone = p_client_phone
        and created_at > now() - interval '1 hour') >= 5
    or (select count(*) from cr_jobs
      where client_phone = p_client_phone and craftsman_id = p_craftsman_id
        and created_at > now() - interval '24 hours') >= 3
    or (select count(*) from cr_jobs
      where craftsman_id = p_craftsman_id
        and created_at > now() - interval '1 hour') >= 30
$$;
revoke execute on function public.cr_job_rate_limited(uuid, text) from public, anon, authenticated;

-- النسخة القديمة (4 معاملات) — الصفحات المفتوحة من قبل معرّف المحاولة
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
  if exists (select 1 from cr_jobs where craftsman_id = c.id and status = 'new'
             and created_at < now() - interval '48 hours') then
    return jsonb_build_object('error','pending_block');
  end if;
  if cr_job_rate_limited(c.id, p_client_phone) then
    return jsonb_build_object('error','rate_limited');
  end if;
  insert into cr_jobs(craftsman_id, client_name, client_phone, description)
  values (c.id, trim(p_client_name), p_client_phone, trim(p_description))
  returning order_no into v_order;
  return jsonb_build_object('ok', true, 'order_no', v_order,
    'craftsman_name', c.name, 'craftsman_phone', c.phone);
end $$;
grant execute on function public.cr_create_job(uuid,text,text,text) to anon, authenticated;

-- النسخة الحالية (5 معاملات بمعرّف المحاولة) — نفس منطق 07 + الحد
create or replace function public.cr_create_job(
  p_craftsman_id uuid, p_client_name text, p_client_phone text, p_description text,
  p_attempt_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.cr_craftsmen; j public.cr_jobs; v_order bigint;
begin
  if p_attempt_id is not null then
    select * into j from cr_jobs where client_attempt_id = p_attempt_id;
    if found then
      if j.craftsman_id <> p_craftsman_id
         or j.client_phone <> p_client_phone
         or j.client_name <> trim(coalesce(p_client_name,''))
         or j.description <> trim(coalesce(p_description,'')) then
        return jsonb_build_object('error','attempt_mismatch');
      end if;
      select * into c from cr_craftsmen where id = j.craftsman_id;
      return jsonb_build_object('ok', true, 'order_no', j.order_no, 'duplicate', true,
        'craftsman_name', c.name, 'craftsman_phone', c.phone);
    end if;
  end if;
  select * into c from cr_craftsmen where id = p_craftsman_id;
  if not found then return jsonb_build_object('error','not_found'); end if;
  if c.suspended then return jsonb_build_object('error','suspended'); end if;
  if p_client_phone !~ '^01[0125][0-9]{8}$' then return jsonb_build_object('error','bad_phone'); end if;
  if char_length(trim(coalesce(p_client_name,''))) < 2 then return jsonb_build_object('error','bad_name'); end if;
  if char_length(trim(coalesce(p_description,''))) < 3 then return jsonb_build_object('error','bad_description'); end if;
  if p_client_phone = c.phone then return jsonb_build_object('error','self_request'); end if;
  if exists (select 1 from cr_jobs where craftsman_id = c.id and status = 'new'
             and created_at < now() - interval '48 hours') then
    return jsonb_build_object('error','pending_block');
  end if;
  if cr_job_rate_limited(c.id, p_client_phone) then
    return jsonb_build_object('error','rate_limited');
  end if;
  insert into cr_jobs(craftsman_id, client_name, client_phone, description, client_attempt_id)
  values (c.id, trim(p_client_name), p_client_phone, trim(p_description), p_attempt_id)
  returning order_no into v_order;
  return jsonb_build_object('ok', true, 'order_no', v_order,
    'craftsman_name', c.name, 'craftsman_phone', c.phone);
exception when unique_violation then
  select * into j from cr_jobs where client_attempt_id = p_attempt_id;
  if found and j.craftsman_id = p_craftsman_id
     and j.client_phone = p_client_phone
     and j.client_name = trim(coalesce(p_client_name,''))
     and j.description = trim(coalesce(p_description,'')) then
    select * into c from cr_craftsmen where id = j.craftsman_id;
    return jsonb_build_object('ok', true, 'order_no', j.order_no, 'duplicate', true,
      'craftsman_name', c.name, 'craftsman_phone', c.phone);
  end if;
  return jsonb_build_object('error','attempt_mismatch');
end $$;
grant execute on function public.cr_create_job(uuid,text,text,text,uuid) to anon, authenticated;
