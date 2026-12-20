-- الصنايعية المسجلين قبل الرقم السري: أول دخول يفعّلوا رقمهم السري بنفسهم مرة واحدة.
-- السيرفر بيقبل التعيين بس لو مفيش رقم سري متعين قبل كده، وبعدها الرقم إجباري.
create or replace function public.cr_set_pin_first(p_phone text, p_pin text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare c public.cr_craftsmen;
begin
  if coalesce(p_pin,'') !~ '^[0-9]{4}$' then return jsonb_build_object('error','bad_pin_format'); end if;
  select * into c from cr_craftsmen where phone = p_phone for update;
  if not found then return jsonb_build_object('error','bad_credentials'); end if;
  if c.pin_hash is not null then return jsonb_build_object('error','pin_already_set'); end if;
  update cr_craftsmen set pin_hash = crypt(p_pin, gen_salt('bf')),
    pin_attempts = 0, pin_locked_until = null where id = c.id;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.cr_set_pin_first(text,text) to anon, authenticated;
