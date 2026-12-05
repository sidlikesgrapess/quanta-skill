# quanta: a Claude Code skill for BITS Goa's Quanta LMS

A [Claude Code](https://claude.com/claude-code) skill that lets Claude use [Quanta](https://quanta.bits-pilani.ac.in) (BITS Goa's Moodle) for you through the **built-in browser** of the Claude desktop app:

- **Announcements**: "any new announcements?" checks every current course; it can also summarise one course's threads with their attachments.
- **Exam syllabus**: "what's the compre syllabus for EIIT?" reads the whole announcement thread (later replies often change the portion) and the handout, then maps the portion to the course's lectures and tutorials.
- **Downloads into folders**: course files go to `~/Quanta/<COURSE>/` sorted into `Lectures`, `Tutorials`, `PYQs`, `Handouts`, `Labs` and `Misc`. Files you already have are skipped and nothing is overwritten.
- **Sign-in**: if you're logged out, it clicks "Login via BITS Gmail" using the Google account already signed in to the browser pane. It never types a password and stops for 2-step codes or anything unusual.

It only reads and downloads. It never posts, submits or changes anything on Quanta.

## How it works

Quanta has Moodle's web-service tokens switched off, so there's no official API. Instead, the skill runs Moodle's own internal AJAX API (`/lib/ajax/service.php`) from inside your signed-in Quanta page. Your password and cookies never leave the browser.

Downloads are real clicks on file links. The browser saves each file into the session's working folder (or shows a Save dialog, depending on your system), and `scripts/collect.py` moves it into the right course and category folder. If computer use is enabled, Claude fills in the Save dialog with the final path directly.

## Requirements

- The **Claude desktop app** (Code tab) with browser tools on.
- A BITS Goa Quanta account, signed in once in the app's browser pane. Google sign-in with your `@goa.bits-pilani.ac.in` account works.
- Python 3 (for `collect.py`).
- Optional: **Computer use** enabled in the app's Settings, so Claude can confirm Save dialogs for you.

## Install

```bash
git clone https://github.com/sidlikesgrapess/quanta-skill ~/.claude/skills/quanta
```

That's it. The skill is available in every Claude Code session. Just ask, for example:

- "check quanta announcements"
- "what's the syllabus for the ML compre? download the files for it"
- "download all lecture slides for INSTR F311"

Or type `/quanta`.

## Files

| File | What it does |
|---|---|
| `SKILL.md` | Instructions Claude follows |
| `scripts/qapi.js` | Helpers injected into the Quanta page (courses, contents, announcements, posts, file links) |
| `scripts/collect.py` | Waits for downloads and moves them into `~/Quanta/<course>/<category>/` |

## Disclaimer

Unofficial and not affiliated with BITS Pilani. It uses only your own logged-in session at normal browsing pace. Use it in line with the institute's IT policies.
