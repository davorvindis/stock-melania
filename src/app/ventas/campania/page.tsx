import { redirect } from "next/navigation";

// la pestaña se llamaba así hasta que pasó a "Eventos especiales"
export default function CampaniaVieja() {
  redirect("/ventas/eventos");
}
