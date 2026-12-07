(function () {
  var btn = document.querySelector('.menu-btn');
  var nav = document.getElementById('nav');

  function setMenu(open) {
    nav.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? 'Close' : 'Menu';
  }

  btn.addEventListener('click', function () {
    setMenu(btn.getAttribute('aria-expanded') !== 'true');
  });
  nav.addEventListener('click', function (e) {
    if (e.target.closest('a')) setMenu(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') setMenu(false);
  });

  var header = document.querySelector('.site-header');
  function onScroll() { header.classList.toggle('scrolled', window.scrollY > 24); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  var year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  // Fade list items in as they scroll into view. Content stays visible without JS.
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce && 'IntersectionObserver' in window) {
    var targets = document.querySelectorAll('.rows > li, .feature-list > li, .plain > li, .values > li, .clients > li');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('in');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.12 });
    targets.forEach(function (el) {
      el.classList.add('reveal');
      io.observe(el);
    });
  }

  // The on-page editor is only fetched for someone who opened a page with ?edit.
  // Everyone else downloads nothing extra.
  var wantsEdit = false;
  try {
    wantsEdit = /(^|[?&])edit(=|&|$)/.test(location.search) || sessionStorage.getItem('rotimi-edit') === '1';
  } catch (e) { /* storage blocked: only ?edit works */ wantsEdit = /(^|[?&])edit(=|&|$)/.test(location.search); }
  if (wantsEdit) {
    var v = document.querySelector('meta[name="edit-v"]');
    var s = document.createElement('script');
    s.src = '/assets/edit/edit.js?v=' + (v ? v.content : '0');
    document.body.appendChild(s);
  }

  // Interactive search, pillar filter and copy-link buttons on /governance/guide/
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
