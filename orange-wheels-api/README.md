# Orange Wheels bookings

The server behind the birthday planner, the play passes and the desk. A Cloudflare Worker with a D1 database. It needs no
packages. The same files run on any computer with Node 22.13 or newer, to try things out:

    node orange-wheels-api/local.mjs                # the website and the server on localhost:8787, PIN 2468, pretend payments
    node --test orange-wheels-api/test.mjs          # the tests

## How a pass works

1. A parent picks a branch, a day, a rough time and who is coming. The server works out the price itself; what the browser
   says is not trusted.
2. They pay on the payment provider's page. We never see a card number. The pass only becomes valid when the provider tells
   the server so, with a signed message.
3. The pass is a link with a QR code. Its last part is a signature, so a pass cannot be made up.
4. The desk scans it and lets in who is there. Every child counts once, so a copied code lets nobody else in. The rest of
   the family can come later that day.
5. Wrong day or wrong branch: the desk sees it, and decides.

There are no time slots and no limit on numbers. That can come later: `part` is already stored with every pass.

"My passes" has no passwords. A code goes to the email address, good for ten minutes.

## Set it up

From this folder:

    npx wrangler d1 create orange-wheels                 # put the database_id it prints into wrangler.toml
    npx wrangler d1 execute orange-wheels --remote --file schema.sql
    npx wrangler secret put SECRET                       # 32 or more random characters. Never change it: old passes stop working
    npx wrangler secret put STAFF_PINS                   # {"jbr":"...","reem-mall":"..."}, one PIN for each branch, six digits or more
    npx wrangler deploy

| Setting | What it is |
| --- | --- |
| `SITE` | The address of the website, without a slash at the end |
| `PAY` | `stripe` to sell passes. `test` pretends, for a trial website only. Empty: nothing is sold |
| `STRIPE_KEY`, `STRIPE_HOOK` | Secrets from Stripe. The webhook address is `SITE/api/pay/event`, for `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `charge.refunded` |
| `NOTIFY_URL` | Where news is sent: a Make.com, Zoho Flow or Odoo address |
| `NOTIFY_SECRET` | Signs that news, so the other side can tell it is from us (`x-signature`, HMAC SHA-256 of the body) |

Another payment provider (Telr, Network International, Checkout.com, Tabby) is one more adapter in `pay.js`.

## What it sends to NOTIFY_URL

| `kind` | When | What to do with it |
| --- | --- | --- |
| `party.asked` | A birthday request | Create the lead, tell the branch, answer the parent |
| `pass.paid` | A pass is paid | Email or WhatsApp `link` to the parent. **Without this, they only have the page they are on** |
| `pass.used` | Someone is let in | Count the visit |
| `pass.refunded` | The money went back | Nothing, the pass is already off |
| `code` | Someone signs in | Email the code. **Without this, nobody can sign in** |

If the other side is down, the server keeps the news and tries again.

## Refunds and lost passes

Refund in the payment provider's dashboard. The pass switches itself off. A parent who lost the link signs in under "My
passes", or gives the desk the number of the pass from the email.

## What is kept

Birthday requests 400 days, unpaid passes 30 days, paid passes until you delete them. Emails and mobile numbers are stored
as they are, so keep the database closed to everyone who does not need it.
