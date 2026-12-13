document.addEventListener('DOMContentLoaded', async () => {
  const container = document.getElementById('post-content-container');
  if (!container) return;

  container.innerHTML = '<div style="padding:60px 20px;text-align:center;color:var(--text-tertiary)">Loading article...</div>';

  try {
    await loadAllData();
  } catch (err) {
    console.error(err);
    container.innerHTML = `
      <div style="padding:40px 20px;text-align:center;">
        <h1 class="page-title">Failed to load</h1>
        <p style="color:var(--text-tertiary);margin-top:12px;">Could not connect to database. Check Firebase rules & internet.</p>
        <a href="index.html" style="display:inline-block;margin-top:24px;color:var(--accent-color);font-weight:600;">← Back to Home</a>
      </div>`;
    return;
  }

  if (!posts || posts.length === 0) {
    container.innerHTML = `
      <div style="padding:40px 20px;text-align:center;">
        <h1 class="page-title">No posts found</h1>
        <p style="color:var(--text-tertiary);margin-top:12px;">Database is empty. Add posts in Firebase Console.</p>
        <a href="index.html" style="display:inline-block;margin-top:24px;color:var(--accent-color);font-weight:600;">← Back to Home</a>
      </div>`;
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  const post = posts.find(p => p.id === id);

  if (!post) {
    container.innerHTML = `
      <div style="padding:40px 20px;text-align:center;">
        <h1 class="page-title">Post Not Found</h1>
        <p style="color:var(--text-tertiary);margin-top:12px;">The article you are looking for does not exist.</p>
        <a href="index.html" style="display:inline-block;margin-top:24px;color:var(--accent-color);font-weight:600;">← Back to Home</a>
      </div>`;
    document.title = 'Post Not Found - Kafi TV';
    return;
  }

  // SEO
  document.title = (post.title || 'Article') + ' - Kafi TV';
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', post.excerpt || post.title || '');

  const category = getCategoryById(post.categoryId);
  const cleanContent = (post.content || '').replace(/<!--\s*AD_MIDDLE\s*-->/gi, '');

  // ---- Unlock access box (NO secrets ever live in the post HTML) ----
  // Only the post id + reward type go into the link; the real M3U/credentials
  // are fetched on unlock.html after the visitor completes the ad steps.
  function buildUnlockBox(p) {
    if (!p || !p.unlockEnabled) return '';
    const type = p.rewardType || 'both';
    const pid = encodeURIComponent(p.id);
    let btns = '';
    if (type === 'm3u' || type === 'both') {
      btns += `<a class="unlock-btn" href="unlock.html?post=${pid}&type=m3u">Get M3U File</a>`;
    }
    if (type === 'userpass' || type === 'both') {
      btns += `<a class="unlock-btn unlock-btn-alt" href="unlock.html?post=${pid}&type=userpass">Get User &amp; Password</a>`;
    }
    if (!btns) return '';
    return `
      <div class="unlock-box">
        <div class="unlock-box-head">
          <span class="unlock-box-lock">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
          </span>
          <div class="unlock-box-text">
            <div class="unlock-box-title">Premium Access — Locked</div>
            <div class="unlock-box-sub">Complete a few quick rewarded-ad steps to unlock this post's access.</div>
          </div>
        </div>
        <div class="unlock-box-btns">${btns}</div>
        <div class="unlock-box-note">Access is temporary and personal — please do not share your credentials.</div>
      </div>`;
  }

  // Insert middle ad marker support
  let bodyContent = cleanContent;
  if (!bodyContent.includes('ad-container')) {
    // auto inject middle ad if content is long enough
    const parts = bodyContent.split('</p>');
    if (parts.length > 3) {
      parts.splice(2, 0, `</p>
        <div class="ad-container ad-article" style="margin: 32px 0;">
          <!-- JuicyAds placement pending: add actual ad code here when supplied. -->
          <iframe class="ad-frame" src="banner-frame.html" width="728" height="90" scrolling="no" loading="lazy" frameborder="0" title="Advertisement"></iframe>
        </div>`);
      bodyContent = parts.join('</p>');
    }
  }

  // Place the unlock box: honor a <!-- UNLOCK_BOX --> marker if present,
  // otherwise it is appended right after the article body below.
  const unlockBoxHtml = buildUnlockBox(post);
  let unlockInjectedInline = false;
  if (/<!--\s*UNLOCK_BOX\s*-->/i.test(bodyContent)) {
    bodyContent = bodyContent.replace(/<!--\s*UNLOCK_BOX\s*-->/gi, unlockBoxHtml);
    unlockInjectedInline = true;
  }

  container.innerHTML = `
    ${category ? `<span class="category-pill" style="margin-bottom: 24px; display: inline-block;">${category.name}</span>` : ''}
    <h1 class="page-title" style="text-align: left; margin-bottom: 24px; font-size: 36px; line-height: 1.2;">${post.title || 'Untitled'}</h1>
    <div style="display: flex; align-items: center; gap: 16px; margin-bottom: 32px; color: var(--text-tertiary); font-size: 14px; font-weight: 500;">
      <div style="display: flex; align-items: center; gap: 8px;">
        <div style="width: 32px; height: 32px; border-radius: 50%; background-color: var(--border-color);"></div>
        ${post.author || 'Admin'}
      </div>
      <span>&bull;</span>
      <span>${post.date || ''}</span>
    </div>
    
    <div style="width: 100%; aspect-ratio: 16/9; background-image: url('${post.image || ''}'); background-size: cover; background-position: center; border-radius: 16px; margin-bottom: 32px; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1);"></div>
    
    <div class="article-body">
      <p class="article-lead">${post.excerpt || ''}</p>

      <!-- AD SLOT: ARTICLE INTRO -->
      <div class="ad-container ad-article" style="margin: 32px 0;">
        <!-- JuicyAds placement pending: add actual ad code here when supplied. -->
        <iframe class="ad-frame" src="banner-frame.html" width="728" height="90" scrolling="no" loading="lazy" frameborder="0" title="Advertisement"></iframe>
      </div>

      ${bodyContent}

      <!-- AD SLOT: ARTICLE END -->
      <div class="ad-container ad-article" style="margin: 32px 0;">
        <!-- JuicyAds placement pending: add actual ad code here when supplied. -->
        <iframe class="ad-frame" src="banner-frame.html" width="728" height="90" scrolling="no" loading="lazy" frameborder="0" title="Advertisement"></iframe>
      </div>
    </div>
    ${unlockInjectedInline ? '' : unlockBoxHtml}
  `;
});
