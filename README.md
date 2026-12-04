# Trading Workspace Chrome extension

Requires Chrome 116 or newer. Download this repository through Code > Download ZIP, extract it, then load the extracted folder in chrome://extensions using Developer mode > Load unpacked. Reload ChatGPT after installation or updating.

Open the extension from the Chrome toolbar or the Trading Notes button above the ChatGPT composer. Controls run in Chrome's side panel, isolated from the page's clipboard and keyboard handlers.

In the Windows app, Settings > Copy pairing key copies your local pairing key. Paste it under Connect Windows app and choose Pair. Select or create a batch, review messages, and export using Send to Notes, Markdown or PDF.

Refresh chat rescans loaded conversation messages, including offscreen content and alternate turn markup. Messages not loaded by ChatGPT must first be loaded in the conversation. Switching conversations requires a fresh review before export.

**Send entire chat to Notes** scrolls through the conversation and saves screenshots with the rendered colors, response boxes, and visible frame content. Checking **Capture full chat page** and exporting to **Send to Notes** does the same. Open the side panel using the extension icon in Chrome’s toolbar to grant screenshot access. Keep ChatGPT in the active tab while it captures. If the Windows bridge is unavailable, the capture downloads as an HTML file containing the screenshots. A frame with its own inaccessible scrollbar contributes the portion visible on the page.

If the message list is empty, highlight posted text in the ChatGPT tab and choose **Capture highlighted text** to send that excerpt to Notes. When Notes is unavailable the excerpt downloads as HTML.

**Export page as text** uses Chrome’s page snapshot to build a document, including embedded HTML frames and supported widgets as static content. **Download full page HTML** saves a reformatted HTML document. Both include only content Chrome has loaded.

If an export fails, reproduce the issue and choose **Download log**. The log contains recent operation timestamps, error codes, and structural counts such as message markers and frames. It excludes chat content, note titles, URLs, and pairing keys.

SVGs and canvases become image snapshots. SVG code also gets a preview when valid. Quiz labels, choices, tables and code remain readable. Inaccessible embeds can receive a visible snapshot when on screen and Chrome's activeTab permission is granted through the toolbar icon. Some protected content can only be opened in the source chat. Imports preserve static content, while the source link retains access to original interactions.

The extension follows the system light/dark setting, uses the supplied cream/orange and warm dark palette, and bundles Bricolage Grotesque, Inter and JetBrains Mono with their font licenses. There is no package-manager build step.
