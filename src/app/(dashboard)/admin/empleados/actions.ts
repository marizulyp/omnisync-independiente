"use server"

import { prisma } from "@/lib/prisma"
import { requirePermiso } from "@/lib/permisos-server"
import { registrarActividad } from "@/lib/auditoria"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"

export type ActionState = { error?: string }

export async function guardarEmpleado(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  let negocioId: string
  try {
    const { ctx } = await requirePermiso("usuarios", "editar")
    negocioId = ctx.negocioId
  } catch {
    return { error: "No autorizado" }
  }

  const usuarioId = (formData.get("usuarioId") as string)?.trim()
  if (!usuarioId) return { error: "Usuario inválido" }

  // Aislamiento multi-tenant: verificar que el usuario pertenezca al mismo negocio
  const usuario = await prisma.usuario.findFirst({
    where: { id: usuarioId, negocioId },
    select: { id: true, nombre: true },
  })
  if (!usuario) return { error: "Empleado no encontrado en tu negocio" }

  const diasLaborales = Array.from(
    new Set(
      formData
        .getAll("diasLaborales")
        .filter((d): d is string => typeof d === "string" && d.trim().length > 0)
        .map((d) => d.trim().slice(0, 20))
    )
  ).slice(0, 7)

  const data = {
    cargo: (formData.get("cargo") as string)?.trim().slice(0, 100) || null,
    telefono: (formData.get("telefono") as string)?.trim().slice(0, 30) || null,
    direccion: (formData.get("direccion") as string)?.trim().slice(0, 200) || null,
    horaEntrada: (formData.get("horaEntrada") as string)?.trim().slice(0, 10) || null,
    horaSalida: (formData.get("horaSalida") as string)?.trim().slice(0, 10) || null,
    diasLaborales,
  }

  try {
    await prisma.empleado.upsert({
      where: { usuarioId: usuario.id },
      create: { usuarioId: usuario.id, ...data },
      update: data,
    })
  } catch (error) {
    console.error("Error guardarEmpleado:", error)
    return { error: "Error al guardar el perfil del empleado" }
  }

  await registrarActividad({
    accion: "Editar",
    modulo: "Empleados",
    entidad: usuario.nombre,
    detalle: data.cargo ? `Cargo: ${data.cargo}` : undefined,
    negocioId,
  })

  revalidatePath("/admin/empleados")
  redirect("/admin/empleados")
}