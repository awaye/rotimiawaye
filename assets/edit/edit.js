/* On-page editor. Loaded only when someone opens a page with ?edit (see script.js).
 *
 * A signed-in editor can click text and type, and click images to replace them. Everything that
 * can be changed is marked in the page with data-edit="<content file>|<field>" (see templates).
 * Save writes the changed fields back to the content files in GitHub as a single commit, and
 * Netlify then rebuilds the site. The GitHub token lives in sessionStorage only and is sent
 * nowhere except GitHub's API.
 */
(function () {
  'use strict';
  if (window.__rotimiEdit) { return; }
  window.__rotimiEdit = true;

  var FLAG_KEY = 'rotimi-edit';
  var TOKEN_KEY = 'rotimi-edit-token';
  var IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
  var MAX_INPUT_BYTES = 15 * 1024 * 1024;
  var MAX_WIDTH = 2400;

  function meta(name) {
    var m = document.querySelector('meta[name="' + name + '"]');
    return m ? m.content : '';
  }

  var REPO = meta('edit-repo');
  var BRANCH = meta('edit-branch') || 'main';
  var params = new URLSearchParams(location.search);
  // Only local test setups may point the editor at another API or inject a token. On the real site the
  // token can only ever be sent to GitHub.
  var isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var API = (isLocal && params.get('editApi')) || 'https://api.github.com';
  var token = sessionStorage.getItem(TOKEN_KEY) || (isLocal && params.get('editToken')) || '';

  try { sessionStorage.setItem(FLAG_KEY, '1'); } catch (e) { /* private mode: editing still works this page */ }

  var state = {
    editing: false,
    busy: false,
    user: '',
    files: {},     // repo path -> { obj, text }
    fields: [],    // { el, key, file, path, kind, orig }
    changes: {},   // key -> { file, path, value, upload? }
    dom: {}
  };

  /* ---------- small helpers ---------- */

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') { el.textContent = attrs[k]; }
      else if (k.indexOf('on') === 0) { el.addEventListener(k.slice(2), attrs[k]); }
      else { el.setAttribute(k, attrs[k]); }
    });
    (kids || []).forEach(function (c) { if (c) { el.appendChild(c); } });
    return el;
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.onload = resolve; s.onerror = function () { reject(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
  }

  function utf8ToB64(str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    for (var i = 0; i < bytes.length; i++) { bin += String.fromCharCode(bytes[i]); }
    return btoa(bin);
  }

  function b64ToUtf8(b64) {
    var bin = atob(b64.replace(/\s/g, '')), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) { bytes[i] = bin.charCodeAt(i); }
    return new TextDecoder().decode(bytes);
  }

  function blobToB64(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result).split(',')[1]); };
      r.onerror = function () { reject(new Error('Could not read the image.')); };
      r.readAsDataURL(blob);
    });
  }

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Just enough Markdown for the fields that allow it: [links](url), **bold**, *italic*.
  function renderMd(raw) {
    var s = esc(raw);
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]*)\)/g, function (m, t, u) {
      return '<a href="' + u + '"' + (u.indexOf('http') === 0 ? ' rel="noopener"' : '') + '>' + t + '</a>';
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    return s;
  }

  // 'featured.items[2].tag' -> ['featured', 'items', 2, 'tag']
  function parsePath(p) {
    var out = [];
    p.replace(/[^.[\]]+|\[(\d+)\]/g, function (m, idx) { out.push(idx !== undefined ? Number(idx) : m); });
    return out;
  }

  function getPath(obj, toks) {
    var cur = obj;
    for (var i = 0; i < toks.length; i++) {
      if (cur === null || cur === undefined) { return undefined; }
      cur = cur[toks[i]];
    }
    return cur;
  }

  function setPath(obj, toks, value) {
    var cur = obj;
    for (var i = 0; i < toks.length - 1; i++) {
      if (cur[toks[i]] === undefined) { throw new Error('This page has changed since it was loaded. Reload and try again.'); }
      cur = cur[toks[i]];
    }
    cur[toks[toks.length - 1]] = value;
  }

  function dumpYaml(obj, original) {
    var lead = (original.match(/^(?:#.*\n)+/) || [''])[0];   // keep a leading comment block
    return lead + window.jsyaml.dump(obj, { lineWidth: -1, noRefs: true });
  }

  /* ---------- GitHub ---------- */

  function gh(method, path, body) {
    return fetch(API + path, {
      method: method,
      headers: {
        'Authorization': 'Bearer ' + token,
        'Accept': 'application/vnd.github+json',
        'Content-Type': 'application/json'
      },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (res) {
      if (res.status === 204) { return null; }
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error((data && data.message) || ('GitHub error ' + res.status));
          err.status = res.status;
          throw err;
        }
        return data;
      });
    });
  }

  function friendly(err) {
    if (err.status === 401) { return 'Your sign-in has expired. Sign in again.'; }
    if (err.status === 403 || err.status === 404) { return 'This account is not allowed to save changes to the website.'; }
    if (err.status === 409 || err.status === 422) { return 'Someone else saved a change a moment ago. Reload the page and try again.'; }
    return err.message || 'Something went wrong. Nothing was lost; try again.';
  }

  function fetchFile(path, ref) {
    return gh('GET', '/repos/' + REPO + '/contents/' + path + '?ref=' + encodeURIComponent(ref || BRANCH)).then(function (data) {
      var text = b64ToUtf8(data.content);
      return { text: text, obj: window.jsyaml.load(text) };
    });
  }

  /* ---------- interface ---------- */

  var css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = '/assets/edit/edit.css?v=' + (meta('edit-v') || '0');
  document.head.appendChild(css);

  function buildBar() {
    var status = h('span', { id: 'ed-status', role: 'status', 'aria-live': 'polite' });
    var save = h('button', { type: 'button', id: 'ed-save', class: 'ed-primary', text: 'Save changes', disabled: 'disabled', onclick: save_ });
    var discard = h('button', { type: 'button', id: 'ed-discard', text: 'Discard', disabled: 'disabled', onclick: discard_ });
    var exit = h('button', { type: 'button', id: 'ed-exit', text: 'Exit', onclick: exit_ });
    var signin = h('button', { type: 'button', id: 'ed-signin', class: 'ed-primary', text: 'Sign in with GitHub', onclick: signIn });
    var signout = h('button', { type: 'button', id: 'ed-signout', text: 'Sign out', onclick: signOut });
    var bar = h('div', { id: 'ed-bar', role: 'region', 'aria-label': 'Page editor' }, [status, signin, save, discard, signout, exit]);
    document.body.appendChild(bar);
    state.dom = { bar: bar, status: status, save: save, discard: discard, exit: exit, signin: signin, signout: signout };
  }

  function setBar(message, mode) {
    // mode: 'signin' | 'editing' | 'blocked'
    var d = state.dom;
    d.status.textContent = message;
    d.signin.hidden = mode !== 'signin';
    d.save.hidden = mode !== 'editing';
    d.discard.hidden = mode !== 'editing';
    d.signout.hidden = mode === 'signin';
    d.bar.setAttribute('data-mode', mode);
  }

  function toast(message, isError) {
    var t = document.getElementById('ed-toast');
    if (!t) { t = h('div', { id: 'ed-toast', role: 'alert' }); document.body.appendChild(t); }
    t.textContent = message;
    t.className = isError ? 'ed-error' : '';
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, isError ? 9000 : 5000);
  }

  function count() { return Object.keys(state.changes).length; }

  function updateBar() {
    if (!state.editing) { return; }
    var n = count();
    state.dom.status.textContent = n === 0 ? 'Editing. Click any text or image to change it.'
      : n + (n === 1 ? ' change' : ' changes') + ' not saved yet';
    state.dom.save.disabled = n === 0 || state.busy;
    state.dom.discard.disabled = n === 0 || state.busy;
    state.dom.bar.setAttribute('data-count', String(n));
  }

  /* ---------- changes ---------- */

  function valueOf(f) { return state.changes[f.key] ? state.changes[f.key].value : f.orig; }

  function setChange(f, value, upload) {
    if (value === f.orig) {
      delete state.changes[f.key];
      f.el.classList.remove('ed-dirty');
    } else {
      state.changes[f.key] = { file: f.file, path: f.path, value: value, upload: upload };
      f.el.classList.add('ed-dirty');
    }
    updateBar();
  }

  function paintText(f, value) {
    if (f.kind === 'md') { f.el.innerHTML = renderMd(value); } else { f.el.textContent = value; }
  }

  function placeCaretAtEnd(el) {
    var range = document.createRange(), sel = window.getSelection();
    range.selectNodeContents(el); range.collapse(false);
    sel.removeAllRanges(); sel.addRange(range);
  }

  var plaintextOnly = (function () {
    var d = document.createElement('div');
    d.contentEditable = 'plaintext-only';
    return d.contentEditable === 'plaintext-only';
  })();

  function activateText(f) {
    var el = f.el;
    el.classList.add('ed-field');
    el.setAttribute('contenteditable', plaintextOnly ? 'plaintext-only' : 'true');
    el.setAttribute('spellcheck', 'true');
    el.setAttribute('role', 'textbox');
    el.setAttribute('aria-label', 'Edit text');

    el.addEventListener('focus', function () {
      if (f.kind === 'md') { el.textContent = valueOf(f); placeCaretAtEnd(el); }
    });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); el.blur(); }
      if (e.key === 'Escape') { paintText(f, valueOf(f)); el.blur(); }
    });
    el.addEventListener('paste', function (e) {
      e.preventDefault();
      var text = (e.clipboardData || window.clipboardData).getData('text/plain').replace(/\s*\n\s*/g, ' ');
      document.execCommand('insertText', false, text);
    });
    el.addEventListener('blur', function () {
      var raw = (el.innerText || '').replace(/ /g, ' ').replace(/\s*\n\s*/g, ' ').trim();
      if (!raw) {
        toast("This can't be left empty, so the previous text was kept.", true);
        raw = valueOf(f);
      }
      paintText(f, raw);
      setChange(f, raw);
    });
  }

  /* ---------- images ---------- */

  function stamp() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }

  function slug(name) {
    return name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'image';
  }

  function prepareImage(file) {
    if (IMAGE_TYPES.indexOf(file.type) === -1) { return Promise.reject(new Error('Please choose a PNG, JPEG or WebP image.')); }
    if (file.size > MAX_INPUT_BYTES) { return Promise.reject(new Error('That image is over 15 MB. Please choose a smaller one.')); }
    return createImageBitmap(file).then(function (bmp) {
      var ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      if (bmp.width <= MAX_WIDTH && file.size <= 1.5 * 1024 * 1024) { return { blob: file, ext: ext }; }
      var scale = Math.min(1, MAX_WIDTH / bmp.width);
      var canvas = document.createElement('canvas');
      canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
      canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
      return new Promise(function (resolve) {
        canvas.toBlob(function (blob) {
          var real = blob && blob.type === file.type ? ext : (blob && blob.type === 'image/png' ? 'png' : ext);
          resolve({ blob: blob || file, ext: real });
        }, file.type, 0.9);
      });
    });
  }

  function pickFile(cb) {
    var input = h('input', { type: 'file', accept: IMAGE_TYPES.join(','), hidden: 'hidden' });
    input.addEventListener('change', function () { if (input.files[0]) { cb(input.files[0]); } input.remove(); });
    document.body.appendChild(input);
    input.click();
  }

  function closeMenu() { var m = document.getElementById('ed-menu'); if (m) { m.remove(); } }

  function openImageMenu(f, e) {
    closeMenu();
    var replaceBtn = h('button', { type: 'button', text: 'Replace photo', onclick: function () { closeMenu(); replaceImage(f); } });
    var altBtn = f.alt ? h('button', { type: 'button', text: 'Describe photo', onclick: function () { closeMenu(); describeImage(f); } }) : null;
    var menu = h('div', { id: 'ed-menu', role: 'menu' }, [replaceBtn, altBtn]);
    menu.style.left = Math.min(e.clientX, window.innerWidth - 190) + 'px';
    menu.style.top = Math.min(e.clientY, window.innerHeight - 110) + 'px';
    document.body.appendChild(menu);
    replaceBtn.focus();
  }

  function replaceImage(f) {
    pickFile(function (file) {
      prepareImage(file).then(function (res) {
        var repoPath = 'assets/uploads/' + stamp() + '-' + slug(file.name) + '.' + res.ext;
        return blobToB64(res.blob).then(function (b64) {
          f.el.removeAttribute('srcset');
          f.el.src = URL.createObjectURL(res.blob);
          setChange(f, '/' + repoPath, { repoPath: repoPath, base64: b64 });
        });
      }).catch(function (err) { toast(err.message, true); });
    });
  }

  function describeImage(f) {
    var current = valueOf(f.alt);
    var next = window.prompt('Describe this photo for people who cannot see it:', current);
    if (next === null) { return; }
    next = next.trim();
    if (!next) { toast("The description can't be empty.", true); return; }
    f.el.alt = next;
    setChange(f.alt, next);
  }

  function activateImage(f) {
    var el = f.el;
    el.classList.add('ed-image');
    el.setAttribute('tabindex', '0');
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', 'Change this photo');
    el.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openImageMenu(f, e); });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        var r = el.getBoundingClientRect();
        openImageMenu(f, { clientX: r.left + 20, clientY: r.top + 20 });
      }
    });
  }

  /* ---------- discard, save, exit ---------- */

  function discard_() {
    if (!count() || !window.confirm('Discard all unsaved changes on this page?')) { return; }
    state.fields.forEach(function (f) {
      f.el.classList.remove('ed-dirty');
      if (f.type === 'image') {
        f.el.src = f.origSrc;
        if (f.origSrcset) { f.el.setAttribute('srcset', f.origSrcset); }
      } else if (f.type === 'alt') {
        f.imageEl.alt = f.orig;
      } else {
        paintText(f, f.orig);
      }
    });
    state.changes = {};
    updateBar();
    toast('Changes discarded.');
  }

  function pageName() {
    var p = location.pathname.replace(/^\/|\/$/g, '');
    return p || 'home';
  }

  function save_() {
    if (state.busy || !count()) { return; }
    state.busy = true;
    state.dom.save.textContent = 'Saving…';
    updateBar();
    var changes = state.changes;
    var byFile = {}, uploads = [];
    Object.keys(changes).forEach(function (k) {
      var c = changes[k];
      (byFile[c.file] = byFile[c.file] || []).push(c);
      if (c.upload) { uploads.push(c.upload); }
    });
    var head, tree = [];

    gh('GET', '/repos/' + REPO + '/git/ref/heads/' + BRANCH).then(function (ref) {
      head = ref.object.sha;
      return gh('GET', '/repos/' + REPO + '/git/commits/' + head);
    }).then(function (commit) {
      head = { sha: head, tree: commit.tree.sha };
      // Re-read each file at the current head so we never overwrite someone else's edit.
      return Promise.all(Object.keys(byFile).map(function (file) {
        return fetchFile(file, head.sha).then(function (f) {
          byFile[file].forEach(function (c) { setPath(f.obj, parsePath(c.path), c.value); });
          return gh('POST', '/repos/' + REPO + '/git/blobs', { content: dumpYaml(f.obj, f.text), encoding: 'utf-8' })
            .then(function (blob) { tree.push({ path: file, mode: '100644', type: 'blob', sha: blob.sha }); });
        });
      }));
    }).then(function () {
      return Promise.all(uploads.map(function (u) {
        return gh('POST', '/repos/' + REPO + '/git/blobs', { content: u.base64, encoding: 'base64' })
          .then(function (blob) { tree.push({ path: u.repoPath, mode: '100644', type: 'blob', sha: blob.sha }); });
      }));
    }).then(function () {
      return gh('POST', '/repos/' + REPO + '/git/trees', { base_tree: head.tree, tree: tree });
    }).then(function (newTree) {
      return gh('POST', '/repos/' + REPO + '/git/commits', {
        message: 'Edit ' + pageName() + ' page on the page (' + Object.keys(changes).length + ' change' + (Object.keys(changes).length === 1 ? '' : 's') + ')',
        tree: newTree.sha, parents: [head.sha]
      });
    }).then(function (commit) {
      return gh('PATCH', '/repos/' + REPO + '/git/refs/heads/' + BRANCH, { sha: commit.sha });
    }).then(function () {
      state.fields.forEach(function (f) {
        if (state.changes[f.key]) {
          f.orig = state.changes[f.key].value;
          if (f.type === 'image') { f.origSrc = f.el.src; f.origSrcset = ''; }
          f.el.classList.remove('ed-dirty');
        }
      });
      state.changes = {};
      toast('Saved. The live site updates in about a minute.');
    }).catch(function (err) {
      if (err.status === 401) { signOut(); }
      toast(friendly(err), true);
    }).then(function () {
      state.busy = false;
      state.dom.save.textContent = 'Save changes';
      updateBar();
    });
  }

  function exit_() {
    if (count() && !window.confirm('You have unsaved changes. Leave without saving?')) { return; }
    state.changes = {};
    sessionStorage.removeItem(FLAG_KEY);
    var url = new URL(location.href);
    url.searchParams.delete('edit'); url.searchParams.delete('editToken'); url.searchParams.delete('editApi');
    location.href = url.toString();
  }

  function signOut() {
    sessionStorage.removeItem(TOKEN_KEY);
    token = '';
    var url = new URL(location.href);
    url.searchParams.delete('editToken');
    history.replaceState(null, '', url.toString());
    location.reload();
  }

  window.addEventListener('beforeunload', function (e) {
    if (count()) { e.preventDefault(); e.returnValue = ''; }
  });

  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's' && state.editing) { e.preventDefault(); save_(); }
  });

  document.addEventListener('click', function (e) {
    if (!state.editing) { return; }
    var menu = document.getElementById('ed-menu');
    if (menu && !menu.contains(e.target)) { closeMenu(); }
    // Links in the page content must not navigate while editing. Navigation and footer still work.
    var a = e.target.closest ? e.target.closest('a') : null;
    if (a && !a.closest('.site-header') && !a.closest('.site-footer') && !a.closest('#ed-bar')) { e.preventDefault(); }
  }, true);

  /* ---------- sign-in ---------- */

  function signIn() {
    var popup = window.open('/api/auth?provider=github&site_id=' + encodeURIComponent(location.hostname) + '&scope=repo',
      'github-signin', 'width=620,height=760');
    if (!popup) { toast('Allow pop-ups for this site, then try again.', true); return; }
    var okPrefix = 'authorization:github:success:', badPrefix = 'authorization:github:error:';
    function onMessage(e) {
      if (e.origin !== location.origin) { return; }
      var d = e.data;
      if (d === 'authorizing:github') { e.source.postMessage('authorizing:github', location.origin); return; }
      if (typeof d !== 'string') { return; }
      if (d.indexOf(okPrefix) === 0) {
        window.removeEventListener('message', onMessage);
        try { token = JSON.parse(d.slice(okPrefix.length)).token; } catch (err) { toast('Sign-in failed. Try again.', true); return; }
        sessionStorage.setItem(TOKEN_KEY, token);
        start();
      } else if (d.indexOf(badPrefix) === 0) {
        window.removeEventListener('message', onMessage);
        var msg = 'Sign-in failed.';
        try { msg = JSON.parse(d.slice(badPrefix.length)).message || msg; } catch (err) { /* keep default */ }
        toast(msg, true);
      }
    }
    window.addEventListener('message', onMessage);
  }

  /* ---------- start ---------- */

  function collect() {
    var specs = [];
    document.querySelectorAll('[data-edit]').forEach(function (el) {
      var parts = el.getAttribute('data-edit').split('|');
      specs.push({ type: 'text', el: el, file: parts[0], path: parts[1], kind: el.getAttribute('data-kind') || 'text' });
    });
    document.querySelectorAll('[data-edit-image]').forEach(function (el) {
      var parts = el.getAttribute('data-edit-image').split('|');
      var spec = { type: 'image', el: el, file: parts[0], path: parts[1], kind: 'image' };
      var altAttr = el.getAttribute('data-edit-alt');
      if (altAttr) { var a = altAttr.split('|'); spec.altFile = a[0]; spec.altPath = a[1]; }
      specs.push(spec);
    });
    return specs;
  }

  function activate(specs) {
    var files = {};
    specs.forEach(function (s) { files[s.file] = true; if (s.altFile) { files[s.altFile] = true; } });
    return Promise.all(Object.keys(files).map(function (file) {
      return fetchFile(file).then(function (f) { state.files[file] = f; });
    })).then(function () {
      specs.forEach(function (s) {
        var orig = getPath(state.files[s.file].obj, parsePath(s.path));
        if (typeof orig !== 'string') { return; }   // not a plain field on this page: leave it alone
        var f = { el: s.el, key: s.file + '|' + s.path, file: s.file, path: s.path, kind: s.kind, type: s.type, orig: orig };
        if (s.type === 'image') {
          f.origSrc = s.el.src; f.origSrcset = s.el.getAttribute('srcset') || '';
          if (s.altFile) {
            var altOrig = getPath(state.files[s.altFile].obj, parsePath(s.altPath));
            if (typeof altOrig === 'string') {
              f.alt = { el: s.el, imageEl: s.el, key: s.altFile + '|' + s.altPath, file: s.altFile, path: s.altPath, kind: 'text', type: 'alt', orig: altOrig };
              state.fields.push(f.alt);
            }
          }
          activateImage(f);
        } else {
          activateText(f);
        }
        state.fields.push(f);
      });
    });
  }

  function start() {
    if (!token) { setBar('Sign in with GitHub to edit this page.', 'signin'); return; }
    setBar('Checking your access…', 'blocked');
    var specs = collect();
    if (!specs.length) {
      setBar('This page cannot be edited directly yet.', 'blocked');
      var link = h('a', { href: '/admin/', text: 'Open the full editor' });
      state.dom.status.appendChild(document.createTextNode(' '));
      state.dom.status.appendChild(link);
      return;
    }
    Promise.all([gh('GET', '/user'), gh('GET', '/repos/' + REPO)]).then(function (res) {
      state.user = res[0].login;
      if (!res[1].permissions || !res[1].permissions.push) {
        setBar('Signed in as ' + state.user + ', but this account is not allowed to edit the website. Ask for access.', 'blocked');
        return null;
      }
      return window.jsyaml ? null : loadScript('/assets/edit/js-yaml.min.js');
    }).then(function () {
      if (state.dom.bar.getAttribute('data-mode') === 'blocked' && /not allowed/.test(state.dom.status.textContent)) { return; }
      return activate(specs).then(function () {
        state.editing = true;
        document.documentElement.classList.add('is-editing');
        setBar('', 'editing');
        updateBar();
      });
    }).catch(function (err) {
      if (err.status === 401) {
        sessionStorage.removeItem(TOKEN_KEY); token = '';
        setBar('Your sign-in has expired. Sign in again.', 'signin');
      } else {
        setBar(friendly(err), 'blocked');
      }
    });
  }

  function init() {
    buildBar();
    if (!REPO) { setBar('Editing is not set up on this site.', 'blocked'); return; }
    start();
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', init); } else { init(); }
})();
