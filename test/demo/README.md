# Access editor demonstration

From the repository root with Node.js 24:

```sh
node test/demo/server.mjs
```

Open <http://127.0.0.1:4173/>. The server binds to loopback only. The page links switch between grouped and flat editor configurations. The 300 Operations and Policy are synthetic; saves affect only the current page and do not call a Desk Runtime or external service. Reload resets the fixture. The demonstration uses the same Policy editor and Desk theme as a Resource application.
