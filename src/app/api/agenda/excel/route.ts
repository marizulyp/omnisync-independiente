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

function hoyISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

function lunesDeSemana(iso: string) {
  const d = new Date(`${iso}T12:00:00`)
  const dow = d.getDay()
  const back = dow === 0 ? 6 : dow - 1
  d.setDate(d.getDate() - back)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

function sumarDias(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

export async function GET(req: NextRequest) {
  const authResult = await requerirContextoApi()
  if (!authResult.ok) return authResult.response
  const { rol, negocioId, negocioNombre } = authResult.ctx

  if (!tienePermiso(rol, "agenda", "ver")) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }

  const { searchParams } = req.nextUrl
  const fechaParam = searchParams.get("fecha") ?? ""
  const vista = searchParams.get("vista") === "dia" ? "dia" : "semana"
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(fechaParam) ? fechaParam : hoyISO()

  let inicio: Date
  let fin: Date

  if (vista === "dia") {
    inicio = new Date(`${fecha}T00:00:00`)
    fin = new Date(`${fecha}T23:59:59.999`)
  } else {
    const lunes = lunesDeSemana(fecha)
    const domingo = sumarDias(lunes, 6)
    inicio = new Date(`${lunes}T00:00:00`)
    fin = new Date(`${domingo}T23:59:59.999`)
  }

  const citas = await prisma.cita.findMany({
    where: {
      negocioId,
      fecha: { gte: inicio, lte: fin },
    },
    orderBy: { fecha: "asc" },
    include: {
      ficha: { include: { cliente: { select: { nombre: true, telefono: true } } } },
      especialista: { select: { nombre: true } },
    },
  })

  const ESTADO_LABEL: Record<string, string> = {
    pendiente: "Pendiente",
    confirmada: "Confirmada",
    cancelada: "Cancelada",
    atendida: "Atendida",
  }
  const TIPO_LABEL: Record<string, string> = {
    consulta: "Consulta",
    cirugia: "Cirugía",
    vacunacion: "Vacunación",
    control: "Control",
  }

  const filas = citas.map((c) => ({
    Fecha: c.fecha.toLocaleDateString("es-CO", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }),
    Hora: c.fecha.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" }),
    Paciente: sanitizarCeldaExcel(c.ficha?.nombre ?? "—"),
    Dueño: sanitizarCeldaExcel(c.ficha?.cliente?.nombre ?? "—"),
    Teléfono: sanitizarCeldaExcel(c.ficha?.cliente?.telefono ?? ""),
    Tipo: sanitizarCeldaExcel(TIPO_LABEL[c.tipo] ?? c.tipo),
    Estado: sanitizarCeldaExcel(ESTADO_LABEL[c.estado] ?? c.estado),
    Profesional: sanitizarCeldaExcel(c.especialista?.nombre ?? "Sin asignar"),
    Motivo: sanitizarCeldaExcel(c.motivo ?? ""),
    Notas: sanitizarCeldaExcel(c.notas ?? ""),
  }))

  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.json_to_sheet(filas)
  ws["!cols"] = [
    { wch: 12 }, { wch: 8 }, { wch: 20 }, { wch: 25 }, { wch: 14 },
    { wch: 14 }, { wch: 13 }, { wch: 25 }, { wch: 30 }, { wch: 30 },
  ]
  XLSX.utils.book_append_sheet(wb, ws, `Citas ${vista === "dia" ? "día" : "semana"}`)

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" })
  const fmt = (iso: string) => iso.split("-").reverse().join("")
  const ahora = new Date()
  const hhmm = `${String(ahora.getHours()).padStart(2, "0")}${String(ahora.getMinutes()).padStart(2, "0")}`
  const nombreArchivo = `Agenda_${slugArchivo(negocioNombre)}_${fmt(fecha)}_${hhmm}.xlsx`

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
    },
  })
}