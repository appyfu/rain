rain
====
Needs Node 20+ and pnpm (npm should also work).

  pnpm install
  pnpm start

Open http://localhost:8080 in Chrome or Edge for the real pop-out window.
Firefox and Safari get a floating window inside the page.

The pop-out only stays open while the main tab is open. "open <link>" shows
the site in that main tab.

Putting it online: use a server that allows WebSockets, put nginx in front
with HTTPS, and forward the Upgrade headers for /wisp/. Add rate limits
before sharing it with anyone.
