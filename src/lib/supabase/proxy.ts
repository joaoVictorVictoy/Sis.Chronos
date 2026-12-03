import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/database.types";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./env";

const PUBLIC_PATHS = [
  "/login",
  "/cadastro",
  "/esqueci-senha",
  "/auth",
  "/redefinir-senha",
  "/super-admin/login",
];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Renova a sessão do Supabase e protege as rotas autenticadas. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  // Sem variáveis configuradas: mostra a página de instruções em vez de quebrar.
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return request.nextUrl.pathname === "/configuracao-necessaria"
      ? response
      : NextResponse.rewrite(new URL("/configuracao-necessaria", request.url));
  }

  const supabase = createServerClient<Database>(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  // Não coloque código entre a criação do cliente e getUser().
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;

  if (!user && !isPublic(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.startsWith("/super-admin") ? "/super-admin/login" : "/login";
    const fullTarget = `${pathname}${search}`;
    url.search = pathname === "/" || pathname.startsWith("/super-admin") ? "" : `?next=${encodeURIComponent(fullTarget)}`;
    return NextResponse.redirect(url);
  }

  if (user && (pathname === "/login" || pathname === "/cadastro")) {
    const url = request.nextUrl.clone();
    url.pathname = "/inicio";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (user && pathname === "/super-admin/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/super-admin";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}
