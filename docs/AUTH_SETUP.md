# Sign-in setup: staff and members, Google, forgot password, Resend

The code for Google sign-in and password reset is in the repo. Supabase does the work, so it
needs four things set up in dashboards before either one runs. None of them adds a variable to
`.env.local`: the Google client secret and the Resend SMTP password are stored inside Supabase.

Staff and members sign in on separate pages. Both use the same Supabase accounts, so one person
can be a member and staff with one login.

| Route | What it does |
|---|---|
| `/admin/login` | **Staff** sign-in ("Staff only" badge): email and password, Google, "Forgot password?" |
| `/login` | **Member** sign-in: the same three, and it lands on `/app` |
| `/signup` | **Member** sign-up: name, email and password with the Turnstile check, or Google. There is no staff sign-up: staff accounts are made only by a Super Admin in Settings |
| `/app` | The member app. The first visit links the login to its member record, or makes a new one |
| `/forgot-password` | Sends the reset link. `?for=staff` keeps staff on the staff side |
| `/reset-password` | Choose a new password, then sign in again on the page they came from |
| `/auth/staff/callback` | Google returns staff here; signs out anyone without a staff role |
| `/auth/member/callback` | Google, and the sign-up confirmation email, return members here; any account may continue to `/app` |
| `/auth/staff/recovery`, `/auth/member/recovery` | Where the reset links land |

Signed-out visitors to `/admin/*` go to `/admin/login`; to `/app/*`, to `/login`.

## 1. Supabase URL configuration

Supabase > Authentication > URL Configuration

- **Site URL:** the live domain, with `https://`.
- **Redirect URLs:** add both of these. Supabase refuses to send people to any address not listed.
  - `http://localhost:3012/**`
  - the live domain followed by `/**`, for example `https://treasurehousecitychurch.org/**`

## 2. Send auth emails through Resend

Supabase's built-in email only reaches members of the Supabase project team, a few times an hour.
Reset emails to staff will not arrive until this is done.

1. In Resend, verify the church's domain (add the TXT, MX and DMARC records it shows to the
   domain's DNS), then create an API key with sending access.
2. Supabase > Authentication > Emails > SMTP Settings, turn on custom SMTP:

   | Field | Value |
   |---|---|
   | Host | `smtp.resend.com` |
   | Port | `465` |
   | Username | `resend` |
   | Password | the Resend API key |
   | Sender email | the address in `RESEND_FROM_EMAIL`, on the verified domain |
   | Sender name | `Treasurehouse City Church` |

3. Supabase > Authentication > Rate Limits: check "emails sent per hour" suits the staff size.

## 3. The reset email

Supabase > Authentication > Emails > Templates > Reset Password

- Subject: `Reset your Treasurehouse staff password`
- Body: paste [`supabase/templates/recovery.html`](../supabase/templates/recovery.html)

The default Supabase email also works, but only when the link is opened in the same browser that
asked for the reset. The template's link works on any device.

## 3b. The sign-up confirmation email

Supabase > Authentication > Emails > Templates > Confirm signup

- Subject: `Confirm your Treasurehouse City Church account`
- Body: paste [`supabase/templates/confirmation.html`](../supabase/templates/confirmation.html)

Leave **Confirm email** on (Authentication > Sign In / Providers > Email). It is a security rule, not
a preference: a login is linked to an existing profile, including a staff invite, only once its
email is confirmed. With confirmation off, anyone could sign up with a staff member's email
address and be linked to their profile.

## 3c. Turnstile on sign-up

Cloudflare dashboard > Turnstile > Add widget, for the site's domain (and `localhost` while
testing). Put the site key in `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and the secret in
`TURNSTILE_SECRET_KEY`. Without the secret, sign-up works locally but is refused in production.
For automated tests, Cloudflare's test keys always pass: site key `1x00000000000000000000AA`,
secret `1x0000000000000000000000000000000AA`.

## 4. Google sign-in

**Google Cloud Console** (signed in with the project Gmail):

1. APIs & Services > OAuth consent screen: user type External, app name
   `Treasurehouse City Church`, the support email, and the live domain under authorised domains.
   Publish the app. While it is in "Testing", only listed test users can sign in.
2. APIs & Services > Credentials > Create credentials > OAuth client ID > Web application.
   - Authorised JavaScript origins: `http://localhost:3012` and the live domain.
   - Authorised redirect URI: the **Callback URL** shown on the Google provider page in Supabase.
     It looks like `https://` + project ref + `.supabase.co/auth/v1/callback`.
3. Copy the Client ID and Client secret.

**Supabase** > Authentication > Sign In / Providers > Google: turn it on and paste both values.

## Who can get in

**Staff page:** signing in, by either method, only lets someone in if their login is linked to a
`profiles` row with a staff role. The app signs everyone else straight back out. The link
(`profiles.user_id`) is made by the database, never by the app: when a login's email is confirmed
it links to the oldest unlinked profile with that email (capitals ignored), and a profile added for
an email that already has a confirmed login links straight away. An email on its own lets nobody in:
until the email is confirmed, the person can't open the dashboard.

**Member page:** any account with a login can sign in and reach `/app`. On the first visit the
database matches the login's confirmed email against `members.email`: exactly one unclaimed match
links straight away; several matches link to the one with the same name; otherwise a new member
record (a visitor) is made in the church marked for sign-ups and linked. Nobody waits for staff
(the Link requests queue was removed on 2026-12-26). Possible duplicates are noted in the audit log
(`member.self_signup`, `possible_duplicates`).

- **Google:** add the person in Settings, then they choose "Continue with Google" with that email.
  Leave "Allow new users to sign up" on in Supabase (Authentication > Sign In / Providers) so
  their first Google sign-in can create the login.
- **Email and password:** add the person in Settings, create the same email under Authentication
  > Users in Supabase, then they use "Forgot password?" to choose their own password.

## Check it works

1. "Forgot password?" with a staff email sends an email from the church's address.
2. The link opens "Choose a new password", and the new password signs in.
3. An old or used link shows "That reset link has expired".
4. On `/admin/login`, "Continue with Google" with a staff Google account opens the dashboard.
5. On `/admin/login`, any other Google account shows "does not have staff access".
6. On `/login`, any Google account opens the member home at `/app`.
7. A staff reset started from `/admin/login` ends back on `/admin/login`.
