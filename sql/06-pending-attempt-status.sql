-- التحقق من طلب معلّق بعد قفل الصفحة قبل وصول التأكيد (2026-12-18)
-- العميل بيحتفظ بمعرّف المحاولة بس (من غير اسم أو رقم أو وصف).
-- الدالة دي بتقول الطلب اتسجل ولا لا، ولو اتسجل ترجع نفس رقم الطلب.
-- المعرّف UUID عشوائي لا يمكن تخمينه، والرد فيه رقم الصنايعي اللي العميل
-- كان هياخده أصلاً بعد إرسال الطلب، ومفيش أي بيانات عميل في الرد.

create or replace function public.cr_attempt_status(p_attempt_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.cr_craftsmen; j public.cr_jobs;
begin
  if p_attempt_id is null then
    return jsonb_build_object('error','not_found');
  end if;
  select * into j from cr_jobs where client_attempt_id = p_attempt_id;
  if not found then
    return jsonb_build_object('error','not_found');
  end if;
  select * into c from cr_craftsmen where id = j.craftsman_id;
  return jsonb_build_object('ok', true, 'order_no', j.order_no, 'status', j.status,
    'craftsman_name', c.name, 'craftsman_phone', c.phone);
end $$;
grant execute on function public.cr_attempt_status(uuid) to anon, authenticated;
