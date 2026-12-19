-- Combos en Costos: un ítem puede ser la suma de otros ítems del mismo mes (ej. Combo de Perm1 y
-- Setting 2 10ml = Perm1 10ml + Setting 2 10ml). compuesto = [{"item": "...", "cantidad": 1}, ...].
-- Los componentes del combo los recalcula la app (compras-actions: recalcularCombos) cada vez que se
-- guarda un ítem del mes; no se cargan a mano.

alter table product_costs add column if not exists compuesto jsonb;

-- Diciembre 2026: el combo pasa a calcularse solo (suma de los dos de 10 ml, 1 de cada uno)
update product_costs c set
  compuesto = '[{"item": "Perm1 10ml", "cantidad": 1}, {"item": "Setting 2 10ml", "cantidad": 1}]'::jsonb,
  granel                 = s.granel,
  envasado               = s.envasado,
  folia                  = s.folia,
  envase                 = s.envase,
  estuche                = s.estuche,
  etiqueta               = s.etiqueta,
  envase_granel          = s.envase_granel,
  envase_granel_etiqueta = s.envase_granel_etiqueta,
  updated_by = 'Joel', updated_at = now()
from (
  select
    case when count(granel) = 0 then null else sum(granel) end granel,
    case when count(envasado) = 0 then null else sum(envasado) end envasado,
    case when count(folia) = 0 then null else sum(folia) end folia,
    case when count(envase) = 0 then null else sum(envase) end envase,
    case when count(estuche) = 0 then null else sum(estuche) end estuche,
    case when count(etiqueta) = 0 then null else sum(etiqueta) end etiqueta,
    case when count(envase_granel) = 0 then null else sum(envase_granel) end envase_granel,
    case when count(envase_granel_etiqueta) = 0 then null else sum(envase_granel_etiqueta) end envase_granel_etiqueta
  from product_costs
  where period = '2026-12-01' and item in ('Perm1 10ml', 'Setting 2 10ml')
  having count(*) = 2
) s
where c.period = '2026-12-01' and c.item = 'Combo de Perm1 y Setting 2 10ml';

-- Noviembre 2026: el combo tenía un solo envase (2.304,13) y estuche/etiqueta corridos. Se corrigen
-- a la suma de los individuales de noviembre; el envase+granel (3.958,64, corregido por Joel) queda.
update product_costs set
  envase = 4644.62, estuche = 640.00, etiqueta = 452.06, updated_by = 'Joel', updated_at = now()
where period = '2026-11-01' and item = 'Combo de Perm1 y Setting 2 10ml'
  and envase = 2304.13 and estuche = 1060.00 and etiqueta = 640.00;

insert into audit_logs (actor, action, entity, detail) values (
  'Joel', 'cost:combo_fix', 'product_costs',
  jsonb_build_object('item', 'Combo de Perm1 y Setting 2 10ml',
    'motivo', 'Diciembre: el combo pasa a ser la suma de Perm1 10ml + Setting 2 10ml (estuche 1.060 -> 640, etiqueta 640 -> 452,06). Noviembre: envase 2.304,13 -> 4.644,62 (eran dos envases), estuche 1.060 -> 640, etiqueta 640 -> 452,06.')
);
