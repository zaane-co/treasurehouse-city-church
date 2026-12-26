import { createServerClient } from '@supabase/ssr'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { sessionCookieOptions } from './cookies'
import { deviceLabel } from '@/lib/devices'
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
    // A session this browser held was refused (revoked, signed out everywhere, or ended): the
    // sign-in page then clears what this phone kept for offline use (roadmap 1.1, P18).
    // (A refused session shows as "no session" too, so the cookie it came in is what tells them apart.)
    if (hasSessionCookie(request)) url.searchParams.set('ended', '1')
    const redirect = NextResponse.redirect(url)
    // Keep what the client did to the cookies (it removes a refused session's).
    for (const cookie of supabaseResponse.cookies.getAll()) redirect.cookies.set(cookie)
    return redirect
  }

  // Devices (roadmap 0.13): note this browser in `devices`, at most once every 15 minutes, so
  // people can see and sign out where they're signed in. A short cookie remembers it was done.
  if (user && loginFor) {
    const seen = request.cookies.get(DEVICE_COOKIE)?.value
    if (seen !== user.id) {
      try {
        const userAgent = request.headers.get('user-agent')
        await supabase.rpc('touch_device', {
          p_label: deviceLabel(userAgent),
          p_user_agent: userAgent?.slice(0, 300) ?? undefined,
        })
        supabaseResponse.cookies.set(DEVICE_COOKIE, user.id, { ...sessionCookieOptions, maxAge: 15 * 60 })
      } catch {
        // Never hold a page up for this.
      }
    }
  }

  return supabaseResponse
}

const DEVICE_COOKIE = 'thcc_device_seen'

const hasSessionCookie = (request: NextRequest) =>
  request.cookies.getAll().some((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name))

/** Staff areas send people to the staff sign-in, the member app to the member sign-in. */
export function signInPageFor(pathname: string): string | null {
  if (pathname === '/admin/login') return null
  if (/^\/admin(\/|$)/.test(pathname)) return '/admin/login'
  if (/^\/app(\/|$)/.test(pathname)) return '/login'
  return null
}
