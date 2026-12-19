-- Costos sin IVA (Marrudi SRL es Responsable Inscripto: el IVA de las compras es crédito fiscal,
-- no costo). Hasta ahora los costos se cargaban con IVA 21% incluido: se pasan a neto una sola vez.
-- iva_pct = IVA que factura el proveedor (21, 10.5, o 0 si no da Factura A): solo para mostrar el
-- costo con IVA; el margen se calcula siempre con el neto. El precio de venta sigue con IVA (es el
-- que paga la clienta) y el margen se calcula sobre el precio sin IVA.

alter table product_costs add column if not exists iva_pct numeric(5,2) not null default 21
  check (iva_pct in (0, 10.5, 21));

-- marca para que la conversión no se repita
alter table product_costs add column if not exists neto_desde timestamptz;

update product_costs set
  granel                 = round(granel / 1.21, 2),
  envasado               = round(envasado / 1.21, 2),
  folia                  = round(folia / 1.21, 2),
  envase                 = round(envase / 1.21, 2),
  estuche                = round(estuche / 1.21, 2),
  etiqueta               = round(etiqueta / 1.21, 2),
  envase_granel          = round(envase_granel / 1.21, 2),
  envase_granel_etiqueta = round(envase_granel_etiqueta / 1.21, 2),
  iva_pct = 21,
  neto_desde = now()
where neto_desde is null;

insert into audit_logs (actor, action, entity, detail)
select 'Joel', 'cost:convert_net', 'product_costs',
  jsonb_build_object('motivo', 'Costos pasados a neto sin IVA (dividido 1,21): Marrudi SRL es Responsable Inscripto',
                     'filas', (select count(*) from product_costs));
