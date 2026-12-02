import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"

export async function registrarActividad({
  accion,
  modulo,
  entidad,
  detalle,
  negocioId,
}: {
  accion: "Crear" | "Editar" | "Eliminar"
  modulo: string
  entidad: string
  detalle?: string
  negocioId?: string | null
}) {
  try {
    const session = await auth()
    await prisma.registroActividad.create({
      data: {
        usuarioNombre: session?.user?.name ?? "Sistema",
        usuarioEmail: session?.user?.email ?? "",
        usuarioRol: session?.user?.rol ?? "",
        negocioId: negocioId ?? session?.user?.negocioId ?? null,
        accion,
        modulo,
        entidad,
        detalle: detalle ?? null,
      },
    })
  } catch (error) {
    console.error("Error al registrar actividad:", error)
  }
}