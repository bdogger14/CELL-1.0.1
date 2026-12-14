CELL made with chat gpt only enjoy
CELL 1.0.3
==========
Files:
- index.html
- style.css
- app.js

Install:
Replace these three files in the root of your existing GitHub Pages repository.
Keep the filenames exactly as shown, commit the changes, then hard-refresh CELL.

What changed:
- Search results now load in a full-size iframe inside CELL.
- Website addresses, bookmarks, and history entries load in the same in-CELL viewing area.
- Search, website, bookmark, and history actions do not open Chrome tabs.
- The iframe is sandboxed so popup links and attempts to navigate the whole CELL page are blocked.
- The original visual design and stylesheet are unchanged.

Important limitation:
CELL is a static webpage, not a full browser engine. Websites can block iframe embedding with browser security headers. Cross-origin pages also control their own links, so CELL cannot rewrite every target=_blank link into same-frame navigation. Those popup links are blocked to prevent leaving CELL, which means some links may not respond. Search providers, YouTube, sign-ins, and other websites may behave differently depending on their embedding policies. This does not bypass school or network restrictions.
