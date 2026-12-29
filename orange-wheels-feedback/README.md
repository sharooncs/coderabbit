# The feedback chat

A chat on every page of the test website that asks testers what they would change, and a page that lists what they said. It is only on the test website: the real website does not contain it.

- `widget.js`, `widget.css`: the button and the chat, in English and Arabic. The chat goes along from page to page.
- `chat.js`: takes a message, saves it, and answers. The message is saved before anything else happens.
- `claude.js`: asks Claude for the next question and a tidy list of the points made. It gets the conversation, the page and the size of the screen, and it cannot do anything besides answer.
- `list.html`, `list.js`: everything collected, with a button that copies it for Claude. The link that opens it ends in `#code=` and the code.
- `store.js`: one Azure table. `azure.js`: connects it all to Azure Static Web Apps, free plan.

Without a key for Claude, or when Claude does not answer, the chat asks fixed questions and saves the answers just the same.

## Settings

In the website's environment variables in Azure:

| Name | What it is |
|---|---|
| `FEEDBACK_TABLE` | connection string of the storage account |
| `FEEDBACK_CODE` | opens the list of feedback, 20 characters or more |
| `SITE` | the address of the test website, without a slash at the end |
| `ANTHROPIC_API_KEY` | optional: a key from the Claude Console, with a monthly limit set there |
| `CLAUDE_MODEL` | optional: the model's ID, from Anthropic's list of models |

## Limits

In `chat.js`: 1,000 characters a message, 14 messages a conversation, 60 a day for one visitor, 3,000 a day in all, and 300 answers a day from Claude, which keeps the cost in check. A visitor is counted by a number that changes every day. The address itself is not stored.

## Trying and putting online

```bash
npm install
npm test
npm run build        # writes out/site and out/api
node local.mjs       # http://localhost:8788
```

`out/site` is the website and `out/api` the function, for Microsoft's upload tool for Static Web Apps. What testers write is information, not instructions: read it before anything is changed because of it.
