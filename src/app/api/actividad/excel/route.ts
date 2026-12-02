import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requerirContextoApi, sanitizarCeldaExcel } from "@/lib/auth-guard"
import { tienePermiso } from "@/lib/permisos"
import * as XLSX from "xlsx"
import { CLINICA_ARCHIVO } from "@/config/clinica"

function slugArchivo(nombre: string) {
  return (
    nombre
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || CLINICA_ARCHIVO
  )
}

export async function GET(req: NextRequest) {
  const authResult = await requerirContextoApi()
  if (!authResult.ok) return authResult.response
  const { rol, negocioId, negocioNombre } = authResult.ctx

  if (!tienePermiso(rol, "actividad", "ver")) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }

  const { searchParams } = req.nextUrl
  const modulo = (searchParams.get("modulo") ?? "").slice(0, 60)
  const accion = (searchParams.get("accion") ?? "").slice(0, 40)
  const q = (searchParams.get("q") ?? "").slice(0, 80)
  const desde = searchParams.get("desde") ?? ""
  const hasta = searchParams.get("hasta") ?? ""
  const usuario = (searchParams.get("usuario") ?? "").slice(0, 160)

  const desdeDate = /^\d{4}-\d{2}-\d{2}$/.test(desde) ? new Date(`${desde}T00:00:00`) : undefined
  const hastaDate = /^\d{4}-\d{2}-\d{2}$/.test(hasta) ? new Date(`${hasta}T23:59:59.999`) : undefined

  const registros = await prisma.registroActividad.findMany({
    where: {
      negocioId,
      ...(modulo ? { modulo } : {}),
      ...(accion ? { accion } : {}),
      ...(usuario ? { usuarioEmail: usuario } : {}),
      ...(q
        ? {
            OR: [
              { usuarioNombre: { contains: q, mode: "insensitive" } },
              { entidad: { contains: q, mode: "insensitive" } },
              { detalle: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(desdeDate || hastaDate
        ? {
            fecha: {
              ...(desdeDate ? { gte: desdeDate } : {}),
              ...(hastaDate ? { lte: hastaDate } : {}),
            },
          }
        : {}),
    },
    orderBy: { fecha: "desc" },
  })

  const ROL_LABEL: Record<string, string> = {
    admin: "Admin",
    especialista: "Especialista",
    recepcionista: "Recepcionista",
    asistente: "Asistente",
  }

  const filas = registros.map((r) => ({
    Fecha: r.fecha.toLocaleDateString("es-CO", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }),
    Hora: r.fecha.toLocaleTimeString("es-CO", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
    Usuario: sanitizarCeldaExcel(r.usuarioNombre),
    Email: sanitizarCeldaExcel(r.usuarioEmail),
    Perfil: sanitizarCeldaExcel(ROL_LABEL[r.usuarioRol] ?? r.usuarioRol),
    Acción: sanitizarCeldaExcel(r.accion),
    Módulo: sanitizarCeldaExcel(r.modulo),
    "Registro afectado": sanitizarCeldaExcel(r.entidad),
    Detalle: sanitizarCeldaExcel(r.detalle ?? ""),
  }))

  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.json_to_sheet(filas)
  ws["!cols"] = [
    { wch: 12 }, { wch: 10 }, { wch: 22 }, { wch: 28 }, { wch: 14 },
    { wch: 10 }, { wch: 16 }, { wch: 28 }, { wch: 40 },
  ]
  XLSX.utils.book_append_sheet(wb, ws, "Actividad")

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" })
  const ahora = new Date()
  const ddmmaaaa = `${String(ahora.getDate()).padStart(2, "0")}${String(ahora.getMonth() + 1).padStart(2, "0")}${ahora.getFullYear()}`
  const hhmm = `${String(ahora.getHours()).padStart(2, "0")}${String(ahora.getMinutes()).padStart(2, "0")}`
  const nombreArchivo = `Actividad_${slugArchivo(negocioNombre)}_${ddmmaaaa}_${hhmm}.xlsx`

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
    },
  })
}