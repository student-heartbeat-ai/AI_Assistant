# Meetings (Zoom)

Admins and the master create meetings at `/account/meetings`. Everyone joins at
`/meetings/<id>/join` with a name and passcode; members see their own meetings
under "My Meetings".

## Settings in `.env.local`

Add the same names to Vercel before deploying. Never commit the values.

| Name | What it is |
|---|---|
| `ZOOM_S2S_CLIENT_ID` | Server-to-Server OAuth app: Client ID |
| `ZOOM_S2S_CLIENT_SECRET` | Server-to-Server OAuth app: Client Secret |
| `zoom_account_id` | Server-to-Server OAuth app: Account ID |
| `ZOOM_HOST_USER_ID` | Email or user id of the Zoom user who hosts every meeting |
| `Zoom_client_Id` | General app (Meeting SDK): Client ID |
| `Zoom_Secret` | General app (Meeting SDK): Client Secret |
| `MEETING_PASSCODE_KEY` | A long random text that encrypts passcodes. Local and live must match if they share a database |
| `DATABASE_TYPE`, `DATABASE_URL` | The site's database |

`zoom_secret_token` and `Zoom_verification_token` are for Zoom webhooks, which
this feature does not use.

## Zoom apps (marketplace.zoom.us, Develop > Build App)

1. **Server-to-Server OAuth** (creates and changes meetings). Copy its Account
   ID, Client ID and Client Secret, add scopes to create, view, list, update and
   delete meetings, to view users and to get a user's ZAK token, then activate it.
2. **General app** (the meeting screen). Under Features > Embed, switch on
   Meeting SDK. It can join meetings hosted by your own Zoom account; joining
   other accounts' meetings would need Zoom's app review.

## Database

`node scripts/setup-db.mjs` creates `meetings`, `meeting_members` and
`meeting_join_attempts`. Join attempts keep the name, IP address and time.

## Good to know

- Admins and the master can always see a meeting's passcode. It is kept encrypted,
  and joining is checked against a separate hash. Changing the key hides old
  passcodes until new ones are set.
- A browser has to receive the Zoom meeting number and Zoom's own password to
  join, so someone technical who has our passcode could read them. New meetings
  have the waiting room on.
- The meeting screen is `public/zoom/room.js`, which loads a fixed Meeting SDK
  version from Zoom. Zoom stops supporting old versions every few months: update
  `VERSION` there.
