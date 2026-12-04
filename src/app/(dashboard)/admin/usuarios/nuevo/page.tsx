import { requirePermisoPagina } from "@/lib/permisos-server"
import { NuevoUsuarioForm } from "./NuevoUsuarioForm"

export default async function NuevoUsuarioPage() {
  const { ctx } = await requirePermisoPagina("usuarios", "editar")

  return <NuevoUsuarioForm tipoNegocio={ctx.tipoNegocio || "veterinaria"} />
}