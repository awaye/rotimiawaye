(function () {
  var btn = document.querySelector('.menu-btn');
  var nav = document.getElementById('nav');
  var header = document.querySelector('.site-header');

  function setMenu(open) {
    if (!nav || !btn) return;
    nav.classList.toggle('open', open);
    if (header) header.classList.toggle('menu-open', open);
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? 'Close' : 'Menu';
  }

  if (btn && nav) {
    btn.addEventListener('click', function () {
      setMenu(btn.getAttribute('aria-expanded') !== 'true');
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) setMenu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') setMenu(false);
    });
  }

  // Dark / light theme toggle (defaults to Brand Guide dark mode)
  var themeBtn = document.getElementById('themeToggle');
  var themeMeta = document.querySelector('meta[name="theme-color"]');
  function syncThemeLabel() {
    var cur = document.documentElement.getAttribute('data-theme') || 'dark';
    if (themeBtn) {
      themeBtn.setAttribute('aria-label', cur === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      themeBtn.setAttribute('title', cur === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    }
    if (themeMeta) {
      themeMeta.setAttribute('content', cur === 'dark' ? '#090B0E' : '#FAF9F7');
    }
  }
  syncThemeLabel();
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var cur = document.documentElement.getAttribute('data-theme') || 'dark';
      var next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('rotimi-theme', next); } catch (e) {}
      syncThemeLabel();
    });
  }

  function onScroll() {
    if (header) header.classList.toggle('scrolled', window.scrollY > 16);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  var year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  // The on-page editor is only fetched for someone who opened a page with ?edit.
  var wantsEdit = false;
  try {
    wantsEdit = /(^|[?&])edit(=|&|$)/.test(location.search) || sessionStorage.getItem('rotimi-edit') === '1';
  } catch (e) { wantsEdit = /(^|[?&])edit(=|&|$)/.test(location.search); }
  if (wantsEdit) {
    var v = document.querySelector('meta[name="edit-v"]');
    var s = document.createElement('script');
    s.src = '/assets/edit/edit.js?v=' + (v ? v.content : '0');
    document.body.appendChild(s);
  }

  // Interactive search, pillar filter and copy-link buttons on /governance/guide/
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var guideControls = document.querySelector('[data-guide-controls]');
  if (guideControls) {
    var searchInput = document.getElementById('guide-search');
    var pills = Array.prototype.slice.call(guideControls.querySelectorAll('.guide-pill'));
    var azLinks = Array.prototype.slice.call(guideControls.querySelectorAll('.guide-az a'));
    var cards = Array.prototype.slice.call(document.querySelectorAll('#guide-list .term-card'));
    var countEl = document.getElementById('guide-count');
    var emptyEl = document.getElementById('guide-empty');
    var resetBtn = document.getElementById('guide-reset');
    var activePillar = 'all';

    function applyFilter() {
      var q = (searchInput ? searchInput.value : '').trim().toLowerCase();
      var visible = 0;
      var visibleLetters = {};
      cards.forEach(function (card) {
        var pillarMatch = activePillar === 'all' || card.getAttribute('data-pillar') === activePillar;
        var textMatch = !q || (card.getAttribute('data-search') || '').indexOf(q) !== -1;
        var show = pillarMatch && textMatch;
        card.hidden = !show;
        if (show) {
          visible += 1;
          visibleLetters[card.getAttribute('data-letter')] = true;
        }
      });
      if (countEl) {
        countEl.textContent = 'Showing ' + visible + ' of ' + cards.length + ' terms';
      }
      if (emptyEl) emptyEl.hidden = visible > 0;
      azLinks.forEach(function (a) {
        var ch = a.getAttribute('data-az');
        a.classList.toggle('dim', !visibleLetters[ch]);
      });
    }

    pills.forEach(function (pill) {
      pill.addEventListener('click', function () {
        activePillar = pill.getAttribute('data-pillar') || 'all';
        pills.forEach(function (p) {
          var isAct = p === pill;
          p.classList.toggle('active', isAct);
          p.setAttribute('aria-pressed', String(isAct));
        });
        applyFilter();
      });
    });

    if (searchInput) {
      searchInput.addEventListener('input', applyFilter);
    }

    azLinks.forEach(function (a) {
      a.addEventListener('click', function (e) {
        var ch = a.getAttribute('data-az');
        var target = cards.find(function (c) { return !c.hidden && c.getAttribute('data-letter') === ch; });
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
        }
      });
    });

    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        if (searchInput) searchInput.value = '';
        activePillar = 'all';
        pills.forEach(function (p) {
          var isAll = p.getAttribute('data-pillar') === 'all';
          p.classList.toggle('active', isAll);
          p.setAttribute('aria-pressed', String(isAll));
        });
        applyFilter();
        if (searchInput) searchInput.focus();
      });
    }

    document.querySelectorAll('.term-copy').forEach(function (btnEl) {
      btnEl.addEventListener('click', function () {
        var hash = btnEl.getAttribute('data-copy-anchor') || '';
        var fullUrl = window.location.origin + window.location.pathname + hash;
        var label = btnEl.querySelector('.copy-label');
        if (history.replaceState) {
          history.replaceState(null, '', hash);
        }
        function markCopied() {
          btnEl.classList.add('copied');
          if (label) label.textContent = 'Copied';
          setTimeout(function () {
            btnEl.classList.remove('copied');
            if (label) label.textContent = 'Copy link';
          }, 1800);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(fullUrl).then(markCopied, markCopied);
        } else {
          markCopied();
        }
      });
    });
  }
})();
