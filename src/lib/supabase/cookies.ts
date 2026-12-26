/**
 * Session cookies only the server can read (roadmap 0.23): page scripts can't see or steal the
 * session. The server and the proxy refresh it. So there is no browser Supabase client: anything
 * that needs the session goes through a server action or route.
 */
export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
} as const
