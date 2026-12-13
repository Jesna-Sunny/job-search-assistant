# Chrome extension: Capture Job

Sends the job you're viewing on LinkedIn (or most other job sites) to your Job Search Assistant.

- Runs **only when you click it**, and only on the tab you're looking at (`activeTab`).
- Reads what's on the screen. It doesn't scroll, click, crawl or load other pages.
- The job text travels in the part of the link after `#`, which is never sent to a server.
- Nothing is saved until you check the form in the app and press **Save job**.

## Install (free, no Chrome Web Store)

1. Download this `extension` folder (it's part of the project's GitHub repo).
2. In Chrome, open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the `extension` folder.
5. Pin the extension (puzzle icon → pin).
6. Click it, open **App address**, and enter your app's address
   (`http://localhost:3000` locally, or your Vercel URL once it's deployed).

## Use

1. Open a job on LinkedIn.
2. Click the extension. Check the preview.
3. Click **Send to Job Assistant**. Check the fields in the app, then press **Save job**.

If something is missing (job pages change their layout often), select the job description
text on the page with your mouse and click the extension again. Your selection is used as
the description.
