import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requerirContextoApi } from "@/lib/auth-guard"
import { registrarActividad } from "@/lib/auditoria"
import { puedeEliminarAdjunto, tienePermiso } from "@/lib/permisos"
import { descargarAdjunto, eliminarAdjuntoStorage, rutaAdjunto } from "@/lib/storage"

const TIPOS_SERVIBLES = ["image/jpeg", "image/jpg", "image/png", "application/pdf"]

function contentDisposition(nombre: string) {
  const ascii = nombre.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "")
  return `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nombre)}`
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await requerirContextoApi()
  if (!authResult.ok) return authResult.response
  const { rol, negocioId } = authResult.ctx

  if (!tienePermiso(rol, "fichas", "ver")) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }

  const { id } = await params
  const adjunto = await prisma.adjunto.findFirst({
    where: { id, ficha: { negocioId } },
  })
  if (!adjunto) return NextResponse.json({ error: "No encontrado" }, { status: 404 })

  const ruta = rutaAdjunto(negocioId, adjunto.fichaId, adjunto.id, adjunto.extension)
  const buffer = await descargarAdjunto(ruta)
  if (!buffer) {
    return NextResponse.json({ error: "Archivo no encontrado en almacenamiento" }, { status: 404 })
  }

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": TIPOS_SERVIBLES.includes(adjunto.tipo)
        ? adjunto.tipo
        : "application/octet-stream",
      "Content-Disposition": contentDisposition(adjunto.nombre),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  })
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await requerirContextoApi()
  if (!authResult.ok) return authResult.response
  const { rol, negocioId } = authResult.ctx

  if (!puedeEliminarAdjunto(rol)) {
    return NextResponse.json(
      { error: "No tienes permiso para eliminar documentos" },
      { status: 403 }
    )
  }

  const { id } = await params
  const adjunto = await prisma.adjunto.findFirst({
    where: { id, ficha: { negocioId } },
    include: { ficha: { select: { nombre: true } } },
  })
  if (!adjunto) return NextResponse.json({ error: "No encontrado" }, { status: 404 })

  const ruta = rutaAdjunto(negocioId, adjunto.fichaId, adjunto.id, adjunto.extension)
  try {
    await eliminarAdjuntoStorage(ruta)
  } catch {
    /* si ya no existe en Storage, continuamos limpiando el registro en BD */
  }

  await prisma.adjunto.delete({ where: { id: adjunto.id } })

  await registrarActividad({
    accion: "Eliminar",
    modulo: "Adjuntos",
    entidad: adjunto.ficha.nombre,
    detalle: `Archivo: ${adjunto.nombre}`,
  })

  return NextResponse.json({ ok: true })
}