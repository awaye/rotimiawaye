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
})();
