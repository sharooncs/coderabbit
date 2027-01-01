# Orange Wheels: the server

It makes the pages from what was last published, takes birthday requests, sells play passes, runs the desk, and holds the
control room. A Cloudflare Worker with a D1 database, without any packages. The same files run on any computer with Node
22.13 or newer:

    node orange-wheels-api/local.mjs            # everything on localhost:8787, with pretend payments and a pretend Microsoft
    node --test orange-wheels-api/test.mjs      # the tests

Then open `/`, `/passes/`, `/birthdays/book/`, `/staff/` (PIN 246810) and `/admin/`.

| File | What it does |
| --- | --- |
| `worker.js` | Birthday requests, passes, sign-in by code, the desk, the clean-up every five minutes |
| `live.js` | The version that is live: makes the pages from it, with the same code as the build and the preview |
| `admin.js` | The control room: Microsoft sign-in, publishing, the party board, the passes |
| `pay.js` | Payment providers. Stripe is there; another one (Telr, Network International, Tabby) is one more adapter |
| `common.js`, `safe.js` | Limits, sessions, news to other systems, signatures |
| `schema.sql` | The database |

## Set it up

From this folder:

    npx wrangler d1 create orange-wheels                 # put the database_id it prints into wrangler.toml
    npx wrangler d1 execute orange-wheels --remote --file schema.sql
    npx wrangler secret put SECRET                       # 32 or more random characters. Never change it: old passes stop working
    npx wrangler secret put STAFF_PINS                   # {"jbr":"......","reem-mall":"......"}: a PIN of six digits or more for each branch. PINs such as 111111 or 123456 are not taken
    npx wrangler deploy

Use the Workers Paid plan. The free one allows 10 milliseconds of work for each request, and making all the pages after
something was published can take longer than that.

| Setting | What it is |
| --- | --- |
| `SITE` | The address of the website, without a slash at the end |
| `PAY` | `stripe` to sell passes. `test` pretends, for a trial website only; on the real address the server refuses it. Empty: nothing is sold |
| `STRIPE_KEY`, `STRIPE_HOOK` | Secrets from Stripe. The webhook goes to `SITE/api/pay/event`, for `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `charge.refunded`. Switch on Apple Pay and Google Pay in the Stripe dashboard |
| `NOTIFY_URL` | Where news is sent: a Make.com, Zoho Flow or Odoo address |
| `NOTIFY_SECRET` | Signs that news, so the other side can tell it is from us (`x-signature`, HMAC SHA-256 of the body) |
| `MS_TENANT`, `MS_CLIENT` | The two ids from the next section. They are not secrets |

## Signing in with Microsoft

For the Microsoft 365 administrator. It needs the role Cloud Application Administrator or Application Administrator. There is
no password or secret key to hand over, and nothing that runs out.

1. Open https://entra.microsoft.com, then **App registrations**, **New registration**.
2. Name: `Orange Wheels control room`. Accounts: **this organizational directory only**.
3. Redirect URI: choose **Single-page application (SPA)** and enter `https://orangewheels.com/admin/`, with the slash at the end.
   For a trial website, add its address there as well. **Register**.
4. **App roles**, **Create app role**, twice. Allowed member types: Users/Groups.
   - Display name `Website`, value `Website`: changes and publishes the website.
   - Display name `Bookings`, value `Bookings`: sees birthday requests and passes, with names and phone numbers of parents.
5. Go to **Enterprise applications**, open `Orange Wheels control room`, then **Properties**: set **Assignment required** to Yes.
6. **Users and groups**, **Add user**: choose each person and the role. For both roles, add the person twice.
7. From **Overview**, send two ids: **Application (client) ID** and **Directory (tenant) ID**.

Put them into `wrangler.toml` as `MS_CLIENT` and `MS_TENANT` and deploy. Whoever leaves the company, or is taken off that list,
is out at the latest ten hours later, when their session ends. To put everybody out at once:
`npx wrangler d1 execute orange-wheels --remote --command "DELETE FROM sessions WHERE kind = 'admin'"`.

## How a pass works

1. A parent picks a branch, a day and who is coming. The server works out the price from the published content; what the
   browser says is not trusted.
2. They pay on the payment provider's page: Apple Pay, Google Pay or a card. Name, email and number come from there. The pass
   becomes valid when the provider says so, in a signed message. If that message gets lost, the server asks by itself.
3. The pass is a link with a QR code. Its last part is a signature, so a pass cannot be made up. It opens without a signal.
4. The desk scans it. A scan only looks; a finger lets people in, and one press counts once, however often it is sent. Every
   child counts once, so a copied code lets nobody else in. The rest of the family can come later that day.
5. Another day, another branch, or partly refunded: the desk sees it, and decides.

There are no time slots and no limit on numbers.

## Before the first real pass is sold

- Start with an empty database and a new `SECRET`. Passes from trying out (`PAY=test`) are refused at the desk later on, but
  their families would still be in the lists.
- A new branch sells no passes until it has a PIN here and somebody switches them on in the control room.
- The guest Wi-Fi should not share its public address with the desks: somebody who guesses PINs there could make a new
  tablet wait for 15 minutes. A tablet that has been this desk before is not affected.

## What it sends to NOTIFY_URL

Write these values into a spreadsheet as plain text, never as a formula: visitors typed some of them.

| `kind` | When | What to do with it |
| --- | --- | --- |
| `party.asked` | A birthday request | Tell the branch. It is on the board in the control room as well |
| `party.moved` | Somebody moved it on the board, or changed its date or branch | Update the CRM |
| `pass.paid` | A pass is paid | Send `link` to `email`, in Arabic when `language` is `ar`. **Without this, they only have the page they are on** |
| `pass.used` | Someone is let in | Count the visit |
| `pass.moved` | The day or the branch was changed | Tell the parent |
| `pass.refunded` | Money went back. `back` says how much | Pass it on to Google Analytics as a `refund` with the same id |
| `pay.odd` | Money came, but not the right amount | Look at it in the payment provider's dashboard. No pass was given |
| `code` | Someone signs in to see their passes | Email the code, in Arabic when `language` is `ar`. **Without this, nobody can sign in** |
| `news` | Someone wants offers, or no longer | Update the mailing list |

If the other side is down, the server keeps the news and tries again.

## What is kept

Birthday requests 400 days, unpaid passes 30 days, news 30 days, paid passes until you delete them, the last 200 versions of
the website. Emails and mobile numbers are stored as they are, so keep the database closed to everyone who does not need it.
