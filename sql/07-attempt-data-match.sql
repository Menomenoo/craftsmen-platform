-- الفرق بين «إعادة نفس الطلب» و«طلب جديد» (2026-12-18)
-- قبل كده إعادة استخدام معرّف المحاولة كانت بتتقارن بالصنايعي والموبايل بس،
-- فشغلانة جديدة مختلفة لنفس الصنايعي وبنفس الموبايل كانت ترجع رقم الطلب
-- القديم كأنه تأكيد، والشغلانة الجديدة ما تتسجلش.
-- دلوقتي نفس المعرّف يرجع الطلب الأصلي بس لو كل البيانات زي ما هي
-- (الصنايعي + الاسم + الموبايل + الوصف). أي اختلاف = attempt_mismatch،
-- والعميل يتحقق من الطلب المعلّق الأول وبعدين يبعت بمعرّف جديد.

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
