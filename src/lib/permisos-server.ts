import { redirect } from "next/navigation"
import { obtenerContextoSeguro } from "@/lib/auth-guard"
import { tienePermiso, type Accion, type Modulo } from "@/lib/permisos"

function construirSesionCompatible(
  ctx: NonNullable<Awaited<ReturnType<typeof obtenerContextoSeguro>>>
) {
  return {
    ctx,
    user: {
      id: ctx.userId,
      email: ctx.email,
      name: ctx.nombre,
      rol: ctx.rol,
      negocioId: ctx.negocioId,
      tipoNegocio: ctx.tipoNegocio,
      modulosActivos: ctx.modulosActivos,
    },
  }
}

// Para server actions: corta la ejecución si no hay sesión activa en BD o falta permiso
export async function requirePermiso<M extends Modulo>(modulo: M, accion: Accion<M>) {
  const ctx = await obtenerContextoSeguro()
  if (!ctx || !tienePermiso(ctx.rol, modulo, accion)) {
    throw new Error("No autorizado")
  }
  return construirSesionCompatible(ctx)
}

// Para páginas del dashboard: redirige al login o muestra acceso denegado
export async function requirePermisoPagina<M extends Modulo>(modulo: M, accion: Accion<M>) {
  const ctx = await obtenerContextoSeguro()
  if (!ctx) redirect("/login")
  if (!tienePermiso(ctx.rol, modulo, accion)) redirect("/?toast=denied")
  return construirSesionCompatible(ctx)
}

// Para páginas sin módulo específico en PERMISOS (ej. configuración o empleados)
export async function requireContextoPagina() {
  const ctx = await obtenerContextoSeguro()
  if (!ctx) redirect("/login")
  return ctx
}

// Para componentes de servidor que solo necesitan saber el rol actual
export async function rolActual() {
  const ctx = await obtenerContextoSeguro()
  return ctx?.rol ?? null
}