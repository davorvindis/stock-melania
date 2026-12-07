-- Traspasos entre la caja fuerte y la caja chica (solo pesos).
--   A_CAJA_CHICA : sale de la caja fuerte y entra a la caja chica (ej. Yura necesita para pagar algo)
--   DE_CAJA_CHICA: sale de la caja chica y vuelve a la caja fuerte
-- Los hace quien tiene la pestaña Caja (Joel, Mel, Yura). No esperan aprobación: quedan APROBADO
-- al instante con el usuario que lo hizo. La caja chica del cierre de ese día los suma / resta.

alter table cash_vault_movements drop constraint cash_vault_movements_kind_check;
alter table cash_vault_movements add constraint cash_vault_movements_kind_check
  check (kind in ('RETIRO', 'INGRESO', 'A_CAJA_CHICA', 'DE_CAJA_CHICA'));
alter table cash_vault_movements add constraint cash_vault_movements_traspaso_ars
  check (kind not in ('A_CAJA_CHICA', 'DE_CAJA_CHICA') or currency = 'ARS');
create index idx_vault_traspasos on cash_vault_movements (movement_date)
  where kind in ('A_CAJA_CHICA', 'DE_CAJA_CHICA');

-- saldo en pesos de la caja fuerte (misma cuenta que la pantalla Caja fuerte)
create function vault_balance_ars() returns numeric language sql stable as $$
  select coalesce((
    select sum(coalesce(l.cash, 0))
      from cash_closing_lines l join cash_closings c on c.id = l.closing_id
     where c.status = 'ENVIADO' and lower(trim(coalesce(l.account, ''))) = 'caja fuerte'), 0)
  + coalesce((
    select sum(case when kind in ('INGRESO', 'DE_CAJA_CHICA') then amount else -amount end)
      from cash_vault_movements where status = 'APROBADO' and currency = 'ARS'), 0)
$$;

create function vault_petty_transfer(p_direction text, p_date date, p_amount numeric, p_actor text, p_note text)
returns uuid language plpgsql as $$
declare v_saldo numeric; v_id uuid;
begin
  if p_direction not in ('A_CAJA_CHICA', 'DE_CAJA_CHICA') then raise exception 'Traspaso inválido'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'El monto debe ser mayor a 0'; end if;
  if p_date > (now() at time zone 'America/Argentina/Buenos_Aires')::date then
    raise exception 'La fecha no puede ser futura';
  end if;
  -- un traspaso a la vez, para que dos personas no saquen el mismo saldo
  perform pg_advisory_xact_lock(hashtext('cash_vault_movements'));
  if p_direction = 'A_CAJA_CHICA' then
    v_saldo := vault_balance_ars();
    if p_amount > v_saldo then
      raise exception 'En la caja fuerte figuran $ % y querés pasar $ %. Si hay más plata, primero cargá el ingreso que falta.',
        replace(to_char(v_saldo, 'FM999,999,999,990'), ',', '.'), replace(to_char(p_amount, 'FM999,999,999,990'), ',', '.');
    end if;
  end if;
  insert into cash_vault_movements (kind, scope, movement_date, amount, currency, person, notes, status,
                                    requested_by, reviewed_by, reviewed_at)
  values (p_direction, null, p_date, p_amount, 'ARS', p_actor, nullif(trim(p_note), ''), 'APROBADO',
          p_actor, p_actor, now())
  returning id into v_id;
  insert into audit_logs (actor, action, entity, entity_id, detail)
  values (p_actor, case when p_direction = 'A_CAJA_CHICA' then 'vault:to_petty' else 'vault:from_petty' end,
          'cash_vault_movements', v_id,
          jsonb_build_object('monto', p_amount, 'fecha', p_date, 'nota', p_note));
  return v_id;
end $$;

revoke execute on function vault_balance_ars() from public, anon, authenticated;
revoke execute on function vault_petty_transfer(text, date, numeric, text, text) from public, anon, authenticated;
