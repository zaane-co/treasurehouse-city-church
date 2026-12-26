// Session persistence checks against the live sign-in server (roadmap 1.1, P18).
//
//   node --env-file=.env scripts/session-check.mjs
//
// Makes a throwaway login (session-check-<random>@example.com, matching no member), runs each
// scenario with Supabase's own sign-in API, prints pass or FAIL for each, and deletes the login at
// the end, whatever happened. Prints no tokens or keys. Needs NEXT_PUBLIC_SUPABASE_URL,
// NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and SUPABASE_ACCESS_TOKEN.
//
// The scenarios that need a phone without a network (an expired token while offline) are unit
// tests instead: tests/unit/session-scenarios.test.ts.
import { randomBytes } from "node:crypto";

const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!base || !anon || !service || !token) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and SUPABASE_ACCESS_TOKEN.");
  process.exit(1);
}
const ref = new URL(base).hostname.split(".")[0];
const auth = `${base}/auth/v1`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function json(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { raw: text.slice(0, 200) };
  }
}

const signIn = (email, password) =>
  fetch(`${auth}/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: anon, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  }).then(async (r) => ({ status: r.status, body: await json(r) }));

const refresh = (refresh_token) =>
  fetch(`${auth}/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: anon, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token }),
  }).then(async (r) => ({ status: r.status, body: await json(r) }));

const whoAmI = (access) =>
  fetch(`${auth}/user`, { headers: { apikey: anon, Authorization: `Bearer ${access}` } }).then(async (r) => ({
    status: r.status,
    body: await json(r),
  }));

const sessionOf = (access) => JSON.parse(Buffer.from(access.split(".")[1], "base64url").toString()).session_id;

async function sql(query, readOnly = false) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, read_only: readOnly }),
  });
  if (!res.ok) throw new Error(`database: HTTP ${res.status}`);
  return json(res);
}

const results = [];
function check(name, ok, detail = "") {
  results.push(ok);
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${!ok && detail ? `  (${detail})` : ""}`);
}

// The settings these scenarios depend on, without any of the secrets in the same answer.
async function settings() {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return console.log(`(could not read the sign-in settings: HTTP ${res.status})`);
  const c = await res.json();
  const pick = (k) => (k in c ? c[k] : "not shown");
  console.log(
    `settings: token rotation ${pick("refresh_token_rotation_enabled")}, reuse interval ${pick("security_refresh_token_reuse_interval")} s, ` +
      `access token ${pick("jwt_exp")} s, session time limit ${pick("sessions_timebox") || 0}, inactivity limit ${pick("sessions_inactivity_timeout") || 0}`,
  );
}

const email = `session-check-${randomBytes(6).toString("hex")}@example.com`;
const password = randomBytes(18).toString("base64url");
let userId;

try {
  await settings();
  const made = await fetch(`${auth}/admin/users`, {
    method: "POST",
    headers: { apikey: service, Authorization: `Bearer ${service}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, email_confirm: true }),
  }).then(json);
  userId = made.id;
  if (!userId) throw new Error(`could not make the throwaway login: ${made.msg ?? made.error_description ?? "unknown"}`);

  // 1. Killed mid-refresh: the server rotated the token, but the phone never got the answer and
  //    still holds the old one. Opened again later (past the 10-second reuse window).
  const phone = await signIn(email, password);
  check("signing in works", phone.status === 200 && phone.body.refresh_token);
  const lost = await refresh(phone.body.refresh_token); // the answer the phone never saw
  check("a refresh gives a new token", lost.status === 200 && lost.body.refresh_token !== phone.body.refresh_token);
  console.log("      waiting 15 seconds, past the reuse window ...");
  await sleep(15_000);
  const reopened = await refresh(phone.body.refresh_token);
  check("killed mid-refresh: the old token still works when the app opens again", reopened.status === 200,
    `HTTP ${reopened.status} ${reopened.body.error_code ?? reopened.body.code ?? ""}`);
  check("and it carries on the same session", reopened.status === 200 && sessionOf(reopened.body.access_token) === sessionOf(phone.body.access_token));
  const after = reopened.status === 200 ? await whoAmI(reopened.body.access_token) : { status: 0 };
  check("the person is still signed in", after.status === 200);

  // 2. Several requests refreshing at once with the same token (pages loading side by side).
  const current = reopened.body.refresh_token ?? lost.body.refresh_token;
  const together = await Promise.all([refresh(current), refresh(current), refresh(current)]);
  check("three refreshes at once all succeed", together.every((r) => r.status === 200),
    together.map((r) => r.status).join(","));

  // 3. A revoked device: what revoke_device() and "Sign out everywhere" do is delete the session.
  //    That phone is signed out; another phone of the same person is not.
  const other = await signIn(email, password);
  const lostPhone = together[0].body;
  const sid = sessionOf(lostPhone.access_token);
  check("a second phone has its own session", other.status === 200 && sessionOf(other.body.access_token) !== sid);
  await sql(`delete from auth.sessions where id = '${sid}' and user_id = '${userId}'`);
  const revokedUser = await whoAmI(lostPhone.access_token);
  check("revoked: the phone's current access token stops working", revokedUser.status === 403 || revokedUser.status === 401,
    `HTTP ${revokedUser.status}`);
  check("with an answer that means signed out, not a network problem",
    ["session_not_found", "bad_jwt"].includes(revokedUser.body.error_code ?? revokedUser.body.code), JSON.stringify(revokedUser.body.error_code ?? revokedUser.body.code));
  const revokedRefresh = await refresh(lostPhone.refresh_token);
  check("and its refresh token is refused", revokedRefresh.status === 400 || revokedRefresh.status === 401,
    `HTTP ${revokedRefresh.status}`);
  const otherStill = await whoAmI(other.body.access_token);
  const otherRefresh = await refresh(other.body.refresh_token);
  check("the other phone stays signed in", otherStill.status === 200 && otherRefresh.status === 200);
} catch (e) {
  check("the checks ran", false, e.message);
} finally {
  if (userId) {
    const gone = await fetch(`${auth}/admin/users/${userId}`, {
      method: "DELETE",
      headers: { apikey: service, Authorization: `Bearer ${service}` },
    });
    console.log(gone.ok ? "removed the throwaway login" : `could not remove the throwaway login (HTTP ${gone.status}): delete ${email} in Supabase`);
  }
}
const failed = results.filter((ok) => !ok).length;
console.log(failed ? `${failed} of ${results.length} FAILED` : `all ${results.length} passed`);
process.exit(failed ? 1 : 0);
