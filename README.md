# ChitChatBot site

The website for the ChitChatBot Chrome extension (chitchatbot.stream).

- The pages are plain files in `public/`.
- `server.mjs` serves them and sends the bug report form by email (Resend). No database, no sign-in, no dependencies.

## Run locally

```
node server.mjs
```

Then open http://localhost:3000. Set `RESEND_API_KEY` if you want to test the bug report form.
