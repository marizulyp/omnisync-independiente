import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { NextResponse } from "next/server"
import type { Rol } from "@/generated/prisma/client"

export interface ContextoSeguro {
  userId: string
  email: string
  nombre: string
  rol: Rol
  negocioId: string
  negocioNombre: string
  tipoNegocio: string
  modulosActivos: string[]
}

/**
 * Obtiene y valida la sesión activa directamente contra PostgreSQL.
 * Devuelve null si no hay sesión, el usuario fue desactivado o su negocio no existe.
 */
export async function obtenerContextoSeguro(): Promise<ContextoSeguro | null> {
  const session = await auth()
  const userId = session?.user?.id
  if (!userId) return null

  const usuario = await prisma.usuario.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      nombre: true,
      rol: true,
      activo: true,
      negocioId: true,
      negocio: {
        select: {
          nombre: true,
          tipoNegocio: true,
          modulosActivos: true,
        },
      },
    },
  })

  if (!usuario || !usuario.activo || !usuario.negocio) return null

  return {
    userId: usuario.id,
    email: usuario.email,
    nombre: usuario.nombre,
    rol: usuario.rol,
    negocioId: usuario.negocioId,
    negocioNombre: usuario.negocio.nombre,
    tipoNegocio: usuario.negocio.tipoNegocio,
    modulosActivos: usuario.negocio.modulosActivos,
  }
}

/**
 * Guardián para Route Handlers (/api/*).
 * Devuelve el contexto validado o una respuesta JSON 401/403 lista para retornar.
 */
export async function requerirContextoApi(opciones?: {
  modulo?: string
}): Promise<
  | { ok: true; ctx: ContextoSeguro }
  | { ok: false; response: NextResponse }
> {
  const ctx = await obtenerContextoSeguro()
  if (!ctx) {
    return {
      ok: false,
      response: NextResponse.json({ error: "No autorizado" }, { status: 401 }),
    }
  }

  if (opciones?.modulo && !ctx.modulosActivos.includes(opciones.modulo)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Módulo no habilitado para tu negocio" },
        { status: 403 }
      ),
    }
  }

  return { ok: true, ctx }
}

/**
 * Neutraliza valores que comienzan con =, +, -, @, tab o salto de línea
 * para evitar Formula Injection al exportar archivos Excel/CSV.
 */
export function sanitizarCeldaExcel(valor: unknown): string | number {
  if (typeof valor === "number") return valor
  const texto = String(valor ?? "")
  if (/^[=+\-@\t\r]/.test(texto)) {
    return `'${texto}`
  }
  return texto
}