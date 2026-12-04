import Link from "next/link"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { BtnEliminar } from "@/components/ui/BtnEliminar"
import { eliminarConsulta } from "../../../../atenciones/actions"
import { requirePermisoPagina } from "@/lib/permisos-server"
import { tienePermiso } from "@/lib/permisos"

export default async function ConsultaDetallePage({
  params,
}: {
  params: Promise<{ id: string; consultaId: string }>
}) {
  const { ctx } = await requirePermisoPagina("atenciones", "ver")
  const { rol, negocioId } = ctx
  const puedeEditar = tienePermiso(rol, "atenciones", "editar")
  const puedeEliminar = tienePermiso(rol, "atenciones", "eliminar")

  const { id: fichaId, consultaId } = await params

  const atencion = await prisma.atencion.findFirst({
    where: {
      id: consultaId,
      fichaId,
      ficha: { negocioId },
    },
    include: {
      ficha: { include: { cliente: { select: { nombre: true } } } },
      especialista: { select: { nombre: true } },
    },
  })

  if (!atencion) notFound()

  const deleteAction = eliminarConsulta.bind(null, atencion.id, fichaId)

  const detalles =
    atencion.detalles &&
    typeof atencion.detalles === "object" &&
    !Array.isArray(atencion.detalles)
      ? (atencion.detalles as Record<string, unknown>)
      : {}

  const strDet = (k: string) =>
    typeof detalles[k] === "string" && (detalles[k] as string).trim()
      ? (detalles[k] as string)
      : null
  const numDet = (k: string) =>
    typeof detalles[k] === "number" ||
    (typeof detalles[k] === "string" && (detalles[k] as string).trim())
      ? String(detalles[k])
      : null

  const peso = numDet("peso")
  const temperatura = numDet("temperatura")
  const fc = numDet("frecuenciaCardiaca")
  const fr = numDet("frecuenciaRespiratoria")
  const cc = numDet("condicionCorporal")
  const mucosas = strDet("mucosas")

  const tieneSignos = peso || temperatura || fc || fr || cc || mucosas
  const anamnesis = strDet("anamnesis")
  const sintomas = strDet("sintomas")
  const examenFisico = strDet("examenFisico")
  const diagnostico = strDet("diagnostico")
  const tratamiento = strDet("tratamiento")
  const plan = strDet("plan")
  const observaciones = strDet("observaciones")

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <Link href={`/fichas/${fichaId}`} className="text-sm text-gray-500 hover:text-gray-700">
        ← Volver a {atencion.ficha.nombre}
      </Link>

      <div className="flex items-start justify-between mt-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{atencion.motivo}</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {atencion.fecha.toLocaleDateString("es-CO", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
            {atencion.especialista && ` · Dr(a). ${atencion.especialista.nombre}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/fichas/${fichaId}/consultas/${atencion.id}/imprimir`}
            className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            Imprimir
          </Link>
          {puedeEditar && (
            <Link
              href={`/fichas/${fichaId}/consultas/${atencion.id}/editar`}
              className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Editar
            </Link>
          )}
          {puedeEliminar && (
            <BtnEliminar action={deleteAction} mensaje="¿Eliminar esta atención médica?" />
          )}
        </div>
      </div>

      <div className="space-y-4">
        {tieneSignos && (
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <p className="text-xs font-semibold text-[#162D57] uppercase tracking-wide border-b border-[#B8DDE0] pb-2 mb-3">
              Signos vitales
            </p>
            <div className="grid grid-cols-3 gap-4 text-sm">
              {peso && (
                <div>
                  <p className="text-xs text-gray-400 uppercase">Peso</p>
                  <p className="font-medium text-gray-900">{peso} kg</p>
                </div>
              )}
              {temperatura && (
                <div>
                  <p className="text-xs text-gray-400 uppercase">Temperatura</p>
                  <p className="font-medium text-gray-900">{temperatura} °C</p>
                </div>
              )}
              {fc && (
                <div>
                  <p className="text-xs text-gray-400 uppercase">FC</p>
                  <p className="font-medium text-gray-900">{fc} lpm</p>
                </div>
              )}
              {fr && (
                <div>
                  <p className="text-xs text-gray-400 uppercase">FR</p>
                  <p className="font-medium text-gray-900">{fr} rpm</p>
                </div>
              )}
              {cc && (
                <div>
                  <p className="text-xs text-gray-400 uppercase">Condición corporal</p>
                  <p className="font-medium text-gray-900">{cc}/9</p>
                </div>
              )}
              {mucosas && (
                <div className="col-span-3">
                  <p className="text-xs text-gray-400 uppercase">Mucosas</p>
                  <p className="font-medium text-gray-900">{mucosas}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {anamnesis && (
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <p className="text-xs font-semibold text-[#162D57] uppercase tracking-wide border-b border-[#B8DDE0] pb-2 mb-3">
              Anamnesis
            </p>
            <p className="text-sm text-gray-900 whitespace-pre-wrap">{anamnesis}</p>
          </div>
        )}

        {(sintomas || examenFisico) && (
          <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
            <p className="text-xs font-semibold text-[#162D57] uppercase tracking-wide border-b border-[#B8DDE0] pb-2">
              Examen físico
            </p>
            {sintomas && (
              <div>
                <p className="text-xs text-gray-400 uppercase mb-1">
                  Síntomas / Hallazgos subjetivos
                </p>
                <p className="text-sm text-gray-900 whitespace-pre-wrap">{sintomas}</p>
              </div>
            )}
            {examenFisico && (
              <div>
                <p className="text-xs text-gray-400 uppercase mb-1">
                  Hallazgos al examen físico
                </p>
                <p className="text-sm text-gray-900 whitespace-pre-wrap">{examenFisico}</p>
              </div>
            )}
          </div>
        )}

        {(diagnostico || tratamiento || plan || observaciones) && (
          <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
            <p className="text-xs font-semibold text-[#162D57] uppercase tracking-wide border-b border-[#B8DDE0] pb-2">
              Diagnóstico y Plan
            </p>
            {diagnostico && (
              <div>
                <p className="text-xs text-gray-400 uppercase mb-1">Diagnóstico</p>
                <p className="text-sm text-gray-900 whitespace-pre-wrap">{diagnostico}</p>
              </div>
            )}
            {tratamiento && (
              <div>
                <p className="text-xs text-gray-400 uppercase mb-1">Tratamiento</p>
                <p className="text-sm text-gray-900 whitespace-pre-wrap">{tratamiento}</p>
              </div>
            )}
            {plan && (
              <div>
                <p className="text-xs text-gray-400 uppercase mb-1">Plan de seguimiento</p>
                <p className="text-sm text-gray-900 whitespace-pre-wrap">{plan}</p>
              </div>
            )}
            {observaciones && (
              <div>
                <p className="text-xs text-gray-400 uppercase mb-1">
                  Observaciones para el propietario
                </p>
                <p className="text-sm text-gray-900 whitespace-pre-wrap">{observaciones}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}