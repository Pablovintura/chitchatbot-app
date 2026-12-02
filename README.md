# ChitChatBot site

The website for the ChitChatBot Chrome extension (chitchatbot.stream).

- The pages are plain files in `public/`.
- Hosted on Cloudflare Pages: build output folder `public`, no build command. Every push to `main` goes live on its own.
- `functions/api/report.js` sends the bug report form by email (Resend). Set `RESEND_API_KEY` in the Pages project's settings.
- `public/_redirects` sends old bot links home.
- No database, no sign-in, no dependencies.

## Run locally

```
node server.mjs
```

Then open http://localhost:3000. (`server.mjs` is only for local testing.)
