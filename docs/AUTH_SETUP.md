# Staff sign-in setup: Google, forgot password, Resend

The code for Google sign-in and password reset is in the repo. Supabase does the work, so it
needs four things set up in dashboards before either one runs. None of them adds a variable to
`.env.local`: the Google client secret and the Resend SMTP password are stored inside Supabase.

| Route | What it does |
|---|---|
| `/login` | Email and password, "Continue with Google", "Forgot password?" link |
| `/forgot-password` | Asks for an email and sends the reset link |
| `/auth/recovery` | Where the reset link lands; signs the person in for the reset |
| `/reset-password` | Choose a new password, then sign in again with it |
| `/auth/callback` | Where Google sends people back; signs out anyone without a staff role |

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

Signing in, by either method, only lets someone in if their email matches a `profiles` row with a
staff role. The app signs everyone else straight back out.

- **Google:** add the person in Settings, then they choose "Continue with Google" with that email.
  Leave "Allow new users to sign up" on in Supabase (Authentication > Sign In / Providers) so
  their first Google sign-in can create the login.
- **Email and password:** add the person in Settings, create the same email under Authentication
  > Users in Supabase, then they use "Forgot password?" to choose their own password.

## Check it works

1. "Forgot password?" with a staff email sends an email from the church's address.
2. The link opens "Choose a new password", and the new password signs in.
3. An old or used link shows "That reset link has expired".
4. "Continue with Google" with a staff Google account opens the dashboard.
5. "Continue with Google" with any other Google account shows "does not have staff access".
