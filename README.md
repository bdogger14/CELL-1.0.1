CELL made with chat gpt only... enjoy
CELL 1.0.2
==========

This update keeps the existing CELL layout and CSS unchanged.

Browsing behavior:
- Bing, Google, and DuckDuckGo searches open as normal Chrome tabs.
- Website addresses and bookmark/history links open as normal Chrome tabs.
- CELL stays open in its original tab.
- CELL no longer tries to put search engines or websites inside sandboxed iframes.
- The bookmark button now bookmarks the last website opened from CELL.

Why this changed:
Search providers can forbid being embedded in another website. A sandboxed iframe can also block popup/new-tab links, and a normal static webpage cannot inspect or control another website's cross-origin results page. Launching search in Chrome avoids these limitations and lets each search provider work normally.

GitHub Pages installation:
Replace index.html, style.css, and app.js in the root of the existing repository. Keep all three files together. Commit the changes, then hard-refresh CELL with Ctrl+Shift+R.

Notes:
- CELL is a web workspace, not a replacement browser engine or network proxy.
- Wallpaper presets and custom wallpaper upload remain available. The page layout and CSS were intentionally not redesigned in this update.
