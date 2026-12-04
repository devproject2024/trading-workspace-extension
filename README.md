# Trading Workspace Chrome extension

Requires Chrome 116 or newer. Download this repository through Code > Download ZIP, extract it, then load the extracted folder in chrome://extensions using Developer mode > Load unpacked. Reload ChatGPT after installation or updating.

Open the extension from the Chrome toolbar or the Trading Notes button above the ChatGPT composer. Controls run in Chrome's side panel, isolated from the page's clipboard and keyboard handlers.

In the Windows app, Settings > Copy pairing key copies your local pairing key. Paste it under Connect Windows app and choose Pair. Select or create a batch, review messages, and export using Send to Notes, Markdown or PDF.

Refresh chat rescans loaded conversation messages, including offscreen content and alternate turn markup. Messages not loaded by ChatGPT must first be loaded in the conversation. Switching conversations requires a fresh review before export.

Use **Send entire chat to Notes** to collect the conversation as you would by scrolling from top to bottom. The capture assembles the turns in order and restores your scroll position. **Download full page HTML** saves the same capture as a file. When there are no recognized turns, the extension exports the loaded main content. Only turns the website mounts during capture can be included.

If the message list is empty, highlight posted text in the ChatGPT tab and choose **Capture highlighted text** to send that excerpt to Notes. When Notes is unavailable the excerpt downloads as HTML.

**Capture with Chrome** uses Chrome’s page snapshot, including embedded HTML frames included in the snapshot. Choose **HTML file** for an offline document or **Send to Notes** to save the result locally. Full-page actions also use this capture when the message picker finds zero turns. Snapshots contain the content Chrome has loaded and preserve supported widgets as static content.

**Capture page as shown** saves screenshots in Notes, with the colors, response boxes, and visible frame content as they appeared in Chrome. Open the side panel using the extension icon in Chrome’s toolbar to grant screenshot access. Keep ChatGPT in the active tab while the extension scrolls and captures. If the Windows bridge is unavailable, the capture downloads as an HTML file containing the screenshots. An embedded frame with its own inaccessible scrollbar contributes the part visible on the page.

If an export fails, reproduce the issue and choose **Download log**. The log contains recent operation timestamps, error codes, and structural counts such as message markers and frames. It excludes chat content, note titles, URLs, and pairing keys.

SVGs and canvases become image snapshots. SVG code also gets a preview when valid. Quiz labels, choices, tables and code remain readable. Inaccessible embeds can receive a visible snapshot when on screen and Chrome's activeTab permission is granted through the toolbar icon. Some protected content can only be opened in the source chat. Imports preserve static content, while the source link retains access to original interactions.

The extension follows the system light/dark setting, uses the supplied cream/orange and warm dark palette, and bundles Bricolage Grotesque, Inter and JetBrains Mono with their font licenses. There is no package-manager build step.
