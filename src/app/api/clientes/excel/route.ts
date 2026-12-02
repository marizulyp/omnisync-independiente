import { NextResponse } from "next/server"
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

export async function GET() {
  const authResult = await requerirContextoApi()
  if (!authResult.ok) return authResult.response
  const { rol, negocioId, negocioNombre } = authResult.ctx

  if (!tienePermiso(rol, "clientes", "ver")) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }

  const clientes = await prisma.cliente.findMany({
    where: { negocioId },
    orderBy: { nombre: "asc" },
    include: {
      _count: { select: { fichas: true } },
      fichas: {
        where: { negocioId },
        select: { nombre: true, tipo: true },
        orderBy: { nombre: "asc" },
      },
    },
  })

  const ESPECIE_LABEL: Record<string, string> = {
    perro: "Perro",
    gato: "Gato",
    ave: "Ave",
    conejo: "Conejo",
    reptil: "Reptil",
    otro: "Otro",
  }

  const filas = clientes.map((c) => ({
    Nombre: sanitizarCeldaExcel(c.nombre),
    Identificación: sanitizarCeldaExcel(c.identificacion ?? ""),
    Teléfono: sanitizarCeldaExcel(c.telefono ?? ""),
    Email: sanitizarCeldaExcel(c.email ?? ""),
    Dirección: sanitizarCeldaExcel(c.direccion ?? ""),
    "N° pacientes": c._count.fichas,
    Pacientes: sanitizarCeldaExcel(
      c.fichas
        .map((f) => `${f.nombre} (${ESPECIE_LABEL[f.tipo] ?? f.tipo})`)
        .join(", ")
    ),
    "Registrado el": c.creadoEn
      ? c.creadoEn.toLocaleDateString("es-CO", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        })
      : "",
  }))

  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.json_to_sheet(filas)
  ws["!cols"] = [
    { wch: 28 }, { wch: 16 }, { wch: 14 }, { wch: 28 },
    { wch: 30 }, { wch: 12 }, { wch: 40 }, { wch: 14 },
  ]
  XLSX.utils.book_append_sheet(wb, ws, "Clientes")

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" })
  const ahora = new Date()
  const ddmmaaaa = `${String(ahora.getDate()).padStart(2, "0")}${String(ahora.getMonth() + 1).padStart(2, "0")}${ahora.getFullYear()}`
  const hhmm = `${String(ahora.getHours()).padStart(2, "0")}${String(ahora.getMinutes()).padStart(2, "0")}`
  const nombreArchivo = `Clientes_${slugArchivo(negocioNombre)}_${ddmmaaaa}_${hhmm}.xlsx`

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
    },
  })
}