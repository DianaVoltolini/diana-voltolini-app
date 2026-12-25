// C:\Users\Diana Voltolini\Documents\Aplicativo Saas\diana-app\lib\supabase\proxy.ts

import { createServerClient } from "@supabase/ssr";
import {
  NextResponse,
  type NextRequest,
} from "next/server";

export async function updateSession(
  request: NextRequest,
) {
  let supabaseResponse =
    NextResponse.next({
      request,
    });

  const supabaseUrl =
    process.env
      .NEXT_PUBLIC_SUPABASE_URL;

  const supabasePublishableKey =
    process.env
      .NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (
    !supabaseUrl ||
    !supabasePublishableKey
  ) {
    return supabaseResponse;
  }

  const supabase =
    createServerClient(
      supabaseUrl,
      supabasePublishableKey,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },

          setAll(
            cookiesToSet,
            headers,
          ) {
            cookiesToSet.forEach(
              ({
                name,
                value,
              }) => {
                request.cookies.set(
                  name,
                  value,
                );
              },
            );

            supabaseResponse =
              NextResponse.next({
                request,
              });

            cookiesToSet.forEach(
              ({
                name,
                value,
                options,
              }) => {
                supabaseResponse.cookies.set(
                  name,
                  value,
                  options,
                );
              },
            );

            Object.entries(
              headers,
            ).forEach(
              ([
                key,
                value,
              ]) => {
                supabaseResponse.headers.set(
                  key,
                  value,
                );
              },
            );
          },
        },
      },
    );

  const {
    data: claimsData,
  } =
    await supabase.auth.getClaims();

  const claims =
    claimsData?.claims;

  const userId =
    typeof claims?.sub ===
      "string"
      ? claims.sub
      : null;

  const pathname =
    request.nextUrl.pathname;

  const isPublicRoute =
    pathname === "/login" ||
    pathname === "/criar-acesso" ||
    pathname === "/esqueci-senha" ||
    pathname === "/redefinir-senha" ||
    pathname.startsWith(
      "/auth/",
    ) ||
    pathname === "/api/marketing/welcome/run" ||
    pathname === "/api/marketing/manual-queue/run" ||
    pathname === "/api/marketing/blog-news/run" ||
    // O endpoint de lembretes autentica a automação com MARKETING_CRON_SECRET.
    pathname === "/api/encounters/reminders/run" ||
    pathname === "/newsletter/descadastrar" ||
    pathname === "/solicitar-analise-fiscal" ||
    /^\/proposta\/analise-fiscal\/[a-f0-9]{64}$/.test(pathname);

  if (
    !userId &&
    !isPublicRoute
  ) {
    const redirectUrl =
      request.nextUrl.clone();

    redirectUrl.pathname =
      "/login";

    redirectUrl.search =
      "";

    if (
      pathname !== "/"
    ) {
      redirectUrl.searchParams.set(
        "retorno",
        pathname,
      );
    }

    const redirectResponse =
      NextResponse.redirect(
        redirectUrl,
      );

    supabaseResponse.cookies
      .getAll()
      .forEach(
        (cookie) => {
          redirectResponse.cookies.set(
            cookie,
          );
        },
      );

    return redirectResponse;
  }

  return supabaseResponse;
}