// Quanta (Moodle) helpers. Paste this whole file into javascript_tool on any
// quanta.bits-pilani.ac.in page while signed in. It defines window.Q and
// returns the list of helpers. Re-inject after every page navigation.
// Every helper is async and returns small JSON, never file bytes.
window.Q = (() => {
  const strip = (h) => { const d = document.createElement('div'); d.innerHTML = h || ''; return d.innerText.replace(/\n{3,}/g, '\n\n').trim(); };
  const fileOf = (u) => decodeURIComponent(u.split('?')[0].split('/').pop());

  async function call(methodname, args) {
    const r = await fetch('/lib/ajax/service.php?sesskey=' + M.cfg.sesskey, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([{ index: 0, methodname, args }]),
    });
    const j = await r.json();
    if (j[0].error) throw new Error(methodname + ': ' + (j[0].exception?.errorcode || j[0].exception?.message || 'error'));
    return j[0].data;
  }

  // Enrolled courses. classification: 'inprogress' | 'past' | 'future' | 'all'
  async function courses(classification = 'inprogress') {
    const d = await call('core_course_get_enrolled_courses_by_timeline_classification',
      { classification, limit: 0, offset: 0, sort: 'fullname' });
    return d.courses.map(c => ({ id: c.id, name: strip(c.fullname), short: c.shortname }));
  }

  // Course outline: sections with their activities (resource, folder, url, page, forum, ...).
  async function contents(courseid) {
    const s = JSON.parse(await call('core_courseformat_get_state', { courseid }));
    const cms = Object.fromEntries(s.cm.map(c => [c.id, c]));
    return s.section.map(sec => ({
      section: strip(sec.title),
      items: (sec.cmlist || []).map(id => cms[id]).filter(Boolean)
        .map(c => ({ cmid: +c.id, name: strip(c.name), mod: c.module })),
    }));
  }

  // Resolve a 'resource' activity to its real file URL and filename (HEAD only, no download).
  async function resolve(cmid) {
    const r = await fetch('/mod/resource/view.php?id=' + cmid + '&redirect=1', { method: 'HEAD' });
    if (r.url.includes('/pluginfile.php/')) return { cmid, url: r.url.split('?')[0], filename: fileOf(r.url), type: r.headers.get('content-type') };
    // Some resources are shown embedded in a page: find the pluginfile link in it.
    const h = await (await fetch('/mod/resource/view.php?id=' + cmid)).text();
    const m = h.match(/https:\/\/quanta\.bits-pilani\.ac\.in\/pluginfile\.php\/[^"'<>\s]+/);
    return m ? { cmid, url: m[0].split('?')[0], filename: fileOf(m[0]) } : { cmid, error: 'no file found' };
  }

  // Files inside a 'folder' activity.
  async function folderFiles(cmid) {
    const h = await (await fetch('/mod/folder/view.php?id=' + cmid)).text();
    const doc = new DOMParser().parseFromString(h, 'text/html');
    const urls = [...new Set([...doc.querySelectorAll('a[href*="/pluginfile.php/"]')].map(a => a.href.split('?')[0]))];
    return urls.map(url => ({ url, filename: fileOf(url) }));
  }

  // Text and links of a 'page' or 'url' activity.
  async function page(cmid, mod = 'page') {
    const h = await (await fetch(`/mod/${mod}/view.php?id=${cmid}`)).text();
    const doc = new DOMParser().parseFromString(h, 'text/html');
    const main = doc.querySelector('[role=main]') || doc.body;
    return {
      text: main.innerText.replace(/\n{3,}/g, '\n\n').trim().slice(0, 6000),
      links: [...main.querySelectorAll('a[href]')].map(a => ({ text: a.innerText.trim(), href: a.href }))
        .filter(l => l.href.startsWith('http') && !l.href.includes('#')).slice(0, 60),
    };
  }

  // Latest discussions in a course's Announcements forum (or another forum by cmid).
  async function announcements(courseid, { forumCmid, limit = 10 } = {}) {
    if (!forumCmid) {
      const secs = await contents(courseid);
      const forums = secs.flatMap(s => s.items).filter(i => i.mod === 'forum');
      const f = forums.find(i => /announce|news/i.test(i.name)) || forums[0];
      if (!f) return { courseid, error: 'no forum' };
      forumCmid = f.cmid;
    }
    const h = await (await fetch('/mod/forum/view.php?id=' + forumCmid)).text();
    const doc = new DOMParser().parseFromString(h, 'text/html');
    const rows = [...doc.querySelectorAll('[data-region="discussion-list-item"]')].slice(0, limit);
    return {
      courseid, forumCmid,
      discussions: rows.map(t => ({
        id: +t.dataset.discussionid,
        title: (t.querySelector('a[href*="discuss.php"]')?.innerText || '').trim(),
        unread: !!t.querySelector('[data-region="unread-count"], .badge-primary, .unread'),
        summary: t.innerText.replace(/\s+/g, ' ').replace(/Star this discussion.*/, '').trim().slice(0, 160),
      })),
    };
  }

  // All posts of a discussion, oldest first, with attachments and links.
  async function posts(discussionid) {
    const d = await call('mod_forum_get_discussion_posts', { discussionid, sortby: 'created', sortdirection: 'ASC' });
    return d.posts.map(p => {
      const div = document.createElement('div'); div.innerHTML = p.message || '';
      return {
        id: p.id, subject: p.subject, author: p.author?.fullname,
        date: new Date(p.timecreated * 1000).toLocaleString('en-IN'),
        unread: p.unread, text: strip(p.message).slice(0, 4000),
        attachments: (p.attachments || []).map(a => ({ filename: a.filename, url: a.url.split('?')[0] })),
        links: [...div.querySelectorAll('a[href]')].map(a => ({ text: a.innerText.trim(), href: a.href })),
      };
    });
  }

  // Put download links on the page for the files to fetch. Then click each
  // "QDL n" link with the browser's own click (computer left_click by ref).
  // A script-triggered click or navigation does NOT save files; a real click does.
  // files: [{url, filename}] with pluginfile URLs.
  function stage(files) {
    document.getElementById('qdl-panel')?.remove();
    const p = document.createElement('div');
    p.id = 'qdl-panel';
    p.style.cssText = 'position:fixed;top:56px;left:8px;z-index:99999;max-height:80vh;overflow:auto;background:#fff;border:2px solid #c96442;border-radius:8px;padding:6px;font:13px sans-serif';
    files.forEach((f, i) => {
      const a = document.createElement('a');
      a.href = f.url.split('?')[0] + '?forcedownload=1';
      a.textContent = `QDL ${i + 1}: ${f.filename}`;
      a.style.cssText = 'display:block;padding:4px 6px;color:#c96442';
      p.appendChild(a);
    });
    document.body.appendChild(p);
    return files.length;
  }
  function unstage() { document.getElementById('qdl-panel')?.remove(); return true; }

  return { call, courses, contents, resolve, folderFiles, page, announcements, posts, stage, unstage };
})();
Object.keys(window.Q);
