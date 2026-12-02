import { auth } from "@/auth"
import { NextResponse } from "next/server"

const RUTAS_PUBLICAS = ["/login", "/registro", "/olvide-password", "/restablecer"]

export default auth((req) => {
  const isLoggedIn = !!req.auth
  const pathname = req.nextUrl.pathname
  const isPublicPage = RUTAS_PUBLICAS.includes(pathname)

  // Las APIs privadas deben responder 401 JSON, nunca redirigir a HTML
  if (!isLoggedIn && pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }

  // Rutas privadas de navegación: enviar a login
  if (!isLoggedIn && !isPublicPage) {
    const loginUrl = new URL("/login", req.url)
    loginUrl.searchParams.set("callbackUrl", pathname)
    return NextResponse.redirect(loginUrl)
  }

  // Si ya inició sesión, sacar de login/registro hacia el dashboard
  if (isLoggedIn && (pathname === "/login" || pathname === "/registro")) {
    return NextResponse.redirect(new URL("/", req.url))
  }

  return NextResponse.next()
})

export const config = {
  matcher: [
    "/((?!api/auth|_next/static|_next/image|favicon\\.ico|icon\\.png|manifest\\.webmanifest|icons).*)",
  ],
}