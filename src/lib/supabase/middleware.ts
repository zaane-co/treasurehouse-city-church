import { createServerClient } from '@supabase/ssr'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { sessionCookieOptions } from './cookies'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: sessionCookieOptions,
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  // Signed-out visitors go to the sign-in page for the area they asked for. When Supabase can't be
  // reached, nobody is signed out: the page goes ahead and shows its own "can't reach" state, and
  // the session is untouched (roadmap 0.23: going offline never sends anyone to sign in).
  const loginFor = signInPageFor(request.nextUrl.pathname)
  if (loginFor && !user && !isAuthRetryableFetchError(error)) {
    const url = request.nextUrl.clone()
    url.pathname = loginFor
    url.search = ''
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

/** Staff areas send people to the staff sign-in, the member app to the member sign-in. */
export function signInPageFor(pathname: string): string | null {
  if (pathname === '/admin/login') return null
  if (/^\/admin(\/|$)/.test(pathname)) return '/admin/login'
  if (/^\/app(\/|$)/.test(pathname)) return '/login'
  return null
}
