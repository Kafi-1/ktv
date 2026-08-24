/* =====================================================================
   UNLOCK PAGE CONTROLLER  (unlock.js)
   Reads ?post=<id>&type=<m3u|userpass>, runs the rewarded-ad steps,
   then reveals the reward that the admin configured for that post.
   Requires: firebase.js (global `db`) and ad-adapter.js (global AdAdapter)
   ===================================================================== */
(function () {
  'use strict';

  var params = new URLSearchParams(window.location.search);
  var postId = params.get('post');
  var rewardType = params.get('type'); // 'm3u' | 'userpass'

  var app = document.getElementById('unlock-app');

  var SESSION_TTL_MS = 10 * 60 * 1000; // 10 minutes

  var state = {
    post: null,
    secrets: null,
    totalSteps: 4,
    completedSteps: 0,
    running: false,
    session: null,
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function el(html) {
    var d = document.createElement('div');
    d.innerHTML = html.trim();
    return d.firstChild;
  }

  function showError(title, msg) {
    app.innerHTML =
      '<div class="ul-card ul-center">' +
      '<div class="ul-badge ul-badge-red">!</div>' +
      '<h2 class="ul-title">' + esc(title) + '</h2>' +
      '<p class="ul-sub">' + esc(msg || '') + '</p>' +
      '<a class="ul-btn ul-btn-ghost" href="index.html">&larr; Back to Home</a>' +
      '</div>';
  }

  function sessionExpired() {
    return !state.session || Date.now() > state.session.expiresAt;
  }

  // ---------- AD-BLOCK / BRAVE / DNS DETECTION ----------
  // A real Adsterra script URL. If a blocker (extension, Brave shields, or a
  // DNS-level filter like AdGuard DNS / NextDNS) is active, the fetch below is
  // refused and we treat the visitor as blocked.
  var AD_PROBE_URL = 'https://www.highrevenueformat.com/55c31602ad554f69441d213aefde40ec/invoke.js';

  // 1) Bait element: ad blockers hide anything that "looks like" an ad.
  function checkBaitHidden() {
    return new Promise(function (resolve) {
      var bait = document.createElement('div');
      bait.className = 'adsbox ad-banner ads pub_300x250 text-ad textAd';
      bait.style.cssText = 'position:absolute;left:-9999px;top:-9999px;width:300px;height:250px;';
      bait.innerHTML = '&nbsp;';
      document.body.appendChild(bait);
      setTimeout(function () {
        var hidden = !bait.offsetParent || bait.offsetHeight === 0 ||
          bait.clientHeight === 0 ||
          getComputedStyle(bait).display === 'none' ||
          getComputedStyle(bait).visibility === 'hidden';
        if (bait.parentNode) bait.parentNode.removeChild(bait);
        resolve(!!hidden);
      }, 130);
    });
  }

  // 2) Network probe: fetch a real ad script. Extension/DNS/Brave blocking
  //    makes this throw; a normal browser lets it through (no-cors = opaque OK).
  function checkNetworkBlocked() {
    return new Promise(function (resolve) {
      var settled = false;
      var done = function (v) { if (!settled) { settled = true; resolve(v); } };
      var timer = setTimeout(function () { done(true); }, 4500);
      fetch(AD_PROBE_URL + '?_=' + Date.now(), { mode: 'no-cors', cache: 'no-store' })
        .then(function () { clearTimeout(timer); done(false); })
        .catch(function () { clearTimeout(timer); done(true); });
    });
  }

  async function detectAdBlock() {
    var brave = false;
    try {
      if (navigator.brave && typeof navigator.brave.isBrave === 'function') {
        brave = await navigator.brave.isBrave();
      }
    } catch (e) { brave = false; }

    var bait = false, net = false;
    try { bait = await checkBaitHidden(); } catch (e) {}
    try { net = await checkNetworkBlocked(); } catch (e) {}

    return { blocked: (bait || net || brave), brave: brave, bait: bait, net: net };
  }

  function showBlocked(info) {
    info = info || {};
    var braveHint = info.brave ?
      '<li>Brave browser: address bar-e <b>Shields</b> icon-e tap kore <b>Shields DOWN</b> korun.</li>' : '';
    app.innerHTML =
      '<div class="ul-card ul-center">' +
      '<div class="ul-badge ul-badge-red">!</div>' +
      '<h2 class="ul-title">Ad blocker detected</h2>' +
      '<p class="ul-sub">Ei site free rakhte ads dorkar. Unlock korte hole ad blocker <b>off</b> korun, ' +
      'tarpor niche <b>Recheck</b> button-e tap korun.</p>' +
      '<div class="ul-notice" style="text-align:left;">' +
      '<ul style="margin:0;padding-left:18px;line-height:1.9;">' +
      '<li>AdGuard / uBlock / ad-block extension thakle <b>off</b> korun (ei site-er jonno).</li>' +
      braveHint +
      '<li>Phone-e DNS blocker (AdGuard DNS, NextDNS) thakle temporarily <b>off</b> korun.</li>' +
      '<li>Private / secure browser hole normal Chrome-e try korun.</li>' +
      '</ul></div>' +
      '<button class="ul-btn ul-btn-primary" id="ul-recheck">Off korechi — Recheck</button>' +
      '<a class="ul-btn ul-btn-ghost" href="index.html">&larr; Back to Home</a>' +
      '</div>';

    var rc = document.getElementById('ul-recheck');
    if (rc) {
      rc.addEventListener('click', async function () {
        rc.disabled = true;
        rc.textContent = 'Checking…';
        var det = await detectAdBlock();
        if (det.blocked) {
          rc.disabled = false;
          rc.textContent = 'Ekhono blocked — abar Recheck';
        } else {
          renderNotice(!AdAdapter.isConfigured());
        }
      });
    }
  }

  // ---------- INIT ----------
  async function init() {
    if (!postId || (rewardType !== 'm3u' && rewardType !== 'userpass')) {
      showError('Invalid link', 'This unlock link is missing or malformed. Please go back and try again.');
      return;
    }
    if (typeof db === 'undefined') {
      showError('Connection error', 'Could not connect to the database. Check your internet and try again.');
      return;
    }

    app.innerHTML = '<div class="ul-card ul-center"><div class="ul-spinner"></div><p class="ul-sub">Loading…</p></div>';

    var postSnap;
    try {
      postSnap = await db.collection('posts').doc(postId).get();
    } catch (e) {
      showError('Connection error', 'Could not load this post. Please try again later.');
      return;
    }

    if (!postSnap.exists) {
      showError('Not found', 'This post no longer exists.');
      return;
    }
    state.post = postSnap.data();

    if (!state.post.unlockEnabled) {
      showError('Not available', 'The unlock system is turned off for this post.');
      return;
    }

    var allowed = state.post.rewardType || 'both';
    if (allowed !== 'both' && allowed !== rewardType) {
      showError('Not available', 'This reward type is not available for this post.');
      return;
    }

    state.totalSteps = parseInt(state.post.adSteps, 10) || 4;

    // Fetch the protected reward (kept out of the normal post page).
    try {
      var secretSnap = await db.collection('unlocks').doc(postId).get();
      state.secrets = secretSnap.exists ? secretSnap.data() : {};
    } catch (e) {
      state.secrets = {};
    }

    // Ad-block / Brave / DNS gate: rewarded ads can't run behind a blocker.
    app.innerHTML = '<div class="ul-card ul-center"><div class="ul-spinner"></div><p class="ul-sub">Checking…</p></div>';
    var det = await detectAdBlock();
    if (det.blocked) {
      showBlocked(det);
      return;
    }

    if (!AdAdapter.isConfigured()) {
      // Fallback per spec: if ads are not set up, do not fake it silently.
      // We still allow timer mode if provider === 'timer'; otherwise warn.
      renderNotice(true);
      return;
    }

    renderNotice(false);
  }

  // ---------- NOTICE / AGREE ----------
  function renderNotice(adWarning) {
    document.title = (state.post.title ? state.post.title + ' — ' : '') + 'Unlock Access';
    var n = state.totalSteps;
    var rewardLabel = rewardType === 'm3u' ? 'M3U' : 'Username & Password';

    app.innerHTML =
      '<div class="ul-card">' +
      '<div class="ul-lock-row"><span class="ul-lock">' + lockSvg() + '</span>' +
      '<div><div class="ul-title">Unlock ' + esc(rewardLabel) + ' Access</div>' +
      '<div class="ul-post-title">' + esc(state.post.title || '') + '</div></div></div>' +

      '<div class="ul-notice">Watch ' + n + ' approved rewarded ads, one at a time, to unlock this post\u2019s access. ' +
      'No ad click is required. Access is temporary and subject to availability.</div>' +

      (adWarning ?
        '<div class="ul-msg ul-msg-warn">Ads are not fully configured yet. Please try again later.</div>' : '') +

      progressHtml(0) +

      '<button class="ul-btn ul-btn-primary" id="ul-agree"' + (adWarning ? ' disabled' : '') + '>I Agree &amp; Start</button>' +
      '<p class="ul-fineprint">By continuing you agree to watch the rewarded ads. Credentials are personal — please do not share them.</p>' +
      '</div>';

    var agree = document.getElementById('ul-agree');
    if (agree) agree.addEventListener('click', startSession);
  }

  // ---------- SESSION + STEPS ----------
  function startSession() {
    // soft guard against parallel sessions for the same post
    var activeKey = 'ul_active_' + postId;
    state.session = {
      id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()),
      postId: postId,
      rewardType: rewardType,
      createdAt: Date.now(),
      expiresAt: Date.now() + SESSION_TTL_MS,
    };
    try { sessionStorage.setItem(activeKey, state.session.id); } catch (e) {}
    state.completedSteps = 0;
    renderSteps();
  }

  function renderSteps() {
    var done = state.completedSteps;
    var n = state.totalSteps;
    var current = done + 1;

    app.innerHTML =
      '<div class="ul-card">' +
      '<div class="ul-title">Step ' + Math.min(current, n) + ' of ' + n + '</div>' +
      progressHtml(done) +
      '<div id="ul-step-body"></div>' +
      '<div class="ul-msg" id="ul-msg"></div>' +
      '</div>';

    if (done >= n) { revealReward(); return; }

    var body = document.getElementById('ul-step-body');
    body.innerHTML =
      '<p class="ul-sub">Press the button to watch rewarded ad ' + current + '. ' +
      'Please wait for the ad to complete — the next step unlocks automatically.</p>' +
      '<button class="ul-btn ul-btn-primary" id="ul-watch">Watch Ad — Step ' + current + '</button>';

    document.getElementById('ul-watch').addEventListener('click', runCurrentStep);
  }

  async function runCurrentStep() {
    if (state.running) return;
    if (sessionExpired()) {
      setMsg('Your session expired. Start again.', 'err');
      var body = document.getElementById('ul-step-body');
      if (body) body.innerHTML = '<button class="ul-btn ul-btn-primary" id="ul-restart">Start Again</button>';
      var r = document.getElementById('ul-restart');
      if (r) r.addEventListener('click', startSession);
      return;
    }

    state.running = true;
    var btn = document.getElementById('ul-watch');
    if (btn) { btn.disabled = true; }
    setMsg('Please wait for the ad to complete…', 'info');

    try {
      await AdAdapter.runStep({
        stepIndex: state.completedSteps,
        onTick: function (secs) {
          if (btn) btn.textContent = secs > 0 ? ('Please wait… ' + secs + 's') : 'Verifying…';
        },
        onAdOpened: function () {},
      });
      state.completedSteps += 1;
      setMsg('Step verified successfully.', 'ok');
      state.running = false;
      setTimeout(renderSteps, 500);
    } catch (e) {
      state.running = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Try Again'; }
      setMsg('This ad is unavailable. Please try again later.', 'err');
    }
  }

  // ---------- REWARD ----------
  function revealReward() {
    if (sessionExpired()) {
      showError('Session expired', 'Your session expired. Please start again.');
      return;
    }
    var s = state.secrets || {};

    if (rewardType === 'm3u') {
      var link = (s.m3uLink || '').trim();
      if (!link) { rewardMissing(); return; }
      app.innerHTML =
        rewardHeader('M3U Access Unlocked') +
        '<div class="ul-reward">' +
        '<label class="ul-label">Your M3U Playlist Link</label>' +
        '<div class="ul-field"><input class="ul-input" id="ul-m3u" type="text" readonly value="' + esc(link) + '" />' +
        '<button class="ul-copy" data-copy="ul-m3u">Copy</button></div>' +
        '<a class="ul-btn ul-btn-primary" id="ul-download" target="_blank" rel="noopener nofollow" href="' + esc(link) + '">Download / Open M3U</a>' +
        warningHtml() +
        '</div></div>';
      wireCopy();
    } else {
      var user = (s.xtreamUser || '').trim();
      var pass = (s.xtreamPass || '').trim();
      if (!user && !pass) { rewardMissing(); return; }

      var rows = '';
      rows += credRow('Username', user, 'ul-user');
      rows += credRow('Password', pass, 'ul-pass', true);

      app.innerHTML =
        rewardHeader('Username & Password Unlocked') +
        '<div class="ul-reward">' + rows +
        '<button class="ul-btn ul-btn-ghost" id="ul-toggle" type="button" style="margin-top:14px;">Show / Hide</button>' +
        warningHtml() +
        '</div></div>';
      wireCopy();
      wireToggle();
    }
    // one-time-ish: mark done locally
    try { sessionStorage.removeItem('ul_active_' + postId); } catch (e) {}
  }

  function credRow(label, value, id, isSecret) {
    return '<label class="ul-label">' + esc(label) + '</label>' +
      '<div class="ul-field">' +
      '<input class="ul-input' + (isSecret ? ' ul-secret' : '') + '" id="' + id + '" type="text" readonly value="' + esc(value) + '" />' +
      '<button class="ul-copy" data-copy="' + id + '">Copy</button></div>';
  }

  function rewardMissing() {
    showError('Reward not set', 'The admin has not added the reward for this post yet. Please check back later.');
  }

  function rewardHeader(title) {
    return '<div class="ul-card"><div class="ul-lock-row"><span class="ul-lock ul-lock-ok">' + checkSvg() + '</span>' +
      '<div><div class="ul-title">' + esc(title) + '</div>' +
      '<div class="ul-post-title">' + esc(state.post.title || '') + '</div></div></div>' +
      progressHtml(state.totalSteps);
  }

  function warningHtml() {
    return '<div class="ul-msg ul-msg-warn" style="margin-top:16px;">These credentials are personal. Do not share them publicly. Access is temporary and may expire.</div>';
  }

  function wireCopy() {
    var btns = app.querySelectorAll('.ul-copy');
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        var inp = document.getElementById(b.getAttribute('data-copy'));
        if (!inp) return;
        var text = inp.value;
        var done = function () { b.textContent = 'Copied!'; setTimeout(function () { b.textContent = 'Copy'; }, 1500); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, function () { legacyCopy(inp); done(); });
        } else { legacyCopy(inp); done(); }
      });
    });
  }

  function legacyCopy(inp) {
    inp.removeAttribute('readonly');
    inp.select();
    try { document.execCommand('copy'); } catch (e) {}
    inp.setAttribute('readonly', 'readonly');
    if (window.getSelection) window.getSelection().removeAllRanges();
  }

  function wireToggle() {
    var t = document.getElementById('ul-toggle');
    if (!t) return;
    var hidden = true;
    var secrets = app.querySelectorAll('.ul-secret');
    secrets.forEach(function (i) { i.type = 'password'; });
    t.addEventListener('click', function () {
      hidden = !hidden;
      secrets.forEach(function (i) { i.type = hidden ? 'password' : 'text'; });
    });
  }

  // ---------- UI bits ----------
  function progressHtml(done) {
    var n = state.totalSteps;
    var dots = '';
    for (var i = 1; i <= n; i++) {
      var cls = i <= done ? 'ul-dot ul-dot-done' : 'ul-dot';
      dots += '<span class="' + cls + '">' + (i <= done ? '&#10003;' : i) + '</span>';
    }
    var pct = n > 0 ? Math.round((done / n) * 100) : 0;
    return '<div class="ul-progress-wrap">' +
      '<div class="ul-progress"><div class="ul-progress-fill" style="width:' + pct + '%"></div></div>' +
      '<div class="ul-dots">' + dots + '</div>' +
      '<div class="ul-progress-label">Step ' + done + '/' + n + '</div></div>';
  }

  function setMsg(text, kind) {
    var m = document.getElementById('ul-msg');
    if (!m) return;
    m.textContent = text;
    m.className = 'ul-msg ' + (kind === 'ok' ? 'ul-msg-ok' : kind === 'err' ? 'ul-msg-err' : 'ul-msg-info');
  }

  function lockSvg() {
    return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>';
  }
  function checkSvg() {
    return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
  }

  init();
})();
