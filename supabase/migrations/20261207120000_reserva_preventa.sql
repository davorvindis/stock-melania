-- Reserva para preventa: unidades de un producto en una ubicación (Depósito) apartadas para
-- entregar preventas ya pagas. Se ven en el stock pero no se pueden vender, transferir ni
-- publicar en Wix. Cada entrega de preventa desde esa ubicación baja la reserva.
-- La fija quien gestiona Preventa (set_preorder_hold); queda en auditoría.

create table preorder_holds (
  product_id uuid not null references products(id),
  location_id uuid not null references locations(id),
  quantity numeric(14,3) not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  updated_by text,
  primary key (product_id, location_id)
);
alter table preorder_holds enable row level security;

-- cambia el disponible: Wix tiene que volver a publicar ese producto
create trigger trg_preorder_holds_wix_sync after insert or update on preorder_holds
  for each row execute function _enqueue_wix_sync();

create function preorder_hold_qty(p_product uuid, p_location uuid) returns numeric
language sql stable as $$
  select coalesce((select quantity from preorder_holds where product_id = p_product and location_id = p_location), 0)
$$;

-- disponible = vendible − reservado web − reservado para preventa
create or replace function available_stock(p_product uuid, p_location uuid) returns numeric
language sql stable as $$
  select sellable_on_hand(p_product, p_location) - reserved_qty(p_product, p_location) - preorder_hold_qty(p_product, p_location)
$$;

-- "reserved" sigue siendo lo reservado por pedidos web; "preventa" (columna nueva, al final) la reserva para preventa
create or replace view v_stock_disponible as
  with bal as (
    select b.product_id, b.location_id,
           sum(b.quantity) as on_hand,
           sum(case when b.lot_id is null or (l.status = 'ACTIVE' and not l.sealed) then b.quantity else 0 end) as sellable
      from stock_balances b
      left join lots l on l.id = b.lot_id
      join locations loc on loc.id = b.location_id
     where b.quantity > 0 and not loc.is_quarantine
     group by b.product_id, b.location_id
  ), res as (
    select product_id, location_id, sum(quantity - consumed - released) as reserved
      from reservations where status = 'ACTIVE'
     group by product_id, location_id
  ), pre as (
    select product_id, location_id, quantity as preventa from preorder_holds where quantity > 0
  ), k as (
    select product_id, location_id from bal
    union select product_id, location_id from res
    union select product_id, location_id from pre
  )
  select k.product_id,
         k.location_id,
         coalesce(bal.on_hand, 0) as on_hand,
         coalesce(bal.sellable, 0) as sellable,
         coalesce(res.reserved, 0) as reserved,
         coalesce(bal.sellable, 0) - coalesce(res.reserved, 0) - coalesce(pre.preventa, 0) as available,
         coalesce(pre.preventa, 0) as preventa
    from k
    left join bal on bal.product_id = k.product_id and bal.location_id = k.location_id
    left join res on res.product_id = k.product_id and res.location_id = k.location_id
    left join pre on pre.product_id = k.product_id and pre.location_id = k.location_id;

-- fijar la reserva para preventa de un producto en una ubicación (0 = sin reserva)
create function set_preorder_hold(p_product uuid, p_location uuid, p_quantity numeric, p_actor text)
returns numeric language plpgsql as $$
declare
  v_prev numeric;
  v_libre numeric;
  v_pend numeric;
  v_nombre text;
begin
  if p_quantity is null or p_quantity < 0 then raise exception 'La reserva tiene que ser 0 o más'; end if;
  perform pg_advisory_xact_lock(hashtext(p_product::text || ':' || p_location::text));
  select name into v_nombre from products where id = p_product;
  if v_nombre is null then raise exception 'Producto inexistente'; end if;
  v_prev := preorder_hold_qty(p_product, p_location);
  if p_quantity > v_prev then
    v_libre := sellable_on_hand(p_product, p_location) - reserved_qty(p_product, p_location);
    if p_quantity > v_libre then
      raise exception 'No alcanza: de "%" hay % libres en esa ubicación (vendibles menos lo reservado por pedidos web)', v_nombre, trim_scale(greatest(v_libre, 0));
    end if;
    select coalesce(sum(pl.quantity - pl.delivered), 0) into v_pend
      from preorder_lines pl join preorders p on p.id = pl.preorder_id
     where pl.product_id = p_product and p.status in ('PENDIENTE', 'PARCIAL');
    if p_quantity > v_pend then
      raise exception 'Las preventas pendientes de "%" suman %: no se puede reservar más que eso', v_nombre, trim_scale(v_pend);
    end if;
  end if;
  insert into preorder_holds (product_id, location_id, quantity, updated_at, updated_by)
  values (p_product, p_location, p_quantity, now(), p_actor)
  on conflict (product_id, location_id) do update
    set quantity = excluded.quantity, updated_at = now(), updated_by = excluded.updated_by;
  insert into audit_logs (actor, action, entity, entity_id, detail)
  values (p_actor, 'preorder:hold', 'products', p_product,
          jsonb_build_object('ubicacion', p_location, 'antes', v_prev, 'ahora', p_quantity));
  return p_quantity;
end $$;

CREATE OR REPLACE FUNCTION public.apply_movement(p_type movement_type, p_product uuid, p_lot uuid, p_quantity numeric, p_from uuid, p_to uuid, p_actor text, p_reason text DEFAULT NULL::text, p_notes text DEFAULT NULL::text, p_entry uuid DEFAULT NULL::uuid, p_reversal_of uuid DEFAULT NULL::uuid, p_idem text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
AS $function$
declare
  v_id uuid;
  v_lot_status lot_status;
  v_sealed boolean;
  v_code text;
  v_reserved numeric;
  v_sellable numeric;
  v_hold numeric;
begin
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'La cantidad debe ser mayor a 0';
  end if;
  if p_idem is not null then
    select id into v_id from inventory_movements where idempotency_key = p_idem;
    if found then return v_id; end if;
  end if;
  if p_lot is not null then
    select status, sealed, code into v_lot_status, v_sealed, v_code from lots where id = p_lot;
  end if;
  if p_lot is not null and p_type in ('SALE','WHOLESALE_SALE') then
    if v_lot_status is distinct from 'ACTIVE' then
      raise exception 'El lote no está liberado (estado: %). No puede venderse.', v_lot_status;
    end if;
  end if;
  if p_lot is not null and p_from is not null
     and p_type not in ('COUNT_ADJUSTMENT','REVERSAL','LOT_ASSIGNMENT') then
    if v_sealed then
      raise exception 'El lote % está en caja cerrada: abrí la caja antes de sacar unidades.', v_code;
    end if;
  end if;
  if p_from is not null
     and p_type not in ('COUNT_ADJUSTMENT','REVERSAL','LOT_ASSIGNMENT','QUARANTINE_IN','BREAKAGE','EXPIRED')
     and (p_lot is null or (v_lot_status = 'ACTIVE' and not v_sealed)) then
    perform pg_advisory_xact_lock(hashtext(p_product::text || ':' || p_from::text));
    v_reserved := reserved_qty(p_product, p_from);
    -- al procesar un pedido con confirmación (wix_process_order_forzado) se permite usar stock
    -- reservado por otros pedidos; esos pedidos quedan "a revisar" por falta de stock
    if v_reserved > 0 and coalesce(current_setting('melania.permitir_faltante', true), '') <> 'on' then
      v_sellable := sellable_on_hand(p_product, p_from);
      if v_sellable - p_quantity < v_reserved then
        raise exception 'Stock insuficiente de "%": hay % vendibles pero % están reservadas por pedidos web (disponible %)',
          (select name from products where id = p_product), trim_scale(v_sellable),
          trim_scale(v_reserved), trim_scale(greatest(v_sellable - v_reserved, 0));
      end if;
    end if;
    -- reserva para preventa: ya está paga, no se toca nunca (ni procesando con faltante).
    -- La entrega de preventa (fulfill_preorders) baja la reserva antes de sacar el stock.
    v_hold := preorder_hold_qty(p_product, p_from);
    if v_hold > 0 then
      v_sellable := sellable_on_hand(p_product, p_from);
      if coalesce(current_setting('melania.permitir_faltante', true), '') = 'on' then v_reserved := 0; end if;
      if v_sellable - p_quantity < v_hold + v_reserved then
        raise exception 'Stock insuficiente de "%": hay % vendibles pero % están reservadas para preventa% (disponible %)',
          (select name from products where id = p_product), trim_scale(v_sellable), trim_scale(v_hold),
          case when v_reserved > 0 then ' y ' || trim_scale(v_reserved) || ' por pedidos web' else '' end,
          trim_scale(greatest(v_sellable - v_hold - v_reserved, 0));
      end if;
    end if;
  end if;
  insert into inventory_movements
    (type, product_id, lot_id, quantity, from_location_id, to_location_id,
     actor, reason, notes, entry_id, reversal_of, idempotency_key)
  values
    (p_type, p_product, p_lot, p_quantity, p_from, p_to,
     p_actor, p_reason, p_notes, p_entry, p_reversal_of, p_idem)
  returning id into v_id;
  if p_from is not null then
    perform _adjust_balance(p_product, p_lot, p_from, -p_quantity);
  end if;
  if p_to is not null then
    perform _adjust_balance(p_product, p_lot, p_to, p_quantity);
  end if;
  insert into audit_logs (actor, action, entity, entity_id, detail)
  values (p_actor, 'movement:' || p_type, 'inventory_movements', v_id,
          jsonb_build_object('quantity', p_quantity, 'from', p_from, 'to', p_to, 'lot', p_lot));
  return v_id;
exception when unique_violation then
  if p_idem is not null then
    select id into v_id from inventory_movements where idempotency_key = p_idem;
    if found then return v_id; end if;
  end if;
  raise;
end $function$;


CREATE OR REPLACE FUNCTION public.fulfill_preorders(p_allocs jsonb, p_entry uuid, p_actor text, p_idem text)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
declare
  a jsonb;
  l record;
  v_qty numeric;
  v_mov uuid;
  v_i int := 0;
  v_tocadas uuid[] := '{}';
begin
  if p_allocs is null or jsonb_array_length(p_allocs) = 0 then
    raise exception 'No hay nada para entregar';
  end if;
  if p_idem is not null and exists (
    select 1 from inventory_movements where idempotency_key = p_idem || ':1'
  ) then
    return 0; -- reintento del mismo reparto
  end if;
  for a in select * from jsonb_array_elements(p_allocs) loop
    v_qty := (a->>'quantity')::numeric;
    if v_qty is null or v_qty <= 0 then continue; end if;
    v_i := v_i + 1;
    select pl.*, p.customer, p.order_ref, p.channel, p.status as po_status
      into l
      from preorder_lines pl join preorders p on p.id = pl.preorder_id
     where pl.id = (a->>'line_id')::uuid
       for update of pl;
    if l.id is null then raise exception 'Línea de preventa inexistente'; end if;
    if l.po_status = 'CANCELADA' then raise exception 'La preventa de % está cancelada', l.customer; end if;
    if v_qty > l.quantity - l.delivered then
      raise exception 'A % le quedan % unidades pendientes y se quieren entregar %',
        l.customer, l.quantity - l.delivered, v_qty;
    end if;
    -- lo que se entrega sale primero de la reserva para preventa de esa ubicación
    update preorder_holds
       set quantity = greatest(quantity - v_qty, 0), updated_at = now(), updated_by = p_actor
     where product_id = l.product_id and location_id = (a->>'location_id')::uuid and quantity > 0;
    v_mov := apply_movement(
      case when l.channel = 'MINORISTA' then 'SALE' else 'WHOLESALE_SALE' end::movement_type,
      l.product_id, nullif(a->>'lot_id', '')::uuid, v_qty,
      (a->>'location_id')::uuid, null, p_actor,
      coalesce(l.order_ref, 'Preventa'),
      'Preventa: ' || l.customer,
      null, null,
      case when p_idem is not null then p_idem || ':' || v_i else null end);
    insert into preorder_deliveries (line_id, movement_id, entry_id, quantity, actor)
    values (l.id, v_mov, p_entry, v_qty, p_actor);
    update preorder_lines set delivered = delivered + v_qty where id = l.id;
    v_tocadas := array_append(v_tocadas, l.preorder_id);
  end loop;
  if v_i = 0 then raise exception 'No hay nada para entregar'; end if;

  update preorders p
     set status = case
           when not exists (select 1 from preorder_lines x where x.preorder_id = p.id and x.delivered < x.quantity)
             then 'ENTREGADA'
           else 'PARCIAL' end,
         updated_at = now()
   where p.id = any (v_tocadas);

  insert into audit_logs (actor, action, entity, entity_id, detail)
  values (p_actor, 'preorder:fulfill', 'preorders', null,
          jsonb_build_object('entregas', v_i, 'ingreso', p_entry));
  return v_i;
end $function$;


revoke execute on function set_preorder_hold(uuid, uuid, numeric, text) from public, anon, authenticated;
revoke execute on function preorder_hold_qty(uuid, uuid) from public, anon, authenticated;
revoke execute on function fulfill_preorders(jsonb, uuid, text, text) from public, anon, authenticated;
