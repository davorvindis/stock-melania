-- Forma de pago de una orden de compra con cheques: cada cheque puede quedar vinculado a la orden
-- que paga. El % pagado de la orden se recalcula solo (cheques pagados / cheques no anulados) cada
-- vez que se carga, edita o marca como pagado un cheque vinculado (app: cheques-actions).

alter table cheques add column if not exists purchase_order_id uuid references purchase_orders(id);
create index if not exists cheques_purchase_order_idx on cheques (purchase_order_id) where purchase_order_id is not null;
