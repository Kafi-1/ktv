document.addEventListener('DOMContentLoaded', async () => {
  // Theme Toggle
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const moonIcon = document.querySelector('.moon-icon');
  const sunIcon = document.querySelector('.sun-icon');
  
  const savedTheme = localStorage.getItem('skym3u-theme');
  if (savedTheme === 'dark') {
    document.body.classList.add('dark-mode');
    if (moonIcon) moonIcon.style.display = 'none';
    if (sunIcon) sunIcon.style.display = 'block';
  }
  
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      document.body.classList.toggle('dark-mode');
      const isDark = document.body.classList.contains('dark-mode');
      if (isDark) {
        localStorage.setItem('skym3u-theme', 'dark');
        if (moonIcon) moonIcon.style.display = 'none';
        if (sunIcon) sunIcon.style.display = 'block';
      } else {
        localStorage.setItem('skym3u-theme', 'light');
        if (moonIcon) moonIcon.style.display = 'block';
        if (sunIcon) sunIcon.style.display = 'none';
      }
    });
  }

  // Mobile Menu
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const mobileNav = document.getElementById('mobile-nav');
  const closeMobileBtn = document.getElementById('close-mobile-btn');
  
  if (mobileMenuBtn && mobileNav) {
    mobileMenuBtn.addEventListener('click', () => {
      mobileNav.classList.add('open');
      document.body.style.overflow = 'hidden';
    });
  }
  
  if (closeMobileBtn && mobileNav) {
    closeMobileBtn.addEventListener('click', () => {
      mobileNav.classList.remove('open');
      document.body.style.overflow = '';
    });
  }
  
  document.querySelectorAll('.mobile-nav-link').forEach(link => {
    link.addEventListener('click', () => {
      if (mobileNav) mobileNav.classList.remove('open');
      document.body.style.overflow = '';
    });
  });

  // Search Panel
  const searchToggleBtn = document.getElementById('search-toggle-btn');
  const searchPanel = document.getElementById('search-panel');
  const closeSearchBtn = document.getElementById('close-search-btn');
  const siteSearchInput = document.getElementById('site-search-input');
  const searchResultsContainer = document.getElementById('search-results-container');

  if (searchToggleBtn && searchPanel) {
    searchToggleBtn.addEventListener('click', (e) => {
      e.preventDefault();
      searchPanel.classList.toggle('open');
      if (searchPanel.classList.contains('open') && siteSearchInput) {
        siteSearchInput.focus();
      }
    });
  }

  if (closeSearchBtn && searchPanel) {
    closeSearchBtn.addEventListener('click', () => {
      searchPanel.classList.remove('open');
    });
  }

  // Newsletter
  const newsletterForm = document.getElementById('newsletter-form');
  if (newsletterForm) {
    newsletterForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = newsletterForm.querySelector('input[type="email"]').value;
      if (email) {
        alert('Thank you! We will notify you at ' + email);
        newsletterForm.reset();
      }
    });
  }

  // Visitor counter
  const visitorEl = document.getElementById('visitor-count');
  if (visitorEl) {
    let count = parseInt(localStorage.getItem('skym3u-visitors') || '384362', 10);
    count += Math.floor(Math.random() * 3) + 1;
    localStorage.setItem('skym3u-visitors', count);
    visitorEl.textContent = count.toLocaleString();
  }

  // Back to top
  const backToTopBtn = document.getElementById('back-to-top-btn');
  if (backToTopBtn) {
    backToTopBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // ========== LOAD DATA FROM FIREBASE ==========
  showLoading();

  try {
    await loadAllData();  // from firebase.js
    console.log('Loaded posts:', posts.length, '| categories:', categories.length);
  } catch (err) {
    console.error('Failed to load data from Firebase:', err);
  }

  hideLoading();

  // Setup search after data loaded
  if (siteSearchInput && searchResultsContainer) {
    siteSearchInput.addEventListener('input', (e) => {
      const query = e.target.value.toLowerCase().trim();
      if (query.length < 2) {
        searchResultsContainer.innerHTML = '';
        return;
      }
      
      const results = posts.filter(p => {
        const cat = getCategoryById(p.categoryId);
        const catName = cat ? cat.name.toLowerCase() : '';
        return (p.title || '').toLowerCase().includes(query) || 
               (p.excerpt || '').toLowerCase().includes(query) || 
               catName.includes(query);
      });
      
      if (results.length === 0) {
        searchResultsContainer.innerHTML = '<p style="color: var(--text-tertiary); font-size: 14px; padding: 12px;">No matching articles found.</p>';
        return;
      }
      
      let html = '';
      results.forEach(post => {
        html += `
          <a href="post.html?id=${post.id}" class="search-result-item">
            <div class="search-result-img" style="background-image: url('${post.image || ''}')"></div>
            <div class="search-result-content">
              <h4>${post.title || 'Untitled'}</h4>
              <p>${post.excerpt || ''}</p>
            </div>
          </a>
        `;
      });
      searchResultsContainer.innerHTML = html;
    });
  }

  renderSidebar();
  renderHome();
});

function showLoading() {
  const featured = document.getElementById('featured-container');
  const latest = document.getElementById('latest-posts-container');
  if (featured) featured.innerHTML = '<div style="padding:40px;text-align:center;color:var(--text-tertiary)">Loading...</div>';
  if (latest) latest.innerHTML = '<div style="padding:40px;text-align:center;color:var(--text-tertiary)">Loading posts...</div>';
}

function hideLoading() {
  // Will be replaced by render functions
}

function renderSidebar() {
  const sidebarLatestContainer = document.getElementById('sidebar-latest-container');
  if (sidebarLatestContainer) {
    const latestSidebarPosts = posts.filter(p => !p.featured).slice(0, 4);
    let html = '';
    latestSidebarPosts.forEach(post => {
      html += `<a href="post.html?id=${post.id}" class="popular-card group">
          <div class="popular-card-img" style="background-image: url('${post.image || ''}')"></div>
          <div class="popular-card-content">
            <h4 class="popular-card-title group-hover-color">${post.title || 'Untitled'}</h4>
            <p class="popular-card-meta">${post.date || ''}</p>
          </div>
        </a>`;
    });
    sidebarLatestContainer.innerHTML = html || '<p style="font-size:13px;color:var(--text-tertiary);padding:8px;">No posts yet.</p>';
  }

  const popularContainer = document.getElementById('popular-posts-container');
  if (popularContainer) {
    const popularPosts = posts.filter(p => p.popular).slice(0, 4);
    let html = '';
    popularPosts.forEach(post => {
      html += `
        <a href="post.html?id=${post.id}" class="popular-card group">
          <div class="popular-card-img" style="background-image: url('${post.image || ''}')"></div>
          <div class="popular-card-content">
            <h4 class="popular-card-title group-hover-color">${post.title || 'Untitled'}</h4>
            <p class="popular-card-meta">${post.views || '0 Views'}</p>
          </div>
        </a>
      `;
    });
    popularContainer.innerHTML = html || '<p style="font-size:13px;color:var(--text-tertiary);padding:8px;">No popular posts.</p>';
  }

  const categoryContainer = document.getElementById('categories-container');
  if (categoryContainer) {
    let html = '';
    categories.forEach(cat => {
      html += `<a href="index.html#categories-container" class="category-tag">${cat.name}</a>`;
    });
    categoryContainer.innerHTML = html || '<p style="font-size:13px;color:var(--text-tertiary)">No categories.</p>';
  }
}

function renderHome() {
  const featuredContainer = document.getElementById('featured-container');
  const latestContainer = document.getElementById('latest-posts-container');

  if (featuredContainer) {
    const featuredPosts = posts.filter(p => p.featured);
    const mainFeatured = featuredPosts[0];
    
    if (mainFeatured) {
      const category = getCategoryById(mainFeatured.categoryId);
      featuredContainer.innerHTML = `
        <a href="post.html?id=${mainFeatured.id}" class="featured-card">
          <div class="featured-card-link"></div>
          <div class="featured-overlay"></div>
          <div class="featured-bg" style="background-image: url('${mainFeatured.image || ''}')"></div>
          <div class="featured-content">
            ${category ? `<span class="category-pill">${category.name}</span>` : ''}
            <h2 class="featured-title">${mainFeatured.title || 'Untitled'}</h2>
            <p class="featured-excerpt">${mainFeatured.excerpt || ''}</p>
            <div class="featured-meta">
              <span class="meta-author">
                <div class="meta-avatar" style="background-color: var(--text-light)"></div>
                ${mainFeatured.author || 'Admin'}
              </span>
              <span>&bull;</span>
              <span>${mainFeatured.date || ''}</span>
            </div>
          </div>
        </a>
      `;
    } else if (posts.length > 0) {
      // Fallback: show first post as featured if none marked featured
      const first = posts[0];
      const category = getCategoryById(first.categoryId);
      featuredContainer.innerHTML = `
        <a href="post.html?id=${first.id}" class="featured-card">
          <div class="featured-card-link"></div>
          <div class="featured-overlay"></div>
          <div class="featured-bg" style="background-image: url('${first.image || ''}')"></div>
          <div class="featured-content">
            ${category ? `<span class="category-pill">${category.name}</span>` : ''}
            <h2 class="featured-title">${first.title || 'Untitled'}</h2>
            <p class="featured-excerpt">${first.excerpt || ''}</p>
            <div class="featured-meta">
              <span class="meta-author">
                <div class="meta-avatar" style="background-color: var(--text-light)"></div>
                ${first.author || 'Admin'}
              </span>
              <span>&bull;</span>
              <span>${first.date || ''}</span>
            </div>
          </div>
        </a>
      `;
    } else {
      featuredContainer.innerHTML = `
        <div style="padding: 60px 20px; text-align: center; background: var(--bg-white); border-radius: 16px; border: 1px solid var(--border-color);">
          <h2 style="font-size: 22px; margin-bottom: 12px;">No posts yet</h2>
          <p style="color: var(--text-tertiary);">Add posts from Firebase Console → Firestore → posts collection</p>
        </div>
      `;
    }
  }

  if (latestContainer) {
    const latestPosts = posts.filter(p => !p.featured).slice(0, 6);
    // If all are featured or few posts, show remaining
    const toShow = latestPosts.length > 0 ? latestPosts : posts.slice(0, 6);
    
    let html = '';
    toShow.forEach((post, index) => {
      const category = getCategoryById(post.categoryId);
      html += `
        <a href="post.html?id=${post.id}" class="post-card group">
          <div class="post-card-img-wrapper">
            <div class="post-card-img" style="background-image: url('${post.image || ''}')"></div>
          </div>
          <div class="post-card-content">
            ${category ? `<span class="post-card-category">${category.name}</span>` : ''}
            <h3 class="post-card-title group-hover-color">${post.title || 'Untitled'}</h3>
            <p class="post-card-date">${post.date || ''}</p>
          </div>
        </a>
      `;
      // In-content ad after 3rd post
      if (index === 2) {
        html += `
          <div class="ad-in-content-wrapper">
            <div class="ad-container ad-in-content">
              <!-- JuicyAds placement will be added when its actual ad code is available. -->
              <div class="ad-placeholder" aria-label="Advertisement"></div>
            </div>
          </div>
        `;
      }
    });
    latestContainer.innerHTML = html || '<p style="padding:20px;color:var(--text-tertiary)">No posts available. Add data in Firebase.</p>';
  }
}
