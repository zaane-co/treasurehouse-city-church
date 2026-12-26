import { vi } from "vitest";

/** next/navigation's redirect() throws to stop the action; the tests catch it and read the target. */
export class Redirect extends Error {
  constructor(public url: string) {
    super(`redirect ${url}`);
  }
}

export async function redirectOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (e) {
    if (e instanceof Redirect) return e.url;
    throw e;
  }
  throw new Error("expected a redirect");
}

export function form(values: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}

/** A stand-in for the Supabase client with just the auth calls the app makes. */
export function fakeSupabase() {
  return {
    auth: {
      signInWithPassword: vi.fn(async () => ({ error: null as null | { message: string; code?: string } })),
      resend: vi.fn(async () => ({ error: null as null | { message: string; status?: number } })),
      signUp: vi.fn(async () => ({ data: {}, error: null as null | { message: string; status?: number } })),
      signInWithOAuth: vi.fn(async () => ({ data: { url: "https://accounts.google.test/o" as string | null }, error: null })),
      resetPasswordForEmail: vi.fn(async () => ({ error: null as null | { status: number } })),
      getUser: vi.fn(async () => ({ data: { user: { email: "someone@church.test" } as null | { email: string } } })),
      updateUser: vi.fn(async () => ({ error: null as null | { message: string } })),
      signOut: vi.fn(async () => ({ error: null })),
    },
  };
}
