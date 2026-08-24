// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyADKaOpS2akpVM4RCVC7z1qY0YgolOndBw",
  authDomain: "chat-bot-gptai.firebaseapp.com",
  projectId: "chat-bot-gptai",
  storageBucket: "chat-bot-gptai.firebasestorage.app",
  messagingSenderId: "431252449054",
  appId: "1:431252449054:web:50549cdf266d4f0ff60b0f"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

// Enable offline persistence (helps sometimes)
try {
  db.enablePersistence({ synchronizeTabs: true }).catch((err) => {
    if (err.code === 'failed-precondition') {
      console.warn('Persistence failed: multiple tabs open');
    } else if (err.code === 'unimplemented') {
      console.warn('Persistence not available in this browser');
    }
  });
} catch (e) {}

// Global data
let posts = [];
let categories = [];

async function fetchCategories() {
  try {
    const snapshot = await db.collection('categories').get();
    categories = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    // Sort client-side
    categories.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    return categories;
  } catch (error) {
    console.error('Error fetching categories:', error);
    categories = [];
    throw error;
  }
}

async function fetchPosts() {
  try {
    const snapshot = await db.collection('posts').get();
    posts = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    // Sort by createdAt if available, else keep order
    posts.sort((a, b) => {
      const ta = a.createdAt?.toMillis?.() || a.createdAt?.seconds * 1000 || 0;
      const tb = b.createdAt?.toMillis?.() || b.createdAt?.seconds * 1000 || 0;
      return tb - ta;
    });
    return posts;
  } catch (error) {
    console.error('Error fetching posts:', error);
    posts = [];
    throw error;
  }
}

function getCategoryById(id) {
  return categories.find(c => c.id === id) || null;
}

async function loadAllData() {
  try {
    await Promise.all([fetchCategories(), fetchPosts()]);
    console.log('Loaded posts:', posts.length, '| categories:', categories.length);
    return { posts, categories };
  } catch (error) {
    console.error('Firebase load failed:', error.code, error.message);
    
    // Show user-friendly message on page if possible
    const featured = document.getElementById('featured-container');
    if (featured) {
      featured.innerHTML = `
        <div style="padding:40px 20px;text-align:center;background:var(--bg-white);border-radius:16px;border:1px solid var(--border-color);">
          <h2 style="font-size:20px;margin-bottom:12px;color:#ef4444;">⚠️ Database Connection Failed</h2>
          <p style="color:var(--text-tertiary);font-size:14px;line-height:1.6;max-width:480px;margin:0 auto;">
            Firebase could not connect.<br><br>
            <strong>Common fixes:</strong><br>
            1. Open site with <b>Live Server</b> (not file://)<br>
            2. Check internet connection<br>
            3. Firebase Console → Firestore → Create database<br>
            4. Update Security Rules (allow read)<br>
            5. Disable AdBlock / VPN temporarily
          </p>
          <p style="margin-top:16px;font-size:12px;color:var(--text-light);">Error: ${error.code || error.message}</p>
        </div>
      `;
    }
    throw error;
  }
}
