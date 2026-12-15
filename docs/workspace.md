# Chronos

Dashboard searches all active entries by words, dates, moods, tags and links. Press / to focus search. Archive holds entries you have put away. Use the menu button on phones or the panel icon on desktop to open and collapse the sidebar.

- Journal brings your reflections and memories together. Choose a mood when writing a journal entry.
- Notes keeps your notes and lists. You can add photos to any entry.
- Favorite things brings together hearted entries, songs and favorite things.
- Goals supports deadlines, a progress slider and a checklist. Checking a step recalculates the percentage. Deadlines appear on the calendar.
- Quotes opens Motivation. Add a quote, a picture, a clip, or music. Select Show in motivation in another entry to include it here too. Use Inspire me to draw from the current selection. The Dashboard rotates through your quotes by day.
- Explore contains Timeline, Calendar, Insights and Archive. The classic workspace is linked in My account.

## Appearance

Open Customize. Style changes the theme, accent, headings, text size, motion and corner radius. Cover changes the dashboard artwork, brightness, position and text. Layout changes the start page, display density, grid, sorting, sidebar and visibility of widgets. Close to cancel, or use Save changes to sync to your account. Signed-out changes last for the current visit.

## Private media

Each entry accepts up to eight resized photos and one audio or video file. Uploads are limited to 40 MiB per clip and 256 MiB total clip storage per account. The media endpoint uses authenticated requests, 3 MiB parts and browser byte-range requests for seeking. Photo and clip access uses the current account. Online players load only on request. Use MP3 or MP4 for broad compatibility. Keep original files separately.

Download collection in My account includes photo files and a JSON backup. Check Include music and video files to include clips. Classic restore imports records and relationships. Media files need to be attached manually after a move to a different account. Vault files must be exported separately.

## Verification

Use Node 24. Run npm run build, npm run lint and npm test. With a disposable test store, CHRONOS_TEST_WRITES=1 node tests/studio-live.mjs tests account isolation and media requests using temporary accounts that are removed at the end. With the app running on port 3044, run node tests/studio-browser.mjs with Chromium and ffmpeg installed to exercise the desktop and mobile flows against simulated account responses.
