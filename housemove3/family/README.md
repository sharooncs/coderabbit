# The family's service

Passes a move between the phones of a family: a small Cloudflare Worker with one Durable Object (SQLite) per move. It runs
on Cloudflare's free plan, which stops at its limits rather than charging.

It cannot read anything. The family's link is `https://<service>/#<secret>`; browsers never send what follows the `#`.
From the secret each phone derives the move's id and password here, and the keys that seal every record and photo
(`Lock.kt`). The service holds sealed bytes under names it cannot turn back, and sees sizes and times.

| Request (`Authorization: Bearer <password>`) | What it does |
| --- | --- |
| `PUT /v1/<id>` | Starts the move. The first password is the move's; another one gets 403 from then on |
| `POST /v1/<id>/sync` `{since, put:[{k,b,base}]}` | Takes in records the phone had seen the latest of (`base`), gives those after `since` |
| `POST /v1/<id>/numbers` `{count, atLeast, phone}` | Box numbers no other phone will get |
| `PUT`, `GET /v1/<id>/photo/<k>` | One sealed photo |
| `GET /v1/<id>/live` | A WebSocket that says when something came in |
| `DELETE /v1/<id>` | Deletes the move. So does nobody using it for 200 days |
| `GET /` | The page of the link: get the app, join the move |

Limits: 40 moves on the service (it is one family's; nobody signs in), 900 MB and 20,000 records a move.

```
npm ci
npm run dev      # http://127.0.0.1:8799
npm test         # the API, against that
npm run deploy   # needs CLOUDFLARE_API_TOKEN with "Edit Cloudflare Workers"
```

The app is built for one service: `./gradlew :app:assembleRelease -PfamilyHost=<service>` (`gradle.properties` has it once it
is known). It follows links to that address only.
