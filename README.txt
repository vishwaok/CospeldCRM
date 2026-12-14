Cospeld — Netlify version
=========================
Deploy: open https://app.netlify.com/drop and drag this whole folder onto the page.
(Or: Netlify > Add new site > Deploy manually, or connect a Git repo with publish directory ".")

Open  /          landing page
      /app.html  workspace (first visit shows the one-screen setup)
      /driver.html  driver app (add to home screen on the phone)

How data is stored
- Each browser keeps its own data (IndexedDB). Clearing browser data erases it — use
  Settings > Data & storage > Export regularly.
- Team features that need a server (shared database between people, Chat, Mail,
  live driver tracking, customer tracking/portal links) work only when connected to a
  Cospeld server: Settings > Data & storage > Shared server, enter its https:// address.
  Run the server (start-windows.bat / start-mac-linux.sh from the full package) on a
  machine or VPS reachable over HTTPS.
