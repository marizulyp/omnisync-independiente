import { createClient } from "@supabase/supabase-js"

const BUCKET = "adjuntos"

function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !key) {
    throw new Error("Faltan las variables de entorno SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY")
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export function rutaAdjunto(
  negocioId: string,
  fichaId: string,
  adjuntoId: string,
  extension: string
) {
  return `${negocioId}/${fichaId}/${adjuntoId}.${extension}`
}

export async function subirAdjunto(
  ruta: string,
  buffer: Buffer,
  contentType: string
) {
  const supabase = getSupabaseAdmin()
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(ruta, buffer, { contentType, upsert: false })

  if (error) {
    throw new Error(`Error al subir archivo a Storage: ${error.message}`)
  }
}

export async function descargarAdjunto(ruta: string): Promise<Buffer | null> {
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase.storage.from(BUCKET).download(ruta)

  if (error || !data) {
    return null
  }

  return Buffer.from(await data.arrayBuffer())
}

export async function eliminarAdjuntoStorage(ruta: string) {
  const supabase = getSupabaseAdmin()
  await supabase.storage.from(BUCKET).remove([ruta])
}