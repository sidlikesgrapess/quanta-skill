---
name: quanta
description: BITS Goa Quanta LMS (quanta.bits-pilani.ac.in, Moodle) through the in-app browser. Use when the user asks about Quanta, course announcements, what's new in a course, the syllabus/portion for a quiz, test, midsem or compre, or wants course PDFs (lectures, tutorials, PYQs, handouts) downloaded and organised into folders.
---

# Quanta

Quanta is BITS Goa's Moodle site. Its official web-service API (tokens) is switched off, so everything goes through the user's signed-in session in the **built-in browser** (`mcp__Claude_Browser__*`), using Moodle's own internal AJAX API from inside the page. Never ask for, read or copy the user's password, cookies or `sesskey` out of the page.

Files go to `~/Quanta/<COURSE SHORT>/<Category>/` (for example `~/Quanta/EEE G513/Lectures/`) unless the user names another root.

## Step 0: permissions first (always, before anything else)

1. **Site approval.** Open Quanta straight away: `preview_start` with `url: "https://quanta.bits-pilani.ac.in/my/"` (or `navigate` the existing Quanta tab). If the pane asks the user to approve the site, say so in one line ("Approve quanta.bits-pilani.ac.in in the browser pane, 'always' if offered") and wait. Never approve it yourself.
2. **Computer use (Portal).** If `mcp__computer-use__request_access` exists (load with ToolSearch `computer-use`), call it once with `apps: ["Portal"]` and a reason like "Confirm the Save dialog for each Quanta file and save it straight into the right ~/Quanta folder". If it errors or is denied, carry on: the user then clicks OK in each Save dialog themselves (see Step 5 of downloading).
3. **Signed in?** If the URL ends up on `/login/` (title "Log in to the site"), sign in through Google. This uses the Google account already signed in to the pane and never a password:
   1. `find` "Login via BITS Gmail" and `left_click` it. Ignore the username/password form on the same page.
   2. Often Google signs straight in and lands back on Quanta with no chooser: check the tab URL first. Only if the Google account chooser (`accounts.google.com`) shows, `find` the account whose email ends in `@goa.bits-pilani.ac.in` and click it. If there is exactly one such account, pick it; if there are several, ask which one.
   3. Wait for the redirect back to `quanta.bits-pilani.ac.in` and check the page is no longer `/login/`.
   **Stop and hand over to the user** (check with `tabs_context` that the pane is displayed, then ask them to finish in the pane) if Google asks for a password, a 2-step code or phone prompt, shows a consent or permissions screen, shows no `@goa.bits-pilani.ac.in` account, or anything other than a plain account chooser appears. Never type credentials, never "Use another account", never sign out.

## Step 1: load the helpers

Read `scripts/qapi.js` (next to this file) and run its full text with `javascript_tool` on the Quanta tab. It defines `window.Q`. **Re-run it after any navigation** (a page load wipes it). Then call helpers as `await Q.x(...)` in later `javascript_tool` calls:

| Helper | Returns |
|---|---|
| `Q.courses(cls='inprogress')` | `[{id, name, short}]`; `cls` can be `past`, `all` |
| `Q.contents(courseid)` | `[{section, items:[{cmid, name, mod}]}]`; `mod` is resource, folder, url, page, forum, assign, quiz… |
| `Q.resolve(cmid)` | for a `resource`: `{url, filename, type}` (HEAD only, no download) |
| `Q.folderFiles(cmid)` | for a `folder`: `[{url, filename}]` |
| `Q.page(cmid, 'page'|'url')` | text and links of a page/url activity |
| `Q.announcements(courseid, {limit})` | latest discussions `[{id, title, unread, summary}]` in the course's Announcements forum |
| `Q.posts(discussionid)` | every post: `{subject, author, date, text, attachments:[{filename,url}], links}` |
| `Q.stage(files)` / `Q.unstage()` | put / remove "QDL n" download links on the page |
| `Q.call(method, args)` | raw Moodle AJAX call (only AJAX-enabled functions work; `mod_forum_get_forum_discussions` does not) |

Match a course the user names ("ML", "VLSI", "EEE G513") against `name` and `short` from `Q.courses()`. If two match, ask.

## Task: check announcements

- One course: `Q.announcements(id)`, then `Q.posts(id)` for the new or relevant threads.
- "Any new announcements?": run `Q.announcements` for every in-progress course in one `javascript_tool` call (`Promise.all`), with `limit: 5`.
- Report per course, newest first: thread title, date of the latest post, a one-line gist and any attachments or deadlines. Lead with unread threads. Keep it short. Offer to download the attachments.

## Task: syllabus or portion for a quiz/test/exam

1. Find the thread in the announcements (titles like Quiz, Test 1, Midsem, Compre, Comprehensive Exam, Syllabus, Portion) and read **every** post with `Q.posts`. Later replies often change the portion.
2. Also check the course's Handout (usually a resource named Handout in the General section) if the announcement points to it or gives lecture numbers.
3. Summarise: date/time and duration if given, format (open/closed book), the topics or lecture range, and the files referenced.
4. Map that portion to course files: `Q.contents`, then pick the lectures, tutorials and worksheets that cover those topics plus any attachments in the thread. Show the list with proposed categories, then download (next task). External links (for example another university's past papers) are listed for the user; don't download from outside sites unless asked.

## Task: download files

1. **Build the list.** For each item: `resource` → `Q.resolve(cmid)`; `folder` → `Q.folderFiles(cmid)`; forum attachments come from `Q.posts`. Do this in one `javascript_tool` call with `Promise.all`. Skip non-files (quiz, assign, url) unless asked.
2. **Categorise** each file into one folder. Use judgement on the activity name, filename and section:
   - `Lectures`: lecture, lec, slides, notes, chapter, module, class
   - `Tutorials`: tutorial, tut, worksheet, practice, problem set, exercise, assignment questions
   - `PYQs`: previous year, PYQ, past paper, question paper, old midsem/compre/quiz/test papers, "QP"
   - `Handouts`: handout, syllabus, course plan, evaluation scheme
   - `Labs`: lab, experiment, code, dataset
   - `Misc`: seating, schedules, anything else
   Confirm the plan with the user only if it is large (more than ~25 files) or ambiguous. Otherwise go ahead.
3. **Skip files you already have**: `ls "~/Quanta/<course>/<cat>/"` and drop matching filenames unless the user wants a refresh.
4. **Note the start time**: `date +%s` with Bash.
5. **Stage and click.** `Q.stage(files)` (each `{url, filename}`), then `find` with query `QDL` to get the refs, then click each ref with `computer` `left_click`. Use `browser_batch` for many clicks. Only a real click saves a file. A script `a.click()`, a blob link or `navigate` to the file saves nothing. The file is saved under the **server's filename** into the **session's working directory** (Bash `pwd`), not ~/Downloads, and it may take a few seconds to appear.
   - **Save dialog ("Portal").** On some setups (for example Linux with xdg-desktop-portal) each download opens a system Save dialog, which the user would otherwise confirm by hand for every file. If computer use was granted for `Portal` in Step 0, handle it per file: click one link, `screenshot`, and in the dialog put the **full destination path** in the filename field (`~/Quanta/<COURSE SHORT>/<Category>/<filename>`, written out as an absolute path; run `mkdir -p` for the folder first). Select the existing text with `ctrl+a`, `type` the path, press `Return`, then `screenshot` to check the dialog closed (if it asks to replace an existing file, cancel and skip it). Files saved this way are already in place, so leave them out of `collect.py`. Without computer use, tell the user once that each file needs one OK in the Save dialog, then do clicks one at a time.
   - Within one batch, filenames must be unique (e.g. several `Slides.pdf`). Click the duplicates in a second round after collecting the first.
6. **Collect.** Run
   ```bash
   python3 ~/.claude/skills/quanta/scripts/collect.py --from "$PWD" --since <start> --root ~/Quanta \
     --item "<COURSE SHORT>|<Category>|<filename>" ...
   ```
   It waits for each download to finish, moves it into place, avoids overwriting (adds " (2)") and drops exact duplicates of files already there. It prints one JSON line per file.
7. `Q.unstage()`. Report what was saved where (folder paths, counts per category) and anything that failed. If a file never arrived, click its link once more and collect again before giving up.

## Notes

- Course short names look like `EEE G513`, `INSTR F313`. Use `short` for the folder name. If a course appears twice (for example an `EQ` equivalence listing and the main one), use the one that actually has the content.
- `core_courseformat_get_state` returns a JSON string, which `Q.contents` already parses.
- Moodle forum attachment URLs end in `?forcedownload=1`, and `Q.stage` adds it to every link.
- Never post, reply, submit, mark or change anything on Quanta: this skill only reads and downloads.
