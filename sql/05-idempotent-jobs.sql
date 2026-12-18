-- تأمين حفظ الطلبات وقت قطع النت أو تحديث الموقع (2026-12-18)
-- 1) معرّف محاولة ثابت من العميل: إعادة الإرسال بنفس المعرّف ترجع نفس رقم الطلب،
--    من غير طلب مكرر. الدالة القديمة cr_create_job(4 معاملات) تفضل شغالة زي ما هي
--    للصفحات المفتوحة، والجديدة بمعامل خامس للصفحات الجديدة.
-- 2) إغلاق «تمت» ذري: الحالة والمبلغ والرسم 30 في تحديث واحد، وإعادة نفس الإغلاق
--    ترجع الحالة والمبلغ المسجلين من غير تعديل مبلغ ولا رسم تاني.

alter table public.cr_jobs add column if not exists client_attempt_id uuid;
create unique index if not exists cr_jobs_attempt_unique
  on public.cr_jobs(client_attempt_id) where client_attempt_id is not null;

create or replace function public.cr_create_job(
  p_craftsman_id uuid, p_client_name text, p_client_phone text, p_description text,
  p_attempt_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.cr_craftsmen; j public.cr_jobs; v_order bigint;
begin
  -- إعادة محاولة: الطلب اتحفظ قبل كده بنفس المعرّف؟ رجّع نفس الرقم
  if p_attempt_id is not null then
    select * into j from cr_jobs where client_attempt_id = p_attempt_id;
    if found then
      if j.craftsman_id <> p_craftsman_id or j.client_phone <> p_client_phone then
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
  insert into cr_jobs(craftsman_id, client_name, client_phone, description, client_attempt_id)
  values (c.id, trim(p_client_name), p_client_phone, trim(p_description), p_attempt_id)
  returning order_no into v_order;
  return jsonb_build_object('ok', true, 'order_no', v_order,
    'craftsman_name', c.name, 'craftsman_phone', c.phone);
exception when unique_violation then
  -- سباق إرسالين في نفس اللحظة: اللي اتحفظ الأول هو الطلب، رجّع رقمه
  select * into j from cr_jobs where client_attempt_id = p_attempt_id;
  if found and j.craftsman_id = p_craftsman_id and j.client_phone = p_client_phone then
    select * into c from cr_craftsmen where id = j.craftsman_id;
    return jsonb_build_object('ok', true, 'order_no', j.order_no, 'duplicate', true,
      'craftsman_name', c.name, 'craftsman_phone', c.phone);
  end if;
  return jsonb_build_object('error','attempt_mismatch');
end $$;
grant execute on function public.cr_create_job(uuid,text,text,text,uuid) to anon, authenticated;

-- إغلاق ذري وآمن للإعادة، بنفس توقيع الدالة القديمة عشان الصفحات المفتوحة تشتغل
create or replace function public.cr_close_job(
  p_order_no bigint, p_phone text, p_outcome text, p_amount int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare j public.cr_jobs;
begin
  select * into j from cr_jobs where order_no = p_order_no and client_phone = p_phone for update;
  if not found then return jsonb_build_object('error','not_found'); end if;
  if j.status <> 'new' then
    -- إعادة نفس الإغلاق بعد قطع النت: رجّع المسجل من غير تعديل ولا رسم تاني
    if j.status = p_outcome then
      return jsonb_build_object('ok', true, 'already', true, 'order_no', j.order_no,
        'status', j.status, 'amount', j.amount, 'fee', j.fee);
    end if;
    return jsonb_build_object('error','already_closed', 'order_no', j.order_no,
      'status', j.status, 'amount', j.amount, 'fee', j.fee);
  end if;
  if p_outcome = 'done' then
    if p_amount is null or p_amount <= 0 then return jsonb_build_object('error','no_amount'); end if;
    update cr_jobs set status = 'done', amount = p_amount, fee = 30, closed_at = now()
     where id = j.id and status = 'new'
     returning * into j;
  elsif p_outcome = 'cancelled' then
    update cr_jobs set status = 'cancelled', amount = null, fee = 0, closed_at = now()
     where id = j.id and status = 'new'
     returning * into j;
  else
    return jsonb_build_object('error','bad_outcome');
  end if;
  perform cr_refresh_status(j.craftsman_id);
  return jsonb_build_object('ok', true, 'order_no', j.order_no,
    'status', j.status, 'amount', j.amount, 'fee', j.fee);
end $$;
grant execute on function public.cr_close_job(bigint,text,text,int) to anon, authenticated;
