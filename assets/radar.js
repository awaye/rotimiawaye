(function () {
  var overviewPanel = document.querySelector('[data-radar-overview="true"]');
  var feedList = document.getElementById('radar-feed-list');
  var vidLib = document.getElementById('radar-video-library');
  if (!overviewPanel && !feedList && !vidLib) return;

  var state = {
    tab: 'feed',
    newsLoaded: false,
    dirLoaded: false,
    newsData: { updated_at: null, videos: [], items: [], directory_additions: [] },
    dirBaseline: [],
    feedTopic: 'all',
    feedRegion: 'all',
    feedQuery: '',
    feedLimit: 12,
    vidTopic: 'all',
    vidQuery: '',
    vidLimit: 12,
    dirGroup: 'all',
    dirAttr: 'all',
    dirRegion: 'all',
    dirQuery: '',
    dirLimit: 30
  };

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function withUtm(rawUrl) {
    if (!rawUrl) return '';
    try {
      var u = new URL(rawUrl);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      u.searchParams.set('utm_source', 'rotimiawaye.com');
      u.searchParams.set('utm_medium', 'radar');
      return u.toString();
    } catch (e) {
      return '';
    }
  }

  function formatDayHeading(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 'Recent';
    var today = new Date();
    var todayStr = today.toISOString().slice(0, 10);
    var yest = new Date(today.getTime() - 86400000).toISOString().slice(0, 10);
    var parts = isoDate.split('-');
    var d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
    var label = d.toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC'
    });
    if (isoDate === todayStr) return 'Today \u00b7 ' + label;
    if (isoDate === yest) return 'Yesterday \u00b7 ' + label;
    return label;
  }

  function formatShortDate(iso) {
    if (!iso) return '';
    try {
      var d = new Date(iso.length === 10 ? iso + 'T12:00:00Z' : iso);
      return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    } catch (e) {
      return iso;
    }
  }

  function topicClass(topic) {
    var t = String(topic || '').toLowerCase();
    if (t.indexOf('education') !== -1) return 'topic-edu';
    if (t.indexOf('safety') !== -1) return 'topic-safety';
    if (t.indexOf('policy') !== -1) return 'topic-policy';
    return 'topic-gov';
  }

  function renderVideoCard(v) {
    return '<article class="radar-video-card' + (v.featured ? ' is-pinned' : '') + '">' +
      '<div class="radar-video-player" data-yt-id="' + esc(v.youtube_id) + '" data-yt-title="' + esc(v.title) + '">' +
        '<button type="button" class="radar-yt-facade" aria-label="Play video: ' + esc(v.title) + '">' +
          '<img src="https://i.ytimg.com/vi/' + esc(v.youtube_id) + '/hqdefault.jpg" alt="' + esc(v.title) + '" loading="lazy">' +
          '<span class="radar-yt-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24"><polygon points="6,4 20,12 6,20" fill="currentColor"/></svg></span>' +
          (v.duration ? '<span class="radar-yt-dur">' + esc(v.duration) + '</span>' : '') +
        '</button>' +
      '</div>' +
      '<div class="radar-video-card-body">' +
        '<div class="radar-story-meta">' +
          (v.featured ? '<span class="pillar-tag radar-pinned-tag">Pinned</span>' : '') +
          '<span class="pillar-tag ' + topicClass(v.topic) + '">' + esc(v.topic || 'AI Governance') + '</span>' +
          (v.channel ? '<span class="radar-source">' + esc(v.channel) + '</span>' : '') +
          (v.published_date ? '<span class="radar-region-tag">' + esc(formatShortDate(v.published_date)) + '</span>' : '') +
        '</div>' +
        '<h3><a href="' + esc(v.url) + '" target="_blank" rel="noopener">' + esc(v.title) + '</a></h3>' +
        (v.summary ? '<p class="radar-summary">' + esc(v.summary) + '</p>' : '') +
        '<a class="radar-read-link" href="' + esc(v.url) + '" target="_blank" rel="noopener">Watch on YouTube \u2197</a>' +
      '</div>' +
    '</article>';
  }

  function renderFeaturedVideo(v, label, headingTag) {
    var tag = headingTag || 'h2';
    return '<div class="radar-video-band">' +
      '<div class="radar-video-featured">' +
        '<div class="radar-video-player" data-yt-id="' + esc(v.youtube_id) + '" data-yt-title="' + esc(v.title) + '">' +
          '<button type="button" class="radar-yt-facade" aria-label="Play video: ' + esc(v.title) + '">' +
            '<img src="https://i.ytimg.com/vi/' + esc(v.youtube_id) + '/hqdefault.jpg" alt="' + esc(v.title) + '" loading="eager">' +
            '<span class="radar-yt-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28"><polygon points="6,4 20,12 6,20" fill="currentColor"/></svg></span>' +
            (v.duration ? '<span class="radar-yt-dur">' + esc(v.duration) + '</span>' : '') +
          '</button>' +
        '</div>' +
        '<div class="radar-video-copy">' +
          '<p class="radar-eyebrow">' + esc(label || 'Pinned briefing') + '</p>' +
          '<' + tag + '><a href="' + esc(v.url) + '" target="_blank" rel="noopener">' + esc(v.title) + '</a></' + tag + '>' +
          (v.summary ? '<p class="muted">' + esc(v.summary) + '</p>' : '') +
          '<div class="radar-video-meta">' +
            '<span class="pillar-tag ' + topicClass(v.topic) + '">' + esc(v.topic || 'AI Governance') + '</span>' +
            (v.channel ? '<span>' + esc(v.channel) + '</span>' : '') +
            (v.published_date ? '<span>' + esc(formatShortDate(v.published_date)) + '</span>' : '') +
            '<a class="arrow-link" href="' + esc(v.url) + '" target="_blank" rel="noopener">Watch on YouTube</a>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function renderFeaturedBrief(it) {
    var outUrl = it.url || '#';
    return '<article class="radar-brief-featured">' +
      '<p class="radar-eyebrow">Pinned brief</p>' +
      '<div class="radar-story-meta">' +
        '<span class="pillar-tag ' + topicClass(it.topic) + '">' + esc(it.topic || 'AI Governance') + '</span>' +
        '<span class="radar-region-tag">' + esc(it.region || 'Global') + '</span>' +
        (it.source ? '<span class="radar-source">' + esc(it.source) + '</span>' : '') +
        (it.published_date ? '<span class="radar-region-tag">' + esc(formatShortDate(it.published_date)) + '</span>' : '') +
      '</div>' +
      '<h3><a href="' + esc(outUrl) + '" target="_blank" rel="noopener">' + esc(it.title) + '</a></h3>' +
      (it.summary ? '<p class="radar-summary">' + esc(it.summary) + '</p>' : '') +
      (it.take ? '<p class="radar-take"><strong>Rotimi\u2019s take:</strong> ' + esc(it.take) + '</p>' : '') +
      '<a class="radar-read-link" href="' + esc(outUrl) + '" target="_blank" rel="noopener">Read at ' + esc(it.source || 'source') + ' \u2197</a>' +
    '</article>';
  }

  function renderStoryCard(it, showDate, showPinnedBadge) {
    var outUrl = it.url || '#';
    return '<article class="radar-story' + (showPinnedBadge && it.featured ? ' is-pinned' : '') + '">' +
      '<div class="radar-story-meta">' +
        (showPinnedBadge && it.featured ? '<span class="pillar-tag radar-pinned-tag">Pinned</span>' : '') +
        '<span class="pillar-tag ' + topicClass(it.topic) + '">' + esc(it.topic || 'AI Governance') + '</span>' +
        '<span class="radar-region-tag">' + esc(it.region || 'Global') + '</span>' +
        (it.source ? '<span class="radar-source">' + esc(it.source) + '</span>' : '') +
        (showDate && it.published_date ? '<span class="radar-region-tag">' + esc(formatShortDate(it.published_date)) + '</span>' : '') +
      '</div>' +
      '<h3><a href="' + esc(outUrl) + '" target="_blank" rel="noopener">' + esc(it.title) + '</a></h3>' +
      (it.summary ? '<p class="radar-summary">' + esc(it.summary) + '</p>' : '') +
      (it.take ? '<p class="radar-take"><strong>Rotimi\u2019s take:</strong> ' + esc(it.take) + '</p>' : '') +
      '<a class="radar-read-link" href="' + esc(outUrl) + '" target="_blank" rel="noopener">Read at ' + esc(it.source || 'source') + ' \u2197</a>' +
    '</article>';
  }

  function setTab(nextTab, pushHash) {
    state.tab = nextTab === 'directory' ? 'directory' : 'feed';
    var isDir = state.tab === 'directory';
    var feedPanel = document.getElementById('panel-feed');
    var dirPanel = document.getElementById('panel-directory');
    var tabFeed = document.getElementById('tab-feed');
    var tabDir = document.getElementById('tab-directory');

    if (feedPanel) feedPanel.hidden = isDir;
    if (dirPanel) dirPanel.hidden = !isDir;
    if (tabFeed) {
      tabFeed.classList.toggle('active', !isDir);
      tabFeed.setAttribute('aria-selected', String(!isDir));
    }
    if (tabDir) {
      tabDir.classList.toggle('active', isDir);
      tabDir.setAttribute('aria-selected', String(isDir));
    }
    if (pushHash && history.replaceState) {
      history.replaceState(null, '', isDir ? '#directory' : '#feed');
    }
    if (isDir) {
      ensureDirectoryLoaded();
    }
  }

  function renderOverview() {
    if (!overviewPanel) return;
    var featuredBriefZone = document.getElementById('radar-overview-featured-brief');
    var briefsBox = document.getElementById('radar-overview-briefs');
    var videosWrap = document.getElementById('radar-overview-videos-wrap');
    var featuredVideoZone = document.getElementById('radar-overview-featured-video');
    var videosBox = document.getElementById('radar-overview-videos');
    var items = state.newsData.items || [];
    var videos = state.newsData.videos || [];

    if (briefsBox) {
      if (!items.length) {
        if (featuredBriefZone) { featuredBriefZone.hidden = true; featuredBriefZone.innerHTML = ''; }
        briefsBox.innerHTML = '<div class="radar-loading">Hand-reviewed briefs will appear here shortly.</div>';
      } else {
        var pinnedBrief = items.find(function (it) { return it.featured; }) || null;
        if (featuredBriefZone) {
          if (pinnedBrief) {
            featuredBriefZone.innerHTML = renderFeaturedBrief(pinnedBrief);
            featuredBriefZone.hidden = false;
          } else {
            featuredBriefZone.hidden = true;
            featuredBriefZone.innerHTML = '';
          }
        }
        var briefPool = pinnedBrief
          ? items.filter(function (it) { return it.id !== pinnedBrief.id; })
          : items;
        briefsBox.innerHTML = briefPool.slice(0, 4).map(function (it) {
          return renderStoryCard(it, true, false);
        }).join('');
      }
    }

    if (videosWrap && videosBox) {
      if (!videos.length) {
        if (featuredVideoZone) { featuredVideoZone.hidden = true; featuredVideoZone.innerHTML = ''; }
        videosWrap.hidden = true;
        videosBox.innerHTML = '';
      } else {
        var pinnedVideo = videos.find(function (v) { return v.featured; }) || null;
        if (featuredVideoZone) {
          if (pinnedVideo) {
            featuredVideoZone.innerHTML = renderFeaturedVideo(pinnedVideo, 'Pinned briefing', 'h3');
            featuredVideoZone.hidden = false;
          } else {
            featuredVideoZone.hidden = true;
            featuredVideoZone.innerHTML = '';
          }
        }
        var vidPool = pinnedVideo
          ? videos.filter(function (v) { return v.id !== pinnedVideo.id; })
          : videos;
        videosBox.innerHTML = vidPool.slice(0, 3).map(renderVideoCard).join('');
        videosWrap.hidden = false;
      }
    }
  }

  function renderVideoLibrary() {
    var grid = document.getElementById('vidlib-grid');
    if (!grid) return;
    var featuredZone = document.getElementById('radar-vidlib-featured');
    var emptyEl = document.getElementById('vidlib-empty');
    var emptyMsg = document.getElementById('vidlib-empty-msg');
    var moreWrap = document.getElementById('vidlib-more-wrap');
    var videos = state.newsData.videos || [];

    if (!videos.length) {
      grid.innerHTML = '';
      if (featuredZone) { featuredZone.hidden = true; featuredZone.innerHTML = ''; }
      if (moreWrap) moreWrap.hidden = true;
      if (emptyMsg) emptyMsg.textContent = 'Video briefings will appear here shortly.';
      if (emptyEl) emptyEl.hidden = false;
      return;
    }

    var q = state.vidQuery.trim().toLowerCase();
    var isFiltering = state.vidTopic !== 'all' || !!q;
    var featured = videos.find(function (v) { return v.featured; }) || videos[0];

    if (featuredZone) {
      if (isFiltering) {
        featuredZone.hidden = true;
        featuredZone.innerHTML = '';
      } else {
        featuredZone.innerHTML = renderFeaturedVideo(featured, featured.featured ? 'Pinned briefing' : 'Featured briefing', 'h2');
        featuredZone.hidden = false;
      }
    }

    var pool = isFiltering
      ? videos
      : videos.filter(function (v) { return v.id !== featured.id; });

    var filtered = pool.filter(function (v) {
      var topicOk = state.vidTopic === 'all' || v.topic === state.vidTopic;
      var qOk = !q || (
        (v.title || '') + ' ' + (v.summary || '') + ' ' + (v.channel || '') + ' ' + (v.topic || '')
      ).toLowerCase().indexOf(q) !== -1;
      return topicOk && qOk;
    });

    if (!filtered.length) {
      grid.innerHTML = '';
      if (moreWrap) moreWrap.hidden = true;
      if (emptyMsg) emptyMsg.textContent = 'No matching videos found.';
      if (emptyEl) emptyEl.hidden = false;
      return;
    }
    if (emptyEl) emptyEl.hidden = true;

    var shown = filtered.slice(0, state.vidLimit);
    grid.innerHTML = shown.map(renderVideoCard).join('');

    if (moreWrap) {
      moreWrap.hidden = filtered.length <= shown.length;
    }
  }

  function renderFeed() {
    if (!feedList) return;
    var items = state.newsData.items || [];
    var featuredZone = document.getElementById('radar-briefs-featured');
    var updatedEl = document.getElementById('radar-updated');
    var emptyEl = document.getElementById('radar-feed-empty');
    var emptyMsg = document.getElementById('radar-feed-empty-msg');
    var moreWrap = document.getElementById('radar-feed-more-wrap');

    if (updatedEl) {
      updatedEl.textContent = state.newsData.updated_at ? 'Updated ' + formatShortDate(state.newsData.updated_at) : '';
    }

    if (!items.length) {
      if (featuredZone) { featuredZone.hidden = true; featuredZone.innerHTML = ''; }
      feedList.innerHTML = '';
      if (moreWrap) moreWrap.hidden = true;
      if (emptyMsg) emptyMsg.textContent = 'Hand-reviewed briefs will appear here shortly.';
      if (emptyEl) emptyEl.hidden = false;
      var resetBtn = document.getElementById('radar-feed-reset');
      if (resetBtn) resetBtn.hidden = true;
      return;
    }

    var q = state.feedQuery.trim().toLowerCase();
    var isFiltering = state.feedTopic !== 'all' || state.feedRegion !== 'all' || !!q;
    var pinnedBrief = items.find(function (it) { return it.featured; }) || null;

    if (featuredZone) {
      if (pinnedBrief && !isFiltering) {
        featuredZone.innerHTML = renderFeaturedBrief(pinnedBrief);
        featuredZone.hidden = false;
      } else {
        featuredZone.hidden = true;
        featuredZone.innerHTML = '';
      }
    }

    var pool = (!isFiltering && pinnedBrief)
      ? items.filter(function (it) { return it.id !== pinnedBrief.id; })
      : items;

    var filtered = pool.filter(function (it) {
      var topicOk = state.feedTopic === 'all' || it.topic === state.feedTopic;
      var regionOk = state.feedRegion === 'all' || it.region === state.feedRegion;
      var qOk = !q || (
        (it.title || '') + ' ' + (it.summary || '') + ' ' + (it.take || '') + ' ' +
        (it.source || '') + ' ' + (it.topic || '') + ' ' + (it.region || '')
      ).toLowerCase().indexOf(q) !== -1;
      return topicOk && regionOk && qOk;
    });

    var resetBtnEl = document.getElementById('radar-feed-reset');
    if (resetBtnEl) resetBtnEl.hidden = false;

    if (!filtered.length) {
      feedList.innerHTML = '';
      if (moreWrap) moreWrap.hidden = true;
      if (emptyMsg) emptyMsg.textContent = 'No matching briefs found.';
      if (emptyEl) emptyEl.hidden = false;
      return;
    }
    if (emptyEl) emptyEl.hidden = true;

    var shown = filtered.slice(0, state.feedLimit);
    if (moreWrap) moreWrap.hidden = filtered.length <= state.feedLimit;

    var groups = [];
    var byDate = {};
    shown.forEach(function (it) {
      var dk = it.published_date || 'Recent';
      if (!byDate[dk]) {
        byDate[dk] = [];
        groups.push(dk);
      }
      byDate[dk].push(it);
    });

    feedList.innerHTML = groups.map(function (dk) {
      var dayItems = byDate[dk];
      return '<div class="radar-day-group">' +
        '<h2 class="radar-day-heading">' + esc(formatDayHeading(dk)) + '</h2>' +
        '<div class="radar-day-items">' + dayItems.map(function (it) {
          return renderStoryCard(it, false, isFiltering);
        }).join('') + '</div>' +
      '</div>';
    }).join('');
  }

  function allDirectoryEntries() {
    var adds = (state.newsData.directory_additions || []).map(function (d) {
      return Object.assign({ is_new: true }, d);
    });
    return adds.concat(state.dirBaseline || []);
  }

  function renderDirectory() {
    var listEl = document.getElementById('dir-list');
    var emptyEl = document.getElementById('dir-empty');
    var moreWrap = document.getElementById('dir-more-wrap');
    if (!listEl) return;

    var all = allDirectoryEntries();

    var q = state.dirQuery.trim().toLowerCase();
    var filtered = all.filter(function (e) {
      var groupOk = state.dirGroup === 'all' || e.group === state.dirGroup;
      var regionOk = state.dirRegion === 'all' || e.region === state.dirRegion;
      var attrOk = true;
      if (state.dirAttr === 'Binding') attrOk = e.binding === 'Binding' || e.binding === 'Mixed';
      else if (state.dirAttr === 'Voluntary') attrOk = e.binding === 'Voluntary';
      else if (state.dirAttr === 'education') attrOk = !!e.education;
      else if (state.dirAttr === 'FULL') attrOk = e.depth === 'FULL';

      var qOk = !q || (
        (e.title || '') + ' ' + (e.institution || '') + ' ' + (e.instruments || '') + ' ' +
        (e.principles || '') + ' ' + (e.actions || '') + ' ' + (e.standout || '') + ' ' +
        (e.region || '') + ' ' + (e.group || '') + ' ' + (e.status || '')
      ).toLowerCase().indexOf(q) !== -1;

      return groupOk && regionOk && attrOk && qOk;
    });

    if (!filtered.length) {
      listEl.innerHTML = '';
      if (emptyEl) emptyEl.hidden = false;
      if (moreWrap) moreWrap.hidden = true;
      return;
    }
    if (emptyEl) emptyEl.hidden = true;

    var slice = filtered.slice(0, state.dirLimit);
    listEl.innerHTML = slice.map(function (e) {
      var bindClass = e.binding === 'Binding' ? 'pillar-safety' : (e.binding === 'Mixed' ? 'pillar-governance' : 'pillar-policy');
      var linkUrl = e.url ? withUtm(e.url) : '';
      return '<article class="term-card radar-dir-card" id="' + esc(e.id) + '">' +
        '<div class="term-top">' +
          '<div class="term-title-wrap">' +
            '<h3>' + esc(e.title) + '</h3>' +
            '<span class="pillar-tag ' + bindClass + '">' + esc(e.binding || 'Voluntary') + '</span>' +
            '<span class="radar-region-tag">' + esc(e.region || 'Global') + '</span>' +
            (e.education ? '<span class="pillar-tag topic-edu">Education</span>' : '') +
            (e.is_new ? '<span class="pillar-tag topic-gov">Added</span>' : '') +
          '</div>' +
          '<div class="radar-dir-actions">' +
            (linkUrl ? '<a class="term-copy" href="' + esc(linkUrl) + '" target="_blank" rel="noopener">Official source \u2197</a>' : '') +
            '<button type="button" class="term-copy" data-copy-anchor="#' + esc(e.id) + '" aria-label="Copy link to ' + esc(e.title) + '"><span class="copy-hash" aria-hidden="true">#</span><span class="copy-label">Link</span></button>' +
          '</div>' +
        '</div>' +
        '<p class="radar-dir-sub">' + esc(e.group) + (e.institution ? ' \u00b7 ' + esc(e.institution) : '') + '</p>' +
        (e.standout ? '<p class="radar-dir-standout">' + esc(e.standout) + '</p>' : '') +
        '<details class="radar-dir-details">' +
          '<summary>View analysis' + (e.status ? ' \u00b7 ' + esc(e.status.split('.')[0]) : '') + '</summary>' +
          '<dl class="term-body radar-dir-dl">' +
            (e.instruments ? '<div class="term-row"><dt>Instrument</dt><dd>' + esc(e.instruments) + '</dd></div>' : '') +
            (e.status ? '<div class="term-row"><dt>Status</dt><dd>' + esc(e.status) + '</dd></div>' : '') +
            (e.principles ? '<div class="term-row"><dt>Principles</dt><dd>' + esc(e.principles) + '</dd></div>' : '') +
            (e.actions ? '<div class="term-row"><dt>What it requires</dt><dd>' + esc(e.actions) + '</dd></div>' : '') +
            (e.binding_raw ? '<div class="term-row"><dt>Legal force</dt><dd>' + esc(e.binding_raw) + '</dd></div>' : '') +
            (e.audience ? '<div class="term-row"><dt>Who it is for</dt><dd>' + esc(e.audience) + '</dd></div>' : '') +
            (e.lifecycle ? '<div class="term-row"><dt>Lifecycle covered</dt><dd>' + esc(e.lifecycle) + '</dd></div>' : '') +
            (e.missing ? '<div class="term-row"><dt>Whose voice is missing</dt><dd>' + esc(e.missing) + '</dd></div>' : '') +
          '</dl>' +
        '</details>' +
      '</article>';
    }).join('');

    if (moreWrap) {
      moreWrap.hidden = filtered.length <= slice.length;
    }
  }

  function ensureDirectoryLoaded() {
    if (state.dirLoaded) {
      renderDirectory();
      return;
    }
    var listEl = document.getElementById('dir-list');
    if (listEl) listEl.innerHTML = '<div class="radar-loading">Loading policies...</div>';
    fetch('/assets/data/radar-directory.json')
      .then(function (r) { return r.json(); })
      .then(function (data) {
        state.dirBaseline = data.entries || [];
        state.dirLoaded = true;
        if (location.hash && location.hash.indexOf('#reg-') === 0) {
          state.dirLimit = 500;
        }
        renderDirectory();
        if (location.hash && location.hash.indexOf('#reg-') === 0) {
          var target = document.getElementById(location.hash.slice(1));
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      })
      .catch(function () {
        if (listEl) listEl.innerHTML = '<div class="radar-loading">Could not load policy directory. Please refresh.</div>';
      });
  }

  function loadLiveNews() {
    fetch('/api/news', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (data) state.newsData = data;
        state.newsLoaded = true;
        renderOverview();
        renderVideoLibrary();
        renderFeed();
        if (state.dirLoaded) renderDirectory();
      })
      .catch(function () {
        state.newsLoaded = true;
        renderOverview();
        renderVideoLibrary();
        renderFeed();
      });
  }

  // Event wiring
  document.addEventListener('click', function (e) {
    var tabBtn = e.target.closest('[data-radar-tab]');
    if (tabBtn) {
      setTab(tabBtn.getAttribute('data-radar-tab'), true);
      if (tabBtn.classList.contains('btn')) {
        var head = document.querySelector('.radar-tabs');
        if (head) head.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }

    var ytFacade = e.target.closest('.radar-yt-facade');
    if (ytFacade) {
      var wrap = ytFacade.closest('.radar-video-player');
      var yid = wrap && wrap.getAttribute('data-yt-id');
      var ytitle = (wrap && wrap.getAttribute('data-yt-title')) || 'YouTube video';
      if (yid) {
        wrap.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(yid) + '?autoplay=1&rel=0" title="' + esc(ytitle) + '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>';
      }
      return;
    }

    var vidTopicBtn = e.target.closest('#vidlib-topic-pills .guide-pill');
    if (vidTopicBtn) {
      state.vidTopic = vidTopicBtn.getAttribute('data-topic') || 'all';
      state.vidLimit = 12;
      document.querySelectorAll('#vidlib-topic-pills .guide-pill').forEach(function (b) {
        var act = b === vidTopicBtn;
        b.classList.toggle('active', act);
        b.setAttribute('aria-pressed', String(act));
      });
      renderVideoLibrary();
      return;
    }

    var topicBtn = e.target.closest('#radar-topic-pills .guide-pill');
    if (topicBtn) {
      state.feedTopic = topicBtn.getAttribute('data-topic') || 'all';
      document.querySelectorAll('#radar-topic-pills .guide-pill').forEach(function (b) {
        var act = b === topicBtn;
        b.classList.toggle('active', act);
        b.setAttribute('aria-pressed', String(act));
      });
      renderFeed();
      return;
    }

    var dirAttr = e.target.closest('#dir-attr-pills .guide-pill, #dir-attr-pills .radar-chip');
    if (dirAttr) {
      state.dirAttr = dirAttr.getAttribute('data-attr') || 'all';
      state.dirLimit = 30;
      document.querySelectorAll('#dir-attr-pills .guide-pill, #dir-attr-pills .radar-chip').forEach(function (b) {
        var act = b === dirAttr;
        b.classList.toggle('active', act);
        b.setAttribute('aria-pressed', String(act));
      });
      renderDirectory();
      return;
    }

    var copyBtn = e.target.closest('[data-copy-anchor]');
    if (copyBtn) {
      var hash = copyBtn.getAttribute('data-copy-anchor') || '';
      var fullUrl = window.location.origin + window.location.pathname + hash;
      var lbl = copyBtn.querySelector('.copy-label');
      if (history.replaceState) history.replaceState(null, '', hash);
      function mark() {
        copyBtn.classList.add('copied');
        if (lbl) lbl.textContent = 'Copied';
        setTimeout(function () {
          copyBtn.classList.remove('copied');
          if (lbl) lbl.textContent = 'Link';
        }, 1600);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(fullUrl).then(mark, mark);
      } else {
        mark();
      }
      return;
    }
  });

  var feedSearch = document.getElementById('radar-search');
  if (feedSearch) {
    feedSearch.addEventListener('input', function () {
      state.feedQuery = feedSearch.value || '';
      renderFeed();
    });
  }

  var feedRegionSel = document.getElementById('radar-region-select');
  if (feedRegionSel) {
    feedRegionSel.addEventListener('change', function () {
      state.feedRegion = feedRegionSel.value || 'all';
      renderFeed();
    });
  }

  var feedMore = document.getElementById('radar-feed-more');
  if (feedMore) {
    feedMore.addEventListener('click', function () {
      state.feedLimit += 12;
      renderFeed();
    });
  }

  var feedReset = document.getElementById('radar-feed-reset');
  if (feedReset) {
    feedReset.addEventListener('click', function () {
      state.feedQuery = '';
      state.feedTopic = 'all';
      state.feedRegion = 'all';
      state.feedLimit = 12;
      if (feedSearch) feedSearch.value = '';
      if (feedRegionSel) feedRegionSel.value = 'all';
      document.querySelectorAll('#radar-topic-pills .guide-pill').forEach(function (b) {
        var isAll = b.getAttribute('data-topic') === 'all';
        b.classList.toggle('active', isAll);
        b.setAttribute('aria-pressed', String(isAll));
      });
      renderFeed();
    });
  }

  var vidSearch = document.getElementById('vidlib-search');
  if (vidSearch) {
    vidSearch.addEventListener('input', function () {
      state.vidQuery = vidSearch.value || '';
      state.vidLimit = 12;
      renderVideoLibrary();
    });
  }

  var vidMore = document.getElementById('vidlib-more');
  if (vidMore) {
    vidMore.addEventListener('click', function () {
      state.vidLimit += 12;
      renderVideoLibrary();
    });
  }

  var vidReset = document.getElementById('vidlib-reset');
  if (vidReset) {
    vidReset.addEventListener('click', function () {
      state.vidQuery = '';
      state.vidTopic = 'all';
      state.vidLimit = 12;
      if (vidSearch) vidSearch.value = '';
      document.querySelectorAll('#vidlib-topic-pills .guide-pill').forEach(function (b) {
        var isAll = b.getAttribute('data-topic') === 'all';
        b.classList.toggle('active', isAll);
        b.setAttribute('aria-pressed', String(isAll));
      });
      renderVideoLibrary();
    });
  }

  var dirSearch = document.getElementById('dir-search');
  if (dirSearch) {
    dirSearch.addEventListener('input', function () {
      state.dirQuery = dirSearch.value || '';
      state.dirLimit = 30;
      renderDirectory();
    });
  }

  var dirGroupSel = document.getElementById('dir-group-select');
  if (dirGroupSel) {
    dirGroupSel.addEventListener('change', function () {
      state.dirGroup = dirGroupSel.value || 'all';
      state.dirLimit = 30;
      renderDirectory();
    });
  }

  var dirRegionSel = document.getElementById('dir-region-select');
  if (dirRegionSel) {
    dirRegionSel.addEventListener('change', function () {
      state.dirRegion = dirRegionSel.value || 'all';
      state.dirLimit = 30;
      renderDirectory();
    });
  }

  var dirMore = document.getElementById('dir-load-more');
  if (dirMore) {
    dirMore.addEventListener('click', function () {
      state.dirLimit += 40;
      renderDirectory();
    });
  }

  var dirReset = document.getElementById('dir-reset');
  if (dirReset) {
    dirReset.addEventListener('click', function () {
      state.dirQuery = '';
      state.dirGroup = 'all';
      state.dirAttr = 'all';
      state.dirRegion = 'all';
      state.dirLimit = 30;
      if (dirSearch) dirSearch.value = '';
      if (dirGroupSel) dirGroupSel.value = 'all';
      if (dirRegionSel) dirRegionSel.value = 'all';
      document.querySelectorAll('#dir-attr-pills .guide-pill, #dir-attr-pills .radar-chip').forEach(function (b) {
        var isAll = b.getAttribute('data-attr') === 'all';
        b.classList.toggle('active', isAll);
        b.setAttribute('aria-pressed', String(isAll));
      });
      renderDirectory();
    });
  }

  if (overviewPanel) {
    if (location.hash === '#directory' || (location.hash && location.hash.indexOf('#reg-') === 0)) {
      setTab('directory', false);
    } else {
      setTab('feed', false);
    }
  }
  loadLiveNews();
})();
