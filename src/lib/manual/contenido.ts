import { A, ADMIN, ENCARGADA, L, N, P, S, T, solo, type Capitulo } from "./tipos";

// Manual de uso. REGLA: toda mejora que cambie cómo se usa la app actualiza este archivo en
// el mismo cambio (ver CLAUDE.md). Cada parte lleva `ver` con la pestaña o el rol que hace
// falta para verla; lo que no tiene `ver` lo ven todos.

export const ACTUALIZADO = "23 de diciembre de 2026";

export const MANUAL: Capitulo[] = [
  {
    id: "ideas",
    titulo: "Antes de empezar: ideas clave",
    bloques: [
      N([
        "**El sistema es la verdad del stock.** Si algo entra, sale o se mueve y no se carga, para el sistema no pasó. Cargá todo en el momento.",
        "**El stock no se escribe a mano.** Se calcula solo con lo que entra (ingresos) y lo que sale o se mueve (movimientos).",
        "**Todo queda registrado:** quién, cuándo, qué producto, cuánto y por qué. Nada se borra.",
        "**Si te equivocás, no pasa nada:** se corrige con una reversión (la hace Yura o un administrador). No cargues otro movimiento \"al revés\": avisá.",
        "**Cada producto está en un lugar** (Depósito, Store, un laboratorio…). Si cambia de lugar pero sigue siendo de Melania, es una **Transferencia**.",
        "**Las ventas de Wix se descuentan solas.** Las del POS del local y las de la tienda web llegan solas al sistema: **no se cargan a mano**.",
        "**La web muestra el stock de Melania.** Lo que se vende en Wix sale de lo que hay cargado acá. Si algo figura \"Agotado\" en la web pero está físicamente, es que falta cargarlo en Melania.",
      ]),
    ],
  },
  {
    id: "entrar",
    titulo: "Cómo entrar y moverse",
    bloques: [
      L([
        "Entrá a **stock-melania.vercel.app** desde la compu o el celular.",
        "**Usuario:** tu alias, email o DNI. **PIN:** 6 números. La primera vez usás el PIN temporal que te da el administrador y elegís el tuyo. Si te lo olvidás, pedí que te lo blanqueen.",
        "Arriba a la derecha ves tu nombre, tu ubicación de trabajo (por ejemplo, Store) y este **Manual**.",
        "**El menú está agrupado** (Dashboard · Ventas · Pedidos Wix · Stock · Productos y compras · Equipo · Ajustes). Tocás un grupo y abajo aparece una segunda fila con sus pestañas. Quien tiene pocas pestañas las ve todas en una sola fila.",
        "**Tarjetas con números:** en todas las pestañas, la tarjeta que dice **Ver detalle →** se toca y abre de dónde sale ese número: la lista de productos, pedidos, pagos o cheques que está contando.",
        "Este manual muestra **solo lo que vos tenés habilitado**. Si te habilitan una pestaña nueva, su explicación aparece sola acá.",
      ]),
      A("Usá siempre tu propio usuario: el sistema registra quién hizo cada cosa. No compartan el PIN.", "Tu usuario es personal"),
    ],
  },
  {
    id: "equipo",
    titulo: "El equipo: quién hace qué",
    bloques: [
      T(["Persona", "Ubicación", "Qué hace"], [
        ["**Karla**", "Store (fija)", "Vende con el **POS de Wix**: esas ventas se descuentan solas del Store y quedan como **Retirado**, **no las carga**. Solo ve y mueve el stock del Store. También puede armar pedidos web."],
        ["**Juan y Francisco**", "Depósito", "Cargan ingresos y movimientos. Arman los pedidos web en **Pedidos Wix**, los marcan como **procesados** y después como **despachados** o **retirados**. Francisco también ve **Preventa** en modo consulta (sin montos) para ir armando."],
        ["**Yura** (encargada)", "Depósito", "Además corrige (revertir, ajustar, asignar lotes, separar blisters), carga los pedidos mayoristas en Wix, resuelve avisos y **Ventas sin descontar**, hace reembolsos y el **Cierre de caja**."],
        ["**Joel y Mel**", "Administración", "Todo lo anterior, más aprobar conteos, vacaciones y movimientos de la caja fuerte, usuarios y permisos, y cargar productos o combos nuevos en **Equivalencias Wix**."],
        ["**Darko** (asesor externo)", "Remoto", "Usuario **Observador**, de solo lectura: ve stock, ventas, costos, compras, precios, forecast, pedidos y conteos, y descarga los reportes para analizar. No carga ni cambia nada. Si necesita un dato o un cambio, lo pide a través de Yura."],
      ]),
      P("**Ubicaciones:** Depósito, Store, Cuarentena y laboratorios/proveedores donde hay mercadería de Melania (Oxapharma, Baricosmos, One Pack). Lo que se manda a un laboratorio sigue siendo de Melania: solo cambia de lugar."),
    ],
  },
  {
    id: "dashboard",
    titulo: "Dashboard (inicio)",
    bloques: [
      P("**Para qué sirve:** ver de un vistazo cómo está todo hoy."),
      L([
        "Arriba: **unidades físicas** (todo lo de Melania, esté donde esté), **disponibles para venta** (Depósito + Store, sin lo reservado para pedidos ni lo bloqueado: es lo mismo que muestra la web), **en laboratorios** (mercadería de Melania que está en los proveedores), en cuarentena y productos bajo stock mínimo. **Tocá cualquiera de esas tarjetas para ver el detalle:** te lleva a Stock con el filtro ya puesto (por ejemplo, *En laboratorios* muestra qué hay en cada laboratorio, con lote) y *Bajo mínimo* baja hasta la lista.",
        "**Disponible por producto:** con botones para ver solo un tipo (Terminado, Monodosis, Kits, Packaging, Accesorios…) y su total. Igual que **bajo mínimo**, cuenta solo lo del Depósito y el Store: lo que está en un laboratorio no se cuenta hasta que vuelve.",
        "**Bajo stock mínimo:** lista los productos que tienen cargado un **stock mínimo** (en Productos) y están por debajo, incluidos los que se quedaron en 0, que aparecen primero con la etiqueta **SIN STOCK**. Un producto sin stock mínimo cargado no aparece aunque no haya.",
        "Ventas de los últimos 14 días (minorista y mayorista) y lo vendido en el mes. Si no tenés la pestaña Ventas, ves tus ventas.",
        {
          t: "**Monodosis 1 y 2: tanda de 120.000 pares:** arriba, cuánto está **vendido en total** (preventas no canceladas, entregadas o no, + ventas sueltas de la web, el Store y mayoristas sin preventa + pedidos web pagados sin armar), cuánto **queda para vender en preventa** hasta el tope de **110.000** y los **10.000 para nuestro stock** (venta minorista y mayorista chica hasta la próxima tanda, aprox. febrero), con una barra y una rayita en el tope. Abajo, separado por estado: **Vendidas, pendientes de entrega** (preventas pendientes + pedidos web sin armar), **Ya entregadas** (salieron del stock: entregas de preventa y ventas sueltas) y **Stock disponible con sticker** (Depósito y Store), con cuánto está apartado para preventa, para pedidos web y cuánto queda **libre para vender**. Debajo, una **tortita de avance de entregas**: de todo lo vendido, qué porcentaje ya se entregó y cuánto falta (y aparte el porcentaje entregado solo de las preventas). Al lado, **Preventas por entrega**: cuántas preventas **todavía no recibieron nada** (y cuántos pares suman), cuántas tienen entrega parcial (con **Ver las … sin entregar** y **Ver las … parciales** se abre cada lista) y cuántas están completas. La lista de las que no recibieron nada muestra fecha, cliente, N° de pedido y cuánto pidió, de la más vieja a la más nueva. Cuando se les entrega algo pasan a parciales y salen solas de la lista. Al final: las **sin sticker en cuarentena**, las que estén **en One Pack pegando el sticker**, lo recibido y lo que falta recibir de la orden, el **faltante (o sobrante) por recuento físico** si se ajustó el stock en Stock → Ajustar, y roturas, uso interno y kits armados. Se acomoda solo con los movimientos: las que llegaron sin sticker se mandan con **Envío a proveedor** (Cuarentena → One Pack) y cuando vuelven se cargan con una **Transferencia** (One Pack → Depósito), **no** como ingreso de la orden de compra, porque ya están contadas como recibidas. Lo nuevo que llega de la orden sí se carga como ingreso. Cuando quedan 2.000 o menos para el tope se pone en amarillo; al llegar a 110.000 sale en rojo **Llegaste a las 110.000 vendidas: no realices más preventas**. La ven Joel, Mel y Yura.",
          ver: { s: ["preventa"], r: ["ADMIN", "MANAGER"] },
        },
        {
          t: "**Monodosis 1 y 2: entregas de preventa:** una **tortita** con qué porcentaje de lo vendido ya se entregó (verde) y cuánto falta (rojo), y al lado **Preventas por entrega**: cuántas preventas **todavía no recibieron nada**, cuántas tienen entrega parcial (con **Ver las … sin entregar** y **Ver las … parciales** se abre cada lista) y cuántas están completas. La lista de las que no recibieron nada muestra fecha, cliente, N° de pedido y cuánto pidió, de la más vieja a la más nueva: sirve para saber a quién darle prioridad al armar. Cuando se carga la entrega, la clienta sale sola de la lista.",
          ver: { s: ["ingresos"], r: ["OPERATOR"] },
        },
        "**Avisos:** pedidos de Wix demorados o a revisar, **pedidos en espera** (con aviso cuando ya ingresó lo que esperaban), preventas con stock para entregar, conteos para revisar, lotes por vencer y productos bajo mínimo (ver *Avisos del Dashboard*).",
      ]),
    ],
  },
  {
    id: "stock",
    titulo: "Stock",
    ver: { s: ["stock"] },
    bloques: [
      P("**Para qué sirve:** saber cuánto hay. Muestra el stock total de Melania sumando todas las ubicaciones."),
      P("Vos ves solo el stock de tu ubicación (por ejemplo, el Store).", { fija: true }),
      L([
        "**Por producto** (la vista de inicio): el total de cada producto, sus lotes con cantidad y vencimiento. **Ver detalle** abre lote y ubicación.",
        "**Por lote y ubicación:** un renglón por cada producto + lote + ubicación.",
        "**Reservado y Disponible:** lo reservado son unidades apartadas para pedidos web ya pagados; siguen en el Depósito pero no se pueden vender a otra persona.",
        "**Sincronizado al stock de Wix:** el cartel verde de arriba avisa que la web está mostrando nuestro stock y cuándo se actualizó. Los productos que se publican en Wix llevan la marca **✓ Wix**. Si el cartel se pone amarillo, avisale a Joel.",
        "**Filtros:** buscar; N° de lote (escribí *sin* para lo que no tiene lote); tipo de producto; ubicación (una sola, **Depósito + Store** o **Todos los laboratorios** juntos); disponible (incluye **En cuarentena / bloqueado**); Solo productos en 0. Con **Por lote y ubicación** ves en qué laboratorio está cada cosa.",
        "**Stock al día:** elegí una fecha pasada y ves el stock que había al cierre de ese día.",
        "**Caja cerrada:** los lotes guardados en caja cerrada se ven con un candado. Cuentan en el total pero no se venden ni se mueven hasta tocar **Abrir caja**.",
        "**Blisters sin separar:** la Monodosis Botox viene en **blister x4** y también se vende suelta. Al lado de las sueltas se ve cuántos blisters quedan sin separar, por ejemplo *+ 28.214 blister x4 sin separar*.",
        "**Descargar Excel:** baja exactamente lo que estás viendo con los filtros.",
        solo("**Ajustar / Cargar cantidad:** fija la cantidad real con un motivo; queda como \"Ajuste\".", ENCARGADA),
      ]),
      S("Separar blisters en unidades", [
        N([
          "En **Stock**, buscá el producto en blister (por ejemplo, *Monodosis Botox (Blister x 4 unidades)*).",
          "Abrí **Separar en unidades**, elegí el lote y la ubicación de donde salen (por ejemplo *Lote L0215 · Depósito*) y poné cuántos blisters se separan (una caja = 500).",
          "Tocá **Separar** y confirmá. El sistema resta esos blisters y suma 4 unidades sueltas por cada uno, **con el mismo lote y vencimiento**. En Movimientos queda como \"Desarmado (kit o blister)\" con tu usuario, y Wix se actualiza solo.",
        ]),
        A("**No cargues las unidades sueltas con un ingreso o un ajuste:** así se suman las unidades pero los blisters no se restan. Siempre con **Separar en unidades**. Si el lote está en caja cerrada, primero hay que abrirla.", "Importante", "ambar"),
      ], ENCARGADA),
      A("Cuando se terminan las monodosis sueltas y se abre una caja de blisters, avisale a Yura para que lo cargue con **Separar en unidades**. No las cargues como ingreso.", "Monodosis en blister", "info", { r: ["OPERATOR"] }),
    ],
  },
  {
    id: "lotes",
    titulo: "Lotes",
    ver: { s: ["lotes"] },
    bloques: [
      P("**Para qué sirve:** controlar cada tanda de producto con su número de lote y vencimiento."),
      L([
        "Lista con lo que queda de cada lote (o \"Agotado\"), estado y filtros.",
        solo("**Asignar lote a stock existente:** para stock cargado sin lote; no cambia el total.", ENCARGADA),
        "**Nuevo lote:** con cantidad se suma como ingreso. En la ficha del lote: historial, cambiar estado, **corregir el código** (ej. B3301 → B3301/B3311 si el paso 1 y el paso 2 vienen con lotes distintos; no mueve stock y se ve el código nuevo en todos sus ingresos y ventas), corregir vencimiento y **Abrir / Cerrar caja**.",
      ]),
      T(["Estado del lote", "Qué significa"], [
        ["**Liberado**", "Normal, se puede vender."],
        ["**Cuarentena**", "En revisión: no se vende hasta liberarlo."],
        ["**Bloqueado**", "No se puede usar ni vender."],
        ["**Vencido**", "Pasó su vencimiento."],
        ["**Agotado**", "No queda stock de ese lote."],
        ["**Caja cerrada**", "Está guardado sin abrir: cuenta en el stock pero no se vende hasta abrir la caja (primero se termina el lote anterior)."],
      ]),
    ],
  },
  {
    id: "ingresos",
    titulo: "Nuevo ingreso",
    ver: { s: ["ingresos"] },
    bloques: [
      P("**Para qué sirve:** cargar la mercadería que entra a Melania (compras, producción de un laboratorio)."),
      N([
        "Arriba, una sola vez: fecha, N° de remito y factura, proveedor y dónde se guarda.",
        "Abajo, cada producto con su buscador: cantidad, lote, vencimiento y costo unitario. **+ Agregar otro producto** para el resto del remito.",
        "Si una caja entra y se guarda sin abrir, tildá **Mantener caja cerrada** (hace falta el número de lote).",
        "Adjuntá la foto del remito y la de la factura (o PDF). Las fotos del celular se achican solas.",
        "**Confirmar ingreso.** Se guarda todo junto o nada.",
      ]),
      L([
        "**Historial de ingresos** (abajo de todo): los últimos ingresos con buscador. Tocando uno ves el detalle, **Ver remito / Ver factura** y, si faltan, **Adjuntar**.",
        "Si entra un producto que tiene preventas, después de confirmar aparece el reparto.",
        "Si la mercadería viene de una **orden de compra**, se recibe desde la orden con **Recibir mercadería**, y conviene subir ahí mismo la **foto del remito** de esa entrega. Si llega en partes, cada entrega se carga por separado con su remito. En la orden, **Recepciones de esta orden** muestra cada entrega con lo que entró, el lote, quién la cargó y **Ver remito / Ver factura**; arriba dice cuántas tienen foto del remito. Las que no tienen quedan en amarillo con **Falta la foto del remito: adjuntala**, para subirla después. Con **Editar datos** se corrige el N° de remito, el N° de factura y las notas (no cambia el stock); tocando el **código del lote** se va a su ficha para corregirlo.",
        "Los kits no se ingresan: se arman desde Productos.",
      ]),
      A("Algunos productos vienen del laboratorio en otra unidad. **MONODOSIS 1 y 2**: el remito cuenta **blisters** y nosotros **pares** (1 blister = 2 pares). Al elegir el producto aparece un recuadro amarillo: poné lo que dice el remito (por ejemplo 30.000 blisters) y el sistema carga solo los pares (60.000). El costo unitario va por par (precio del blister ÷ 2).", "Ojo con la unidad del remito", "ambar"),
    ],
  },
  {
    id: "nuevo-movimiento",
    titulo: "Nuevo movimiento",
    ver: { s: ["movimientos"] },
    bloques: [
      P("**Para qué sirve:** cargar todo lo que sale o se mueve a mano: transferencias, roturas, muestras, uso interno, ventas que no pasan por Wix…"),
      N([
        "Elegí el tipo (ver *Los tipos de movimiento*). Solo Transferencia, A cuarentena, Liberación de cuarentena y Envío a proveedor piden destino.",
        "En Productos, escribí parte del nombre, SKU o lote y elegí. Cada opción dice **producto · lote · ubicación (cantidad)**: esa ubicación es de donde sale. **+ Agregar otro producto** para pedidos con varios.",
        "Completá Motivo / N° de pedido y, si hace falta, observaciones. Confirmar.",
      ]),
      A("Un pedido se guarda completo o no se guarda: si de algún producto no alcanza el stock, avisa y no carga nada. Las unidades **reservadas por pedidos web**, las **reservadas para preventa** (🔖) y los lotes en **caja cerrada** no se pueden usar.", "Para tener en cuenta"),
      A("Vos solo ves el stock de tu ubicación: si un producto no te aparece, hay que transferirlo primero desde el Depósito.", undefined, "info", { fija: true }),
    ],
  },
  {
    id: "movimientos",
    titulo: "Movimientos",
    ver: { s: ["movimientos"] },
    bloques: [
      P("**Para qué sirve:** ver el historial completo de todo lo que entró, salió o se movió."),
      L([
        "De a 50 por página. Filtros: texto (producto, lote, motivo, persona), tipo, ubicación y fechas (con botones rápidos).",
        "**Origen → Destino** muestra adónde fue: Store → Venta, Depósito → Store, Ingreso → Depósito.",
        "Las ventas de Wix aparecen con el **N° de pedido** como motivo (responsable \"Wix POS\" en el local, o quien procesó el pedido web).",
        "**Descargar Excel** con lo filtrado.",
        solo("**Revertir** anula un movimiento mal cargado. Para los reembolsos de Wix usá los botones del pedido, no Revertir.", ENCARGADA),
      ]),
    ],
  },
  {
    id: "conteos",
    titulo: "Conteos",
    ver: { s: ["conteos"] },
    bloques: [
      P("**Para qué sirve:** contar físicamente y comparar con el sistema."),
      N([
        "**Abrir conteo:** elegí la ubicación y qué tipos de producto vas a contar (ej. solo Terminado y Monodosis). Si no marcás ninguno, entran todos.",
        "**Es ciego:** no ves cuánto \"debería\" haber. Usá el buscador y los botones de tipo para encontrar rápido cada producto.",
        "**Guardar avance** cuando quieras. **Cerrar conteo** aunque no hayas contado todo: lo que quede vacío queda \"sin contar\" y su stock no se toca.",
        "Un administrador revisa teórico vs. físico **producto por producto**: cada diferencia se **aprueba** (el stock se corrige ya con un ajuste) o se manda **a revisar**. Lo que coincide se aprueba solo.",
        "Si quedan productos a revisar, el conteo pasa a **Recontar pendientes** (aparece en el Dashboard): abrilo, contá de nuevo solo esos productos (sigue siendo a ciegas; si hay una nota, leela, por ejemplo \"contar por unidad\") y tocá **Enviar recuento a revisión**. Al recontar se compara con el stock de ese momento, así las ventas del medio no generan diferencias falsas.",
        "Cuando no queda ningún producto a revisar, el conteo queda **Aprobado**.",
      ]),
      A("Contá siempre en la unidad del producto (la dice debajo del nombre): si dice *unidad* y hay paquetes de 100, se cargan las unidades (9 paquetes = 900). Los productos fallados o rotos no se cuentan: se dan de baja con un movimiento de **Rotura**.", "Para tener en cuenta"),
    ],
  },
  {
    id: "productos",
    titulo: "Productos",
    ver: { s: ["productos"] },
    bloques: [
      P("**Para qué sirve:** el catálogo: SKU, nombre, tipo, unidad y stock mínimo."),
      L([
        "Buscador y filtros por tipo, categoría y estado. En la compu, tocando el título de una columna se ordena.",
        "**+ Nuevo producto** (con opción de stock inicial). Tocando un producto se edita; con historial no se borra: se desactiva.",
        "**Tipos:** Producto terminado, Monodosis, Kit, Packaging, Granel y Accesorio.",
        "**Armar kit:** nombre y SKU, y los productos con cuánto lleva cada uno. En la ficha del kit: **Armar** descuenta los componentes y suma kits; **Desarmar** hace lo contrario: antes de confirmar muestra a qué lote vuelve cada componente (sugerido según con qué lotes se armaron los últimos kits). Si los kits son de tandas distintas, por ejemplo una devolución, cambiá el lote o tocá **+ otro lote** para repartir. Al vender, sale primero el lote que vence antes.",
      ]),
    ],
  },
  {
    id: "proveedores",
    titulo: "Proveedores y Ubicaciones",
    ver: { s: ["proveedores", "ubicaciones"] },
    bloques: [
      P("Las listas de proveedores/laboratorios y de lugares donde hay mercadería de Melania."),
      P("**Mandarle mercadería a un proveedor** (packaging, envases o producto para fabricar): Proveedores → abrir el proveedor → tildar **Recibe mercadería** → Guardar. Desde ahí aparece como **destino** en Nuevo movimiento (Transferencia o Envío a proveedor) y en Stock como una ubicación más. Lo que se le manda sigue siendo de Melania y no se ofrece en la web. Para destildarlo, la ubicación tiene que estar vacía.", { s: ["proveedores"] }),
    ],
  },
  {
    id: "cheques",
    titulo: "Cheques",
    ver: { s: ["cheques"] },
    bloques: [
      P("**Para qué sirve:** controlar los cheques emitidos a proveedores y saber cuánta plata hay que tener cada mes para los débitos. Reemplaza el Excel de control de cheques. Está en **Productos y compras → Cheques**."),
      L([
        "**Arriba:** fondos a reservar (todo lo pendiente o propuesto), lo que resta debitar este mes, el próximo débito y los cheques con fecha pasada que siguen pendientes. Tocá una tarjeta y la lista de abajo queda solo con esos cheques y su total; con **Ver toda la lista** volvés.",
        "**Fondos por mes:** gráfico con lo pagado, pendiente y propuesto de cada mes. Tocá un mes para ver su **calendario** con los días de débito.",
        "**Resumen por mes:** tabla por proveedor con el total del mes y lo que falta pagar, como la hoja Resumen del Excel.",
      ]),
      L([
        "**Cargar:** completá vencimiento, proveedor, importe y concepto. Si son varios cheques iguales (por ejemplo 3 cuotas), poné la cantidad y se carga uno por mes desde esa fecha, con la cuota en el concepto.",
        "**Pagado:** cuando el banco lo debita, tocá **Pagado**. Si fue un error, **Volver a pendiente**.",
        "**Propuesto:** para una compra que todavía no se confirmó. Cuenta en los fondos a reservar hasta que se emita (editalo a Pendiente) o se anule.",
        "**Anular:** los cheques no se borran; se anulan con un motivo y dejan de contar en los totales. **Editar** corrige fecha, importe o datos. Todo queda en Auditoría con tu usuario.",
      ]),
      P("**Pagar una orden de compra con cheques:** abrí la orden (Productos y compras → Órdenes de compra) y en **Forma de pago: cheques** tocá **+ Cargar cheques de esta orden**. Completá un renglón por cheque con la **fecha del cheque**, el **importe** y el **número** (opcional); el banco también es opcional. Los cheques quedan en **Cheques** con el proveedor de la orden y un link **Ver orden de compra**. Cada vez que uno se debita, tocá **Se debitó** en la orden o **Pagado** en Cheques, y el **% pagado de la orden se actualiza solo** (pagados sobre el total en cheques). Mientras la orden tenga cheques, el % pagado ya no se carga a mano.", { s: ["compras"] }),
    ],
  },
  {
    id: "wix",
    titulo: "Ventas de Wix",
    ver: { s: ["pedidos"] },
    bloques: [
      A("Wix y Stock Melania están **conectados**. Cada venta de Wix, sea del POS del local o de la tienda web, llega sola y descuenta el stock. **No hay que cargar las ventas de Wix a mano.** Lo único que se hace a mano en cada pedido web es **marcarlo como procesado** cuando se arma y después como **despachado** o **retirado** cuando sale del local.", "Lo más importante"),
      S("El stock de la web sale de Melania", [
        L([
          "Wix muestra el stock **disponible** de Melania: **Depósito + Store**, menos lo reservado para pedidos sin armar, lo **reservado para preventa** y lo que está en cuarentena. Los kits y combos muestran cuántos se pueden armar.",
          "Cada vez que se carga algo en Melania, Wix se actualiza solo en unos minutos. Cada 30 minutos el sistema compara Wix con Melania y corrige cualquier diferencia (por ejemplo si alguien cambió el stock a mano en Wix o Wix repuso unidades de un pedido cancelado). Por eso el stock de la web no se toca en Wix: se corrige en Melania.",
          "**Ya no se toca el stock en Wix a mano.** Si algo figura \"Agotado\" en la web pero lo tenemos, hay que cargarlo en Melania y en minutos vuelve a estar a la venta.",
          "**Lanzamientos con cupo web** (por ejemplo, Monodosis 1 y 2): la web muestra solo un cupo de ese producto, y solo en el producto del lanzamiento (la landing), aunque en el Depósito haya mucho más para la preventa. Mientras dure, los combos y kits que lo llevan figuran **Agotado** en la web. Es a propósito: no hay que cargar nada.",
        ]),
      ]),
      S("Ventas del local (POS)", [
        N([
          "Vendé con el **POS de Wix** igual que siempre.",
          "La venta se descuenta **sola del Store**, a los pocos segundos, con el número de pedido como motivo y el responsable \"Wix POS\".",
          "En Pedidos Wix aparece sola como **Retirado** (\"Retiro en Store\"): no hay que armarla ni marcarla.",
          "**No la cargues en Nuevo movimiento.** Si la cargás, se descuenta dos veces.",
        ]),
        A("La única excepción es si en el Dashboard aparece **\"La integración con Wix está desconectada\"**: mientras dure el aviso, las ventas se cargan a mano en Nuevo movimiento.", "Atención", "ambar"),
      ]),
      S("Pedidos web", [
        P("Cuando un pedido de la tienda web se **paga**, Stock Melania lo recibe solo y **reserva** los productos en el **Depósito**. Lo mismo con los pedidos creados a mano en el panel de Wix (por ejemplo, mayoristas) cuando quedan pagados. **Reservado** quiere decir que el producto sigue en el Depósito pero ya está apartado."),
        A("Si la clienta **pagó una parte** (en Wix queda \"parcialmente pago\", por ejemplo una mayorista que paga la mitad y retira todo cuando completa), el pedido **se reserva igual**: la mercadería queda apartada y nadie la puede vender. El pedido y la lista muestran **💰 Pago parcial** con cuánto pagó y **cuánto falta cobrar**. Se puede armar, pero **no se entrega hasta que pague el resto**. Cuando se registra el resto del pago en Wix, el pedido pasa a pagado solo. **No hace falta poner descuentos ni marcarlo pagado para que reserve.**", "Pago parcial", "ambar"),
        T(["Estado", "Qué significa"], [
          ["**Reservado**", "La clienta pagó. El producto está apartado en el Depósito, falta armarlo."],
          ["**Procesado**", "Ya lo armaron y salió del stock. Está listo para despachar o entregar."],
          ["**Despachado**", "Salió por Correo Argentino, moto o se llevó a algún lugar."],
          ["**Retirado**", "La clienta lo pasó a buscar por el local (o fue una venta del POS)."],
          ["**Reembolsado**", "Se devolvió todo: sale de Procesados, Despachados y Retirados."],
        ]),
        L([
          "**Sin N° · pago sin terminar** (filtro Sin pagar): la clienta empezó a pagar en la web pero no terminó (abandonó o el pago quedó en proceso). Wix pone el número recién cuando aprueba el pago. Si después paga, toma número; si vuelve a intentar, Wix crea otro pedido, por eso a veces la misma clienta aparece primero sin número y después con número. Los que no tienen número no reservan ni descuentan nada.",
          "**Editar un pedido en Wix antes de que esté pagado:** si Wix te hace sacar el ítem y agregarlo de nuevo con otra cantidad, en Melania la línea sacada aparece **tachada** con \"Sacado del pedido en Wix: no descuenta stock\". Al pagarse se reserva solo lo que quedó en Wix. Mientras no está pagado, los productos dicen \"Se reserva cuando se pague\".",
        ]),
      ]),
      S("Cómo armar y despachar un pedido", [
        N([
          "Entrá a **Pedidos Wix**. En **Para armar** los pedidos vienen ordenados por **Entrega**: primero **motomensajería** (la moto pasa tipo 13 h), después **Correo Argentino** (hasta las 18 h) y al final **retiro en sucursal**; dentro de cada grupo, el más viejo primero. En rojo, los que llevan **más de 3 días hábiles** pagados sin procesar (sin contar fines de semana ni feriados).",
          "Armá el pedido y abrilo en el sistema.",
          "Si va por **Correo Argentino**, cargá el **N° de seguimiento** en el campo de arriba del botón (si todavía no lo tenés, se carga después desde el pedido).",
          "Tocá **Marcar como procesado (armado)**. Recién ahí se **descuenta del stock**, primero el lote que vence antes, y quedás registrado como responsable. Wix marca el pedido como procesado solo y, si cargaste el seguimiento, la clienta recibe el email con el número.",
          "Si **falta algún producto**, bajá esa cantidad antes de confirmar: se arma lo que hay y el resto sigue reservado.",
          "Si hay stock para este pedido pero **no alcanza para todos los pedidos reservados** (por ejemplo, después de una sobreventa), aparece un recuadro amarillo con los pedidos que quedarían cortos y su entrega (moto, correo, retiro). Si este es más urgente, por ejemplo sale en la moto de hoy, tocá **Procesar igual (más urgente)** y confirmá. Los pedidos que quedan sin stock pasan a **A revisar** con el aviso \"Falta stock… (se usó para el pedido N)\" para avisarle a la clienta.",
          "Si es para **retirar por el local**, tocá **Avisar por WhatsApp** en el pedido: se abre WhatsApp Web (en el celular, la app) directo en el chat de la clienta, con el mensaje ya escrito con su nombre, el número de pedido, la dirección del Store (Paraguay 2041 5°A) y el horario de retiro. Revisalo, mandalo con Enter y volvé al sistema a tocar **Avisé a la clienta**. Queda registrado quién avisó y cuándo, y en la lista se ve **Avisada** o **Sin avisar**. Si la clienta te escribe desde **otro número**, o el pedido **no trae teléfono** (sale el cartel \"No encontré el teléfono\"), tocá **Copiar mensaje** y pegalo en su chat de WhatsApp; después tocá igual **Avisé a la clienta**.",
          "Cuando el paquete **sale del local**, tocá **Marcar como despachado** o **Marcar como retirado**. El sistema pregunta **\"¿Confirmás?\"** para que no se toque por error.",
          "Si el botón no coincide con cómo se cargó el pedido en Wix (por ejemplo, **Retiro en sucursal** y tocás **Despachado**, o **Correo/Moto** y tocás **Retirado**), sale un cartel de **ATENCIÓN** para confirmarlo. Si la clienta cambió de idea, confirmá; si te equivocaste de botón, cancelá.",
        ]),
        A("Si un pedido web lleva **más de 3 días hábiles pagado sin armar**, al abrir el sistema a quienes arman en el Depósito les sale un **cartel grande en rojo** con el número, la clienta, la entrega y los productos. Si hay varios, muestra los **5 más atrasados** y cuántos más hay. Tapa la pantalla hasta tocar **Entendido**, que te lleva al pedido (o a la lista si son varios). Sale **una sola vez por día**; queda registrado quién lo vio, y Joel y Mel lo ven en el Dashboard. Mientras haya pedidos demorados, **al día siguiente vuelve a salir**. Si falta algo para armarlo, ponelo **en espera** con el motivo (así deja de figurar como demorado) o avisale a Yura.", "Pedidos demorados", "ambar"),
        P("**Recordatorio de pedidos listos:** el Dashboard muestra cuántos pedidos están esperando ser retirados (y cuántos sin avisar a la clienta) y cuántos faltan enviar por moto o correo. Si alguno lleva **más de 1 día hábil** (lunes a viernes, sin contar feriados) desde que se procesó, aparece además una **franja amarilla arriba de todas las pantallas** hasta que se avise a la clienta o salga el pedido. Un pedido procesado el viernes recién aparece el martes (el miércoles si el lunes es feriado)."),
        A("Si un pedido **no se va a despachar todavía a propósito** (por ejemplo, una mayorista que espera el ingreso de Paso 1 y 2 para mandar todo junto), abrilo y tocá **⏸ Poner en espera**. Escribí el motivo y, si querés, elegí hasta 3 **productos que se esperan**. El pedido **deja de figurar como demorado** (no sale en la franja amarilla), en la lista se ve **⏸ En espera** con el motivo, y en el Dashboard aparece la tarjeta **Pedidos en espera** (viene minimizada: tocá **Ver detalle ▼** para ver la lista y **Minimizar ▲** para cerrarla; el sistema recuerda cómo la dejaste en ese dispositivo). Cuando entra al Depósito alguno de los productos que se esperaban (ingreso o transferencia), la tarjeta y el pedido muestran **✅ Ya ingresó**. Ahí completá el paquete, tocá **Quitar espera** y despachalo. Si es para **retirar**, mientras está en espera **no figura como \"sin avisar a la clienta\"** (ya se habló con ella): el aviso vuelve recién cuando **entró todo lo que esperaba**, y en la tarjeta aparece **Ya entró todo lo que esperaba**. Poner o quitar la espera **no mueve stock** y queda registrado quién lo hizo.", "Pedidos en espera"),
        A(
          "Arriba de cada pedido está **📄 Descargar remito**: un PDF con el logo, N° de pedido, clienta, teléfono, forma de entrega y dirección, y la lista de **lo que va en el paquete** con las cantidades, **sin precios**, para imprimirlo y ponerlo en la caja. Incluye lo armado del pedido y lo **entregado por Preventa** con el mismo N° de pedido (por ejemplo, el Easy gel que no estaba cargado en Wix). Si algo todavía falta, sale aparte como **Queda pendiente**. Usalo en vez del de Wix cuando el pedido tiene productos de preventa, porque el de Wix sale incompleto. En el celular se abre el menú de compartir para guardarlo o mandarlo.",
          "Remito para la caja",
        ),
        P("Si hay preventas cargadas con el **N° de ese pedido**, al final del pedido aparece **Productos de preventa de este pedido** con lo pedido, lo entregado y lo pendiente de cada producto. Se completa solo cuando se entrega la preventa: no hace falta editar el pedido en Wix ni hacer un movimiento a mano. Para que aparezca, en Preventa el N° de pedido tiene que tener el número (por ejemplo, \"Pedido n.º 91070\")."),
        P("Los **feriados nacionales** se toman solos de la lista oficial; los **puentes turísticos no laborables** cuentan como día hábil porque se trabaja. Un feriado que no está en la lista (por ejemplo, solo en CABA) lo cargan Joel o Mel en **Configuración → Feriados**."),
        P("La lista muestra **50 pedidos por página** (**← Anterior / Siguiente →** abajo) y se puede filtrar por estado, canal, método de entrega, fechas y con el buscador (N° de pedido, clienta o email). Marcar despachado o retirado **no mueve stock**."),
        P("Si alguien lo marca despachado o retirado por error, tocá **Deshacer** y vuelve a Procesado.", ENCARGADA),
        A("**No marques el pedido como procesado directo en Wix.** Hacelo siempre desde Stock Melania. Si alguien lo marca en Wix, el stock **no** se descuenta y el pedido queda con el aviso \"confirmá en Melania quién lo armó\": hay que abrirlo y tocar igual **Marcar como procesado (armado)**.", "Importante", "ambar"),
        A("Como la web muestra Depósito + Store, puede entrar un pedido de algo que **solo está en el Store**. El pedido aparece **A revisar** con el aviso, por ejemplo: *Falta stock en Depósito: Film cejas caja dorada (hay 1 en el Store, pasalo al Depósito)*. Qué hacer: en el mismo pedido aparece el recuadro **Falta en el Depósito y hay en el Store** con la cantidad que falta: tocá **Transferir del Store** (queda como transferencia con el N° de pedido y tu usuario), armá el pedido normal y marcá el aviso como revisado. Si no dice nada del Store, no hay en ningún lado: avisar a Yura.", "Falta stock en Depósito", "ambar"),
      ]),
      S("Número de seguimiento (Correo Argentino)", [
        L([
          "Se carga al procesar el pedido o después, en el pedido, en **Seguimiento → Cargar** (también se puede **Cambiar**).",
          "El número se manda solo a Wix y la clienta recibe el email de envío. Si Wix no lo toma en el momento, dice \"pendiente de mandar a Wix\" y se reintenta solo.",
          "Moto, retiro y ventas del local no llevan seguimiento.",
        ]),
      ]),
      S("Pedidos mayoristas", [
        L([
          "Se cargan a mano en Wix **con los productos normales** (los individuales), **no** con los que dicen \"MAYORISTA\".",
          "Al pedido se le pone la etiqueta **mayorista**: Stock Melania lo registra solo como **venta mayorista**. Se arma y procesa en Pedidos Wix como cualquier pedido.",
          "El descuento del 10, 20 o 30% se sigue aplicando en el pedido, como siempre.",
        ]),
      ], ENCARGADA),
      S("Si la clienta quiere cambiar el pedido", [
        P("El cambio se hace **siempre en Wix**, en el mismo pedido. Stock Melania lo toma solo en unos minutos (o al tocar **Actualizar ahora**)."),
        T(["El pedido estaba…", "Qué pasa", "Qué hay que hacer"], [
          ["**Sin armar**", "La reserva se ajusta sola.", "Armarlo con lo nuevo y marcarlo como procesado."],
          ["**Procesado**, el paquete sigue en el local", "Vuelve a **Para armar** con el aviso \"rearmá el paquete\" y un recuadro **Sacá del paquete**.", "Rearmar el paquete y volver a tocar **Marcar como procesado (armado)**. Lo sacado vuelve solo al stock."],
          ["**Despachado o retirado**", "Queda **A revisar**: \"el paquete ya salió\".", "Avisar a Yura, Mel o Joel."],
        ]),
      ]),
      S("Ventas sin descontar", [
        P("A veces el sistema no puede descontar un producto de una venta de Wix: no tiene SKU, no está en **Equivalencias Wix** o no hay stock. Esos casos aparecen en **Pedidos Wix → Sin descontar** y en el Dashboard."),
        T(["Opción", "Cuándo usarla"], [
          ["**Descontar**", "Sabés qué producto es: elegís el producto y la cantidad, y se descuenta con el número de pedido."],
          { c: ["**Descartar**", "No corresponde descontar nada (un curso, una gift card, un envío). Se escribe el motivo."], ver: ENCARGADA },
        ]),
        P("Si es un **producto o combo nuevo** de Wix, avisale a Joel o a Mel para que lo carguen en **Equivalencias Wix** con el mismo SKU."),
      ]),
      S("Reembolsos y cancelaciones", [
        L([
          "La **plata** se devuelve siempre **en Wix** (o en el POS si es del local). Lo hacen **Yura, Mel o Joel**; si una clienta pide una devolución, avisales.",
          "En Stock Melania se registra qué pasa con el **producto** (si vuelve al stock o no) con los botones del pedido, **no** revirtiendo a mano en Movimientos.",
        ]),
        T(["Caso", "Qué hay que hacer en Melania"], [
          ["Pedido web **sin armar**, reembolsado entero o cancelado", "Nada: la reserva se libera sola. No armar ese pedido."],
          ["Pedido web **sin armar**, reembolso **parcial**", "Queda **A revisar**. Al armarlo, **bajar la cantidad** de lo reembolsado."],
          ["Pedido web **ya armado** y reembolsado", "Yura, Mel o Joel tocan **Reembolso** en el pedido."],
          ["Venta del **POS** reembolsada", "El pedido pregunta *¿el producto volvió al Store?*: tocar **Volvió al Store** (vuelve al stock) o **No volvió** (el stock no se toca)."],
        ]),
      ]),
      S("Botón Reembolso en un pedido web ya armado", [
        N([
          "Primero se devuelve la plata en Wix.",
          "En Melania, abrí el pedido y tocá **Reembolso** (al lado de despachado / retirado).",
          "Elegí **cuántas unidades de cada producto** se reembolsan. Viene cargado todo; para uno parcial, poné 0 en lo que no se reembolsa.",
          "Elegí si **vuelve al Depósito** (la venta se anula y vuelve al stock) o **no vuelve** (se lo quedó la clienta o llegó roto: el stock no se toca).",
          "Confirmá. Si se reembolsó todo, el pedido queda **Reembolsado**. Si fue parcial, sigue igual con el detalle en cada producto.",
        ]),
        A("Si el producto vuelve **roto o vencido**: elegí que **vuelve al Depósito** y después cargá la salida en **Nuevo movimiento** con tipo **Rotura** o **Vencimiento**.", "Producto que vuelve dañado", "verde"),
      ], ENCARGADA),
    ],
  },
  {
    id: "ventas",
    titulo: "Ventas",
    ver: { s: ["ventas"] },
    bloques: [
      P("**Para qué sirve:** saber cuánto se vendió, quién lo vendió y en qué pedidos (incluye las ventas de Wix)."),
      L([
        "Filtros: fechas (con botones rápidos), canal (minorista, mayorista, ambos u otras salidas), persona, ubicación y producto. Arranca en el mes actual.",
        "**Tarjetas de arriba:** minorista, mayorista, total y otras salidas del período. Tocá una para ver sus pedidos (o los productos, en el total).",
        "**Resumen** (por persona y top 10) · **Por producto** · **Por pedido** (tocá para ver los productos).",
        "Las ventas del **POS del Store** y de la **web** las registra Wix sola: figuran a nombre de **Wix (POS del Store y web)**, no de quien vendió. Para ver todo lo que vendió el Store elegí ubicación **Store** y **Todas las personas**. Si filtrás por una persona (por ejemplo Karla) solo ves lo que cargó a mano, y arriba aparece un aviso con un atajo.",
        "**Trazabilidad del Store:** lo transferido al Store, menos lo vendido (Store + Todas las personas), menos las Otras salidas (uso interno, regalo, muestra), tiene que dar lo que hay físico.",
        "**Descargar Excel** con lo filtrado. Las ventas revertidas no se cuentan.",
      ]),
      S("Eventos especiales (Black Friday y otras fechas)", [
        P("En **Ventas → Eventos especiales** quedan todas las fechas especiales (Black Friday, etc.), la más nueva arriba, con cuánto se vendió contra lo normal. Tocá una para ver el resumen completo. Mientras dura un evento (y unos días después) también aparece una tarjeta en el **Dashboard**. Se actualiza solo con los pedidos pagados de Wix: no hay que cargar nada. Para sumar una fecha nueva, avisale a Joel antes de que empiece."),
        L([
          "Arriba, lo **minorista (web + Store)**, que es a lo que apunta la promo. Los mayoristas figuran aparte porque son pocos pedidos y muy grandes.",
          "Cada número se compara contra **lo normal**: el promedio de los mismos días de las 4 semanas anteriores. Mientras el evento está en curso, se compara hasta el mismo día y hora (ej. el viernes a las 13 contra los viernes anteriores hasta las 13).",
          "**Productos en promo:** los detecta solo, son los que se cobraron por debajo del precio de lista de Wix. Muestra unidades, el % de descuento y cuántas veces más se vendió que lo normal (\"sin ventas antes\" si en esos días no se había vendido).",
          "Los pedidos que todavía esperan el pago (transferencia) se suman cuando se pagan.",
        ]),
        P("La plata (facturado, descuento dado sobre el precio de lista, costo y **margen** de cada producto en promo) la ven solo Joel y Mel. El margen usa el último costo cargado en **Costos**; si a un producto le falta el costo, se avisa y no entra en el margen.", { s: ["costos"], r: ["ADMIN"] }),
        P("**Descargar el resumen en PDF:** en **Ventas → Eventos especiales** → abrí el evento → botón **📄 Descargar PDF** (arriba a la derecha). Trae todo el resumen: los totales contra lo normal, cada día, todos los productos en promo y los que se vendieron sin descuento, con su SKU. Sirve para guardarlo y analizarlo antes de la próxima fecha especial. En el celular se abre el menú de compartir: elegí **Guardar en Archivos** o mandalo directo por WhatsApp o mail. Lo pueden descargar los administradores y gerentes; la plata figura en el PDF solo si la descarga Joel o Mel.", { s: ["ventas"], r: ["ADMIN", "MANAGER"] }),
      ]),
    ],
  },
  {
    id: "forecast",
    titulo: "Forecast (cuándo y cuánto comprar)",
    ver: { s: ["forecast"] },
    bloques: [
      P("**Para qué sirve:** análisis de gerencia (lo ven solo quienes tienen el permiso Forecast). Con lo que se viene vendiendo, prevé hasta cuándo alcanza cada producto y te dice cuándo hacer la orden de compra y más o menos cuántas unidades pedir. Está en **Ventas → Forecast**."),
      L([
        "Arriba ves cuántos productos están **Sin stock**, **Falta hasta que llegue** (se acaba antes de que llegue lo que ya está pedido: conviene adelantar la entrega), para **Pedir ya**, para **Pedir pronto** (en las próximas 2 semanas) y **Bien**. Tocá una tarjeta para ver esos productos.",
        "Arriba van los productos de **Fabricación propia** (monodosis, Pro Glue, Pro Lash, Lash One, Elixir, Hidraluxe, Easy gel, Perm, Setting y Mousse): se ven siempre y te dice cuándo y cuánto **fabricar**. Debajo, **los que compramos**, solo los que hay que pedir. Con el filtro ves todos, o por categoría, o buscás uno.",
        "Para marcar o desmarcar un producto como propio: **Productos** → abrir el producto → tilde **Fabricación propia**.",
        "**Preventas:** lo prevendido que falta entregar (pestaña Preventa) se descuenta del stock: lo que llega primero paga las preventas y recién después queda para vender. Se ve como \"prevendido\" debajo del stock libre.",
        "**Ventas por semana a mano:** si sabés que un producto se va a vender distinto de lo que muestra la historia (por ejemplo, faltó stock y se vendió menos), cargá abajo cuánto esperás vender por semana. El Forecast usa ese número (dice \"a mano hasta…\") y **vence solo**: en la fecha que pongas o, si no ponés, 4 semanas después de que llega lo pedido (o en 60 días). Después vuelve a usar lo calculado.",
        "**Monodosis Botox:** el blister x4 y la unidad suelta se cuentan juntos, en unidades sueltas (cada blister son 4). Aparece una sola fila, la de la unidad suelta, que dice cuántos blisters incluye.",
        "**En camino** sale de las **órdenes de compra** pendientes. Para que cuente, cada ítem de la orden tiene que estar **vinculado a su producto** y la orden tiene que tener la **entrega estimada**: Órdenes de compra → abrir la orden → **Editar orden**. Si un ítem no está vinculado, el Forecast lo avisa arriba. Si no hay entrega estimada, se calcula con la demora del proveedor.",
        "Cada producto muestra: **stock libre** (lo que hay menos lo reservado para pedidos web), **en camino** (órdenes de compra pendientes), **ventas por semana** con las barritas de las últimas 12 semanas y si viene subiendo o bajando, **cuándo se acaba**, **pedir antes del** y la **cantidad sugerida**.",
        "**Cómo calcula:** el ritmo de venta de los últimos 28 días (pesa más) y de los últimos 84, **sin contar los días que el producto estuvo sin stock** (si no había, no se pudo vender); cuenta ventas minoristas y mayoristas, regalos, muestras, uso interno y lo usado para armar kits. Con más de un año de historia ajusta por temporada.",
        "**Descargar planilla:** cada sección (Fabricación propia y Productos que compramos) tiene su botón. Baja un Excel con formato de **orden de compra**: fecha, proveedor, quién lo pide y entrega estimada para completar, los productos con la **cantidad a pedir en amarillo** (precargada con la sugerida, se puede cambiar) y el total. La segunda hoja trae el análisis (stock, ventas por semana, cuándo se acaba). Respeta los filtros de la pantalla, así que podés filtrar por categoría (por ejemplo Accesorios) antes de bajarla y mandarla a quien hace el pedido.",
        "**Configuración** (abajo): **Demora proveedor** (cuántos días tarda en llegar una compra), **Colchón** (días de reserva por las dudas) y **Comprar para** (cuántos días tiene que cubrir lo que pedís). Con eso calcula la fecha límite y la cantidad.",
        "**Historial de Wix:** tocá **Traer historial de Wix** para sumar las ventas de la web desde 2025 (anteriores a que arrancara la app). Si quedan más, volvé a tocarlo. Las ventas con SKU sin equivalencia aparecen en la lista para cargarlas en Equivalencias y que cuenten.",
      ]),
      A("Es una estimación con lo que pasó: revisala antes de comprar, sobre todo si se viene una promo, un lanzamiento o una venta mayorista grande.", "Es una guía, no una orden"),
    ],
  },
  {
    id: "preventa",
    titulo: "Preventa",
    ver: { s: ["preventa", "preventa_consulta"] },
    bloques: [
      P("**Para qué sirve:** vender productos que todavía no llegaron y entregarlos apenas entran."),
      P(
        "**Solo consulta (Depósito):** ves las preventas pendientes con cliente, N° de pedido, productos y **cuánto falta entregar** de cada uno, y arriba el total prevendido por producto con el stock que hay hoy. Sirve para ir armando sin el Excel. No ves montos ni pagos y no podés crear, editar, cancelar ni entregar: las entregas salen del reparto del Nuevo ingreso o las hace Yura.",
        { s: ["preventa_consulta"] },
      ),
      P(
        "**Tope de Monodosis 1 y 2:** arriba de todo dice cuántos pares están vendidos o reservados en total (preventas, web, Store y mayoristas) y cuántos **quedan para prevender** hasta 110.000 (la tanda es de 120.000 y 10.000 quedan para nuestro stock). Al llegar a 110.000 aparece un cartel rojo **no realices más preventas**: desde ahí no se cargan más preventas de Monodosis 1 y 2. El cartel avisa, no bloquea: si hay un caso especial, consultalo con Joel antes de cargarlo.",
        { s: ["preventa"] },
      ),
      P("**Avance de cada preventa:** en la lista, sin abrirla, cada producto muestra cuánto pidió la clienta y una barra: en **verde** lo **entregado** y en **rojo** lo que **falta**, con cantidad y porcentaje. Se actualiza sola con cada entrega. Arriba de la lista podés **filtrar** (pendientes y parciales, **sin entregar nada**, **entrega parcial**, **entregado completo**, canceladas o todas) y **ordenar** por fecha, de **menos a más entregado**, de más a menos o por cantidad pendiente: elegí y tocá **Filtrar**. Si no elegís nada, viene por fecha del pedido, la más nueva primero."),
      P("**Stock disponible hoy** y el origen para entregar cuentan solo lo que está en Depósito y Store: lo que está en un laboratorio (por ejemplo, en One Pack pegando el sticker) no se puede entregar todavía."),
      N([
        "**+ Nueva preventa:** cliente, N° de pedido, canal, fecha y productos (elegí cada producto de la lista que se despliega al escribir). No mueve stock: queda anotada. Si falta algo (por ejemplo pusiste monto abonado sin medio de pago), aparece un aviso en rojo **arriba del botón Guardar** y lo cargado no se borra: corregilo y volvé a guardar. Se guardó cuando arriba de todo sale en verde **Preventa de … cargada**.",
        "Cuando entra la mercadería y se carga el Nuevo ingreso, aparece **Preventas para repartir**, primero las más viejas. Revisá y tocá **Confirmar y registrar las ventas**.",
        "Si llegó menos, se reparte lo que alcanza y el resto sigue pendiente.",
        "Desde la preventa también podés **Entregar desde el stock** o **Cancelar** con motivo.",
        "**Entrega parcial:** en **Entregar desde el stock** poné cuánto le entregás ahora (puede ser menos de lo que pidió). La preventa queda **Parcial**, con **Entregado** y **Pendiente** de cada producto, y sigue en la lista hasta que se entregue todo. Sirve para repartir lo que llegó entre más clientes, empezando por las más viejas.",
        "**✏️ Editar preventa** (solo pendientes o parciales): cambiar cliente, N° de pedido, canal, fecha y notas (por ejemplo un comentario del cliente), subir o bajar cantidades y **agregar productos** (si el producto ya estaba, se suma). Una cantidad no puede quedar por debajo de lo ya entregado; en **0** se quita el producto si no se entregó nada. Si con el cambio ya está todo entregado, pasa sola a Entregada. No mueve stock y queda en Auditoría quién lo cambió y qué había antes.",
      ], { s: ["preventa"] }),
      A(
        "Arriba, en **Prevendido pendiente de entregar**, cada producto con stock tiene **Reservado para preventa (Depósito)**: poné cuántas unidades apartás para las preventas (ya están pagas) y tocá **Reservar**. Esas unidades se siguen viendo en el stock (🔖 reservadas para preventa) pero **nadie las puede vender, transferir ni procesar en pedidos web**, y **no se publican en Wix**: la web solo muestra lo que queda libre. Cada entrega de preventa desde el Depósito baja la reserva sola. **Cambiar** sube o baja la cantidad; en 0 se libera. No se puede reservar más de lo pendiente de entregar ni más de lo que hay libre. Queda en Auditoría.",
        "Reservado para preventa",
      ),
      P("**💵 Pagos y comprobante para el cliente:**", { s: ["preventa"] }),
      N([
        "Al crear la preventa podés poner el **Total de la preventa** (opcional) y lo que **abonó** al reservar, con el medio de pago.",
        "Dentro de cada preventa, **+ Registrar pago** suma otro pago (por ejemplo el resto): monto, medio, fecha y una nota. Se pueden cargar varios.",
        "Arriba se ve **Abonado $X de $Y · falta $Z**, y en la lista cada preventa dice si está **pagada**, **señada**, **sin pago** o **con pago** (cuando no se cargó el total). El total se cambia desde ✏️ Editar preventa.",
        "Un pago cargado mal no se borra: tocá **Anular**, poné el motivo y cargalo de nuevo bien. Queda tachado y en Auditoría.",
        "**📄 Descargar comprobante** baja un PDF con el logo, N° de comprobante (PV-…), cliente, pedido, productos y cantidades, los pagos y el total abonado (y el saldo si cargaste el total). **No muestra precios.** Se lo mandás al cliente por WhatsApp o mail como constancia de su reserva y su pago. Si paga algo más, bajalo de nuevo y sale actualizado. Desde el celular, al tocarlo se abre el menú de compartir: lo mandás directo por WhatsApp o lo guardás en Archivos.",
      ], { s: ["preventa"] }),
    ],
  },
  {
    id: "auditoria",
    titulo: "Auditoría",
    ver: { s: ["auditoria"] },
    bloques: [
      P("**Para qué sirve:** saber quién hizo qué y cuándo en el sistema."),
      L([
        "Filtros por persona, tipo de acción y fechas, de a 50.",
        "Cada fila resume qué pasó; tocándola ves el detalle.",
      ]),
    ],
  },
  {
    id: "caja",
    titulo: "Cierre de caja y caja fuerte",
    ver: { s: ["caja"] },
    bloques: [
      P("**Tarjetas del período:** tocá Total ingresos, Mayorista, Minorista, Gastos, Efectivo, Transferencia o Link MP / Posnet y se abre abajo la lista de pagos (o gastos) que suman ese total, con el día, el cliente y dónde entró la plata. **Neto** te lleva a la tabla día por día. En **Caja fuerte**, las tarjetas de pesos y dólares muestran el historial de esa moneda."),
      S("Cierre de caja", [
        N([
          "Tocá el día y cargá los **pagos que no entran por Wix**: cliente, pedido, factura y el monto en efectivo, posnet, link de pago MP, transferencia o USD.",
          "En cada pago elegí **¿Dónde ingresó el dinero?** (Marrudi, Joel, Melania, Caja fuerte o Caja chica). Es obligatorio para enviar.",
          "Cargá los **ingresos de dinero**, los **gastos**, el **operativo del día** y las **tareas operativas**.",
          "Podés **guardar borrador**. Al final tocá **Enviar cierre**: Joel y Mel ven el aviso en el Dashboard y se guarda un Excel de respaldo del mes.",
        ]),
        P("**Descargar Excel** (arriba): baja los cierres del período elegido (mes, año o fechas) en el formato de la planilla. Lo pueden descargar solo Joel y Mel.", ADMIN),
      ]),
      S("Caja fuerte", [
        L([
          "El saldo se arma solo con el efectivo que en los cierres se marcó como **Caja fuerte**.",
          "Se entra desde **Cierre de caja → Caja fuerte** (\"Ingresos, retiros e historial\").",
          "**+ Ingresar dinero:** para plata que entra y no es de una venta (por ejemplo, un pago que se debía). Fecha, pesos o dólares, monto, quién la trajo y el **motivo** (obligatorio).",
          "**− Retirar dinero:** fecha, moneda, retiro total o parcial, quién lo retira y una nota.",
          "Si lo carga Yura, queda **esperando aprobación** de Joel o Mel; recién ahí cambia el saldo. Siempre queda registrado quién lo cargó.",
          solo("Lo que cargás vos queda **aprobado al instante**. Los que carga Yura los aprobás vos o Mel; también ves el aviso en el Dashboard.", ADMIN),
        ]),
        A(
          "Cuando hace falta efectivo para pagar algo (con autorización de Joel o Mel), en **Caja fuerte** tocá **⇄ Pasar a caja chica**. Elegí **De la caja fuerte a la caja chica**, la fecha, el monto en pesos y para qué es, y tocá **Registrar traspaso**. Para guardar plata de la caja chica en la caja fuerte, elegí **De la caja chica a la caja fuerte**. Cuenta **al instante**, sin esperar aprobación, y en el historial queda **quién lo hizo** y cuándo. La caja chica del cierre de ese día lo suma o lo resta sola (**+ Vino de la caja fuerte** / **− Volvió a la caja fuerte**): **no lo cargues también** como ingreso de dinero ni como gasto. Los gastos que pagues con esa plata se cargan como siempre, con \"sale de caja chica\". Solo pesos, y no se puede pasar más de lo que figura en la caja fuerte.",
          "Pasar plata a la caja chica",
        ),
      ]),
    ],
  },
  {
    id: "faltas",
    titulo: "Faltas y horas",
    ver: { s: ["faltas"] },
    bloques: [
      L([
        "Una tarjeta por persona con su saldo acumulado (verde = a favor, rojo = debe) y lo del mes.",
        "**+ Registrar…:** empleado, fecha, tipo, motivo, horario, certificado y cómo afecta las horas (Debe · A favor · No afecta). Se puede adjuntar el certificado.",
        "Cada uno tiene un **Saldo inicial**. Al recuperar, se carga \"Recuperó horas → A favor\".",
        "Abajo: **Empleados** (agregar, dar de baja, reactivar).",
      ]),
    ],
  },
  {
    id: "vacaciones",
    titulo: "Vacaciones",
    ver: { s: ["vacaciones"] },
    bloques: [
      L([
        "Calendario del año: una fila por persona (verde = aprobadas, amarillo = pendientes).",
        "**Días por persona:** cuántos le corresponden, aprobados, pendientes y cuántos le quedan.",
        "**+ Cargar vacaciones:** persona, desde, hasta y año al que se imputan. Queda **Pendiente de aprobación**; si se superpone con otra persona, avisa.",
        solo("Vos aprobás las vacaciones pendientes (también aparecen en el Dashboard).", ADMIN),
      ]),
    ],
  },
  {
    id: "empleados",
    titulo: "Empleados y novedades de sueldo",
    ver: { s: ["empleados"] },
    bloques: [
      P("En **Equipo → Empleados** se cargan las novedades de sueldo de cada mes y sale armado el mensaje de WhatsApp para la contadora. Están los de **Marrudi SRL** y las **ECP** (casas particulares). Los sueldos los sigue calculando la contadora; acá queda lo que se le pasó, mes a mes."),
      S("Fin de mes: pasar las novedades", [
        N([
          "Entrá a **Novedades del mes** (abre en el mes actual; con las flechas cambiás de mes).",
          "Por persona cargá lo que te pasó Yura: **comisiones** (Yura), **horas y valor hora** (ECP), **aumento al básico %**, **bono**, y las tildes **Más aguinaldo**, **Restar presentismo** o **\"Mañana te paso bien\"** si todavía no tenés el dato.",
          "Si en la app hay **vacaciones aprobadas o faltas** de ese mes, aparecen en la tarjeta y ya vienen escritas en \"Otras novedades\". Revisalas y corregí lo que haga falta.",
          "Tocá **Guardar novedades**. Abajo aparece el **mensaje para la contadora**: tocá **Copiar mensaje** y pegalo en WhatsApp.",
        ]),
        A("Quien no tiene nada sale como **\"Sin novedades\"**. Podés corregir y volver a guardar las veces que haga falta; el mensaje se rearma solo.", "Tip"),
        L([
          "**Monto fijo en mano** (Karla, Margarita): con la tilde **Informar el monto** sale \"A cobrar en mano $…\"; sin la tilde, solo las novedades.",
          "El monto que guardás en el mes actual queda como el vigente de la ficha y se precarga el mes siguiente.",
          "Junio y diciembre vienen con **Más aguinaldo** tildado.",
        ]),
      ]),
      S("Altas y bajas", [
        L([
          "En **Personal** está la ficha de cada persona: empleador, cómo cobra (convenio, monto en mano, básico + comisiones o por hora), monto vigente, ingreso, baja y los comprobantes de **ARCA**.",
          "**Alta:** **+ Agregar persona** con su fecha de ingreso. Ese mes el mensaje avisa \"Ingresó el …\". Después, en su ficha → **Documentos de ARCA** → **Alta de ARCA**, subí el comprobante (PDF o foto).",
          "**Baja:** tocá la persona → **Dar de baja** → poné el **último día de trabajo** y, si ya lo tenés, el comprobante de **baja de ARCA** (si no, lo subís después en Documentos de ARCA). Ese mes el mensaje a la contadora avisa la baja y desde el mes siguiente deja de aparecer en Novedades, Faltas y Vacaciones (su historial queda). Las personas de baja quedan abajo, en **Dados de baja**.",
          "Si cargaste una baja por error, en su ficha tocá **Deshacer la baja**.",
          "Las personas activas están ordenadas por **antigüedad** (la que hace más que trabaja, primero). Cada tarjeta dice hace cuánto trabaja (\"Trabaja hace 3 años y 10 meses\"), calculado con la fecha de ingreso; si falta la fecha, cargala en su ficha.",
          "**Período de prueba:** los primeros 6 meses desde el ingreso figura **En período de prueba hasta el …**; cumplidos los 6 meses pasa solo a **Tiempo indeterminado**.",
          "En cada tarjeta se ve si falta subir el alta o la baja de ARCA (\"ARCA: alta falta\"). Tocá **Ver alta** / **Ver baja** para abrir el comprobante; con **Reemplazar** subís uno nuevo.",
          "Las ECP no aparecen en Faltas ni en Vacaciones; los de Marrudi sí.",
        ]),
      ]),
      S("Evolución", [
        P("Tabla con lo que se pasó cada mes por persona: total a cobrar o monto en mano, comisiones, aumentos, bonos, aguinaldo y notas, con la variación (▲/▼ %) contra el mes anterior. Tocá un mes para abrirlo."),
      ]),
      A("Esta pestaña tiene sueldos: viene habilitada solo para Joel. Se le puede habilitar a otra persona desde Configuración → permisos.", "Privado", "ambar", ADMIN),
    ],
  },
  {
    id: "equivalencias",
    titulo: "Equivalencias e Integración Wix",
    ver: { s: ["wix"] },
    bloques: [
      L([
        "**Equivalencias Wix:** qué productos de Stock Melania descuenta cada SKU de Wix (incluye packs y combos). Cada producto o combo nuevo necesita su SKU en Wix y su equivalencia; si no, la venta cae en **Sin descontar**.",
        solo("**Producto nuevo con el mismo SKU en Wix y en Melania:** no hace falta crear la equivalencia. En Integración Wix tocá **Mapear catálogo de Wix**: la crea sola (1 a 1) y publica el stock en el momento. Los packs, combos y SKU que no coinciden se siguen armando a mano en Equivalencias.", ADMIN),
        "**Pedidos que esperaban la equivalencia:** si entró una venta antes de cargar (o reactivar) la equivalencia, al guardarla el pedido se reserva solo y sale de **A revisar**; el mensaje dice cuántos pedidos se acomodaron. Los que ya salieron (despachados o retirados) no se tocan.",
        "**Venta de un producto que en Wix no tenía SKU:** cargale el SKU al producto en Wix y tocá **Mapear catálogo de Wix**. El sistema reconoce el producto en los pedidos que ya entraron, les completa el SKU y los reserva solos.",
        "**Publicar stock en Wix:** marca qué SKU reciben el stock de Melania; los internos \"MAYORISTA\" no lo reciben. Si se lo sacás a un SKU que ya tenía stock en la web (por ejemplo una publicación vieja de una campaña), el sistema le manda **0** a Wix una vez y después no lo toca más.",
        solo("**Cupo web de lanzamiento** (en Integración Wix): para que la web muestre como máximo una cantidad de un producto, solo en un SKU (por ejemplo, 4.000 pares de Monodosis 1 y 2 en la landing \"MEL-MONOD-1-2\"), aunque en el Depósito entre mucho más para la preventa. Escribís el SKU de Wix y el cupo en unidades del producto, y tocás **Crear cupo**. Hacelo **antes** de cargar el ingreso. Mientras el cupo esté activo, los demás SKU con ese producto (combos, kits, packs) quedan en 0 en la web. Cada venta de la web lo va bajando (si se cancela o reembolsa, vuelve) y la tarjeta muestra el cupo, lo vendido, lo que queda y lo que muestra Wix. **Cambiar cupo** sube o baja la cantidad (ej. 1 para una compra de prueba, después 4.000). **Quitar cupo** vuelve a publicar todo el disponible, también en combos. La preventa se entrega desde el Depósito como siempre.", ADMIN),
        "**Integración Wix:** conexión, **Estado de la conexión con Wix** (en verde, amarillo o rojo: la sincronización cada 5 min, el stock pendiente de mandar a la web, el control web contra sistema y los errores), opciones (publicar el disponible, activar seguimiento), **Publicar todo el disponible**, **Conciliar stock con Wix** y últimos eventos. Si algo está en rojo, el Dashboard muestra una franja roja a administradores y encargadas.",
      ]),
    ],
  },
  {
    id: "admin",
    titulo: "Otras pestañas de administración",
    ver: { s: ["compras", "costos", "precios", "configuracion"] },
    bloques: [
      L([
        solo("**Órdenes de compra:** pedidos a proveedores y recepción de la mercadería.", { s: ["compras"] }),
        solo("**PDF de la orden para el proveedor:** abrí la orden y en **PDF para el proveedor** tocá **Descargar PDF** para adjuntarlo en el email (en el celular se abre el menú para compartirlo). Lleva el proveedor, la fecha, la entrega estimada y los ítems con sus cantidades. Podés tildar **Incluir precios** y completar **Entregar en** con la dirección que corresponda a ese pedido (granel, envases, etc.; las que ya usaste en ese equipo quedan para elegirlas con un toque) y escribir **observaciones**; con **Copiar las notas de la orden** las traés y las corregís antes de descargar. Lo que escribas ahí sale solo en el PDF: no cambia la orden. Nunca salen lo recibido, los pagos, los cheques ni los fletes.", { s: ["compras"] }),
        solo("**Costos** e **Historial de precios**.", { s: ["costos", "precios"] }),
        solo("**Costos sin IVA:** como Marrudi SRL es Responsable Inscripto, el IVA de las compras es crédito fiscal y no es costo. Los costos se guardan **sin IVA** (debajo se ve lo que se paga con IVA) y el precio de venta **con IVA** (debajo, sin IVA). La **ganancia** y el **margen** se calculan sin IVA: precio sin IVA − costo. Al cargar o editar un ítem: elegí el **IVA que factura el proveedor** (21%, 10,5% o sin IVA si da Factura C o no lo discrimina) y marcá si los montos que tipeás son **sin IVA** o **con IVA incluido**; si son con IVA se pasan a neto solos al guardar. Los montos que ya están cargados se ven sin IVA: si los editás, elegí *sin IVA*. Hasta el 19/12/2026 todo se cargaba con IVA y ese día se pasó a neto (dividido 1,21). En **Eventos** el margen de lo vendido en promo también es sin IVA.", { s: ["costos"] }),
        solo("**Costos, combos:** un ítem puede ser la **suma de otros ítems del mismo mes** (por ejemplo, *Combo de Perm1 y Setting 2 10ml* = *Perm1 10ml* + *Setting 2 10ml*). En **Ver componentes / editar** abrí **¿Es un combo?**, elegí los ítems y la cantidad de cada uno y guardá. Desde ahí el costo del combo **se calcula solo** y se actualiza cada vez que se guarda uno de sus ítems: no se carga a mano. En la tabla dice *Combo: …* debajo del nombre; si falta alguno de sus ítems en ese mes, sale un aviso en rojo. Al copiar el mes, el combo sigue siendo combo.", { s: ["costos"] }),
        solo("**Costos:** arriba de la tabla hay un buscador: escribí parte del nombre o del proveedor (por ejemplo \"lash botox\" o \"one pack\") y tocá **Buscar**. Al cambiar de mes se mantiene la búsqueda; **Ver todos** la borra.", { s: ["costos"] }),
        solo("**Costos, filtros:** debajo del buscador están **Todos**, **▲ Subieron** (ordenados de lo que más subió a lo que menos, comparando el costo contra el mes anterior), **▼ Bajaron** (de lo que más bajó a lo que menos), **Sin cambios**, **Nuevos este mes** (no estaban el mes anterior) y **Menor margen primero**. Cada uno dice cuántos hay. Las tarjetas **Subieron de costo** y **Bajaron de costo** de arriba también abren ese filtro. Se puede combinar con el buscador y se mantiene al cambiar de mes.", { s: ["costos"] }),
        solo("**Costos, última suba del precio:** debajo del precio de venta (cuando viene de la lista de precios) dice la **fecha de la última suba** y cuánto subió, y en rojo **cuánto subió el costo desde entonces**. Sirve para ver rápido si el costo viene subiendo y hace rato que no se actualiza el precio de lista, antes de que se coma el margen.", { s: ["costos"] }),
        solo("**Precios y Wix:** los precios se cambian en **Wix**. Todos los días a la mañana la app lee los precios publicados y, si alguno cambió, lo anota en el **Historial de cambios** como \"Wix (automático)\", con cuánto subió y el nuevo precio mayorista. Para que se vea al momento, tocá **Traer precios de Wix ahora**. En cada cambio, **editar nota** sirve para anotar quién lo hizo o corregir la fecha si se cambió el día anterior. **Tarjetas de arriba:** tocá **Subió el costo desde su última suba** para ver qué productos son y de qué costo a qué costo pasaron (primero los que más subieron); **Sin subir hace 4 meses o más** y **Productos con precio** filtran la lista, y **Última actualización** muestra los cambios de ese día. Para encontrar un producto, escribí parte del nombre en el buscador (por ejemplo \"serum\" o \"glue\"; sin importar acentos ni mayúsculas) y tocá **Filtrar**.", { s: ["precios"] }),
        solo("**Configuración:** usuarios, PIN, permisos (qué pestañas ve cada uno), y ubicación fija. Lo que habilites acá aparece solo en el manual de esa persona.", { s: ["configuracion"] }),
        solo("**Cumpleaños:** en cada usuario se carga la fecha de cumpleaños (🎂 Cumpleaños, al lado de Activo) y se guarda con **Guardar cambios**. Ese día, a todo el equipo le aparece arriba de todas las pantallas **¡Feliz cumple, nombre!** 🎂🎉. Solo cuenta para usuarios activos.", { s: ["configuracion"] }),
        solo("**Rol Observador:** usuario de solo lectura (por ejemplo, para un asesor). Ve las pestañas que le tildes y descarga los reportes, pero el sistema le rechaza cualquier carga, aprobación o cambio. Por defecto no ve Empleados y sueldos, Faltas, Vacaciones ni Cierre de caja: si hace falta, se le tilda la pestaña.", { s: ["configuracion"] }),
      ]),
    ],
  },
  {
    id: "tipos",
    titulo: "Los tipos de movimiento",
    ver: { s: ["movimientos"] },
    bloques: [
      T(["Tipo", "Para qué se usa", "Queda como"], [
        ["**Transferencia**", "Cambiar mercadería de lugar. Sigue siendo de Melania.", "Depósito → Store"],
        ["**Venta**", "Venta a cliente final. Las de Wix se cargan solas.", "Store → Venta"],
        ["**Venta mayorista**", "Venta a revendedores. Las de Wix con etiqueta mayorista se cargan solas.", "Depósito → Venta mayorista"],
        ["**Regalo**", "Entrega sin cargo como obsequio.", "Store → Regalo"],
        ["**Muestra**", "Para que alguien lo pruebe o para promoción.", "Depósito → Muestra"],
        ["**Rotura**", "Producto roto o dañado.", "Store → Rotura"],
        ["**Vencimiento**", "Producto vencido que se descarta.", "Depósito → Vencimiento"],
        ["**Uso interno**", "Lo usa el equipo, no se vende.", "Store → Uso interno"],
        ["**A cuarentena**", "Apartar mercadería en duda.", "Depósito → Cuarentena"],
        ["**Liberación de cuarentena**", "Volver a la venta lo revisado.", "Cuarentena → Depósito"],
        ["**Envío a proveedor**", "Mandar a un laboratorio. Sigue siendo de Melania.", "Depósito → Oxapharma"],
        ["**Desarmado (kit o blister)**", "Lo genera el sistema al desarmar un kit o separar blisters.", "Blister → unidades"],
        ["**Otro**", "Cualquier otra salida (motivo obligatorio).", "Depósito → Otro"],
      ]),
      A("¿La mercadería sigue siendo de Melania? → **Transferencia** (o Envío a proveedor). ¿Se va? → **Venta, Venta mayorista, Regalo o Muestra**. ¿Se pierde o se usa? → **Rotura, Vencimiento o Uso interno**.", "Una regla simple"),
    ],
  },
  {
    id: "como-hago",
    titulo: "¿Cómo hago…?",
    bloques: [
      S("Vendo en el Store", [P("Con el **POS de Wix**, como siempre. Se descuenta solo del Store: **no cargarla** en Nuevo movimiento.")], { s: ["pedidos"] }),
      S("Subir mercadería del Depósito al Store", [P("Nuevo movimiento → **Transferencia** → destino Store → productos del Depósito → Confirmar. Si no se carga, en el Store no se ve para vender.")], { s: ["movimientos"] }),
      S("Armar y despachar un pedido de la web", [P("Pedidos Wix → Para armar → armar → **Marcar como procesado (armado)** → cuando sale, **Marcar como despachado** o **retirado**.")], { s: ["pedidos"] }),
      S("Un pedido dice \"Falta stock en Depósito (hay N en el Store)\"", [P("Nuevo movimiento → **Transferencia** del Store al Depósito con el N° de pedido → armar el pedido → marcar el aviso como revisado.")], { s: ["pedidos"] }),
      S("Cargar el seguimiento de Correo Argentino", [P("Al procesar el pedido, en el campo **N° de seguimiento**; o después, en el pedido → **Seguimiento → Cargar**.")], { s: ["pedidos"] }),
      S("Buscar un pedido viejo", [P("Pedidos Wix → **Todos** → buscador (N°, clienta o email) o fechas; o pasar de página con **Siguiente →**.")], { s: ["pedidos"] }),
      S("Un pedido mayorista", [P("Cargarlo en Wix con los productos normales y la etiqueta **mayorista**; se arma y procesa en Pedidos Wix.")], ENCARGADA),
      S("Una clienta pide reembolso", [P("Avisar a Yura, Mel o Joel.")], { r: ["OPERATOR"], s: ["pedidos"] }),
      S("Una clienta pide reembolso", [P("Devolver la plata en Wix y en Melania tocar **Reembolso** en el pedido, eligiendo si el producto vuelve o no. Si es del POS: **Volvió al Store** o **No volvió**.")], ENCARGADA),
      S("Algo figura Agotado en la web pero lo tenemos", [P("Falta cargarlo en Melania: Nuevo ingreso, o avisar a Yura para que ajuste. En minutos vuelve a estar a la venta.")], { s: ["stock"] }),
      S("Llegó mercadería", [P("**Nuevo ingreso** con todos los productos del remito, lote y vencimiento, y las fotos del remito y la factura.")], { s: ["ingresos"] }),
      S("Llegaron MONODOSIS 1 y 2 del laboratorio", [P("Nuevo ingreso → elegí *MONODOSIS 1 y 2* → en el recuadro amarillo poné lo que dice el remito en blisters → el sistema carga el doble en pares. Nunca cargues el número del remito directo en Cantidad.")], { s: ["ingresos"] }),
      S("Guardar una caja sin abrir", [P("Al cargar el ingreso tildá **Mantener caja cerrada**. Cuando se abra, tocá **Abrir caja** en Stock o en la ficha del lote.")], { s: ["ingresos"] }),
      S("Se terminaron las monodosis sueltas y hay que abrir una caja de blisters", [P("Stock → producto en blister → **Separar en unidades** → lote, ubicación y cantidad → Separar. Nunca cargarlas como ingreso.")], ENCARGADA),
      S("Se terminaron las monodosis sueltas y hay que abrir una caja de blisters", [P("Avisale a Yura para que lo cargue con **Separar en unidades**.")], { r: ["OPERATOR"], s: ["stock"] }),
      S("Un cliente compra algo que todavía no llegó", [P("Preventa → **+ Nueva preventa** con cliente, pedido, productos y lo que abonó. Cuando entre, se entrega desde el reparto del ingreso.")], { s: ["preventa"] }),
      S("Mandarle al cliente el comprobante de su preventa", [P("Preventa → abrí la preventa → si falta, **+ Registrar pago** → **📄 Descargar comprobante** y mandale el PDF.")], { s: ["preventa"] }),
      S("Se rompió o venció algo", [P("Nuevo movimiento → **Rotura** o **Vencimiento** desde donde estaba.")], { s: ["movimientos"] }),
      S("Me equivoqué al cargar", [P("No cargues nada \"al revés\": avisale a Yura, que lo revierte en Movimientos, y se carga de nuevo bien.")], { r: ["OPERATOR"] }),
      S("El sistema dice una cantidad y hay otra", [P("Avisale a Yura: puede ajustar desde Stock, o se hace un Conteo.")], { r: ["OPERATOR"] }),
      S("Saber cuánto había un día pasado", [P("Stock → **Stock al día** → elegí la fecha.")], { s: ["stock"] }),
      S("Contar solo la línea Melania", [P("Conteos → elegí la ubicación y marcá Producto terminado y Monodosis → contá con el buscador → Cerrar (lo demás queda sin contar).")], { s: ["conteos"] }),
      S("Un producto no tiene lote", [P("Lotes → **Asignar lote a stock existente**.")], ENCARGADA),
      S("Cerrar la caja del día", [P("**Cierre de caja** → el día → pagos, gastos, operativo y tareas → **Enviar cierre**.")], { s: ["caja"] }),
    ],
  },
  {
    id: "avisos",
    titulo: "Avisos del Dashboard",
    bloques: [
      T(["Aviso", "Qué significa y qué hacer"], [
        { c: ["**Pedidos pagados hace más de 3 días hábiles**", "Hay pedidos web reservados sin armar. Armarlos y marcarlos como procesados."], ver: { s: ["pedidos"] } },
        { c: ["**Pedidos a revisar**", "Abrir el pedido y leer el motivo: reembolso, sin equivalencia, falta de stock (si dice \"hay N en el Store\", transferirlo al Depósito), marcado procesado en Wix o editado después de salir. Una vez resuelto, Yura, Mel o Joel escriben qué se hizo y tocan **Marcar como revisado**. Los cursos y turnos (servicios o productos digitales de Wix) no entran como pedidos: no llevan equivalencia."], ver: { s: ["pedidos"] } },
        { c: ["**Ventas sin descontar**", "Resolver en Pedidos Wix → Sin descontar."], ver: { s: ["pedidos"] } },
        ["**Integración con Wix desconectada**", "Mientras tanto, las ventas se cargan a mano como antes."],
        { c: ["**Hay stock para N preventas**", "Entró mercadería de algo prevendido: entrar a Preventa y entregar."], ver: { s: ["preventa"] } },
        ["**Conteos para revisar / lotes por vencer / bajo mínimo**", "Revisar el conteo, usar primero lo que vence y reponer lo que está bajo mínimo. Si dice *(+ N blister x4 sin separar)*, no hace falta comprar: hay que separar blisters."],
        { c: ["**Cierre de caja enviado**", "Yura envió el cierre del día: abrirlo para verlo."], ver: { r: ["ADMIN"], s: ["caja"] } },
        { c: ["**Caja fuerte esperando aprobación**", "Hay un retiro o ingreso para aprobar."], ver: { r: ["ADMIN"], s: ["caja"] } },
        { c: ["**Vacaciones para aprobar**", "Hay pedidos de vacaciones pendientes."], ver: { r: ["ADMIN"], s: ["vacaciones"] } },
      ]),
    ],
  },
  {
    id: "permisos",
    titulo: "Lo que podés hacer vos",
    bloques: [{ tipo: "permisos" }],
  },
];
