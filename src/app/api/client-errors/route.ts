// Error reports from the member app (roadmap 0.23). Each one becomes a single line in the server
// log, where hosting keeps it. Reports are small and anonymous; anything else is ignored.

const MAX_BYTES = 2048;
const clip = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : undefined);

export async function POST(request: Request) {
  const text = (await request.text()).slice(0, MAX_BYTES);
  let report: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object") report = parsed as Record<string, unknown>;
  } catch {
    return new Response(null, { status: 204 });
  }

  // Only app paths are logged; query strings never are.
  const path = clip(report.path, 200)?.split(/[?#]/)[0];
  console.error(
    "[member-app error]",
    JSON.stringify({
      where: clip(report.where, 40),
      path: path?.startsWith("/app") || path === "/offline" ? path : undefined,
      name: clip(report.name, 60),
      message: clip(report.message, 300),
      digest: clip(report.digest, 60),
      online: report.online === true,
    }),
  );
  return new Response(null, { status: 204 });
}
