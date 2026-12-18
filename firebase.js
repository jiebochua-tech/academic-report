import { initializeApp } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-app.js";
import { getAuth, signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-auth.js";
import { getFirestore, doc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAnZ40kpu52ij6NNsYq-qUNHMrgVVevWtI",
  authDomain: "acacemic-result.firebaseapp.com",
  projectId: "acacemic-result",
  storageBucket: "acacemic-result.firebasestorage.app",
  messagingSenderId: "290269584834",
  appId: "1:290269584834:web:096482403468f528bcca5b",
  measurementId: "G-6K0LSZ8FZX"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

let currentUser = null;
let unsubscribeSync = null;

window.loginWithGoogle = async () => {
  try {
    await signInWithPopup(auth, provider);
    showToast("Google 登录成功！", "success");
  } catch (error) {
    console.error(error);
    showToast("登录失败：" + error.message, "warning");
  }
};

window.logoutGoogle = async () => {
  try {
    await signOut(auth);
    if (unsubscribeSync) unsubscribeSync();
    showToast("已退出登录", "info");
  } catch (error) {
    console.error(error);
  }
};

onAuthStateChanged(auth, async (user) => {
  const loggedOutDiv = document.getElementById('logged-out-view');
  const loggedInDiv = document.getElementById('logged-in-view');
  const avatarImg = document.getElementById('user-avatar-img');
  const avatarFallback = document.getElementById('user-avatar-fallback');
  const userInfoEl = document.getElementById('user-info');
  const syncIndicator = document.getElementById('nav-sync-indicator');

  if (user) {
    currentUser = user;
    loggedOutDiv.classList.add('hidden');
    loggedInDiv.classList.remove('hidden');

    const displayName = user.displayName || user.email || '已登录账号';
    userInfoEl.innerText = displayName;
    userInfoEl.title = user.email ? `${displayName} (${user.email})` : displayName;

    if (user.photoURL) {
      avatarImg.onload = () => {
        avatarImg.classList.remove('hidden');
        avatarFallback.classList.add('hidden');
      };
      avatarImg.onerror = () => {
        avatarImg.classList.add('hidden');
        avatarFallback.classList.remove('hidden');
      };
      avatarImg.src = user.photoURL;
    } else {
      avatarImg.src = '';
      avatarImg.classList.add('hidden');
      avatarFallback.classList.remove('hidden');
    }

    syncIndicator.classList.remove('hidden');

    listenToCloudData(user.uid);
  } else {
    currentUser = null;
    loggedOutDiv.classList.remove('hidden');
    loggedInDiv.classList.add('hidden');
    avatarImg.src = '';
    avatarImg.classList.add('hidden');
    avatarFallback.classList.remove('hidden');

    syncIndicator.classList.add('hidden');
    if (unsubscribeSync) unsubscribeSync();

    loadState();
    renderTable();
  }
});

function listenToCloudData(uid) {
  const userDocRef = doc(db, "users", uid);
  unsubscribeSync = onSnapshot(userDocRef, (docSnap) => {
    if (docSnap.exists()) {
      const data = docSnap.data();
      if (data.subjects) state.subjects = data.subjects;
      if (data.gradesList) state.gradesList = data.gradesList;
      if (data.globalWeights) DEFAULT_WEIGHTS = data.globalWeights;

      if (!state.activeGrade && state.gradesList.length > 0) {
        state.activeGrade = state.gradesList[ 0 ];
      }

      populateGradeDropdown();
      renderTable();
    } else {
      syncToCloud();
    }
  });
}

async function syncToCloud() {
  if (!currentUser) return;
  try {
    const userDocRef = doc(db, "users", currentUser.uid);
    await setDoc(userDocRef, {
      subjects: state.subjects,
      gradesList: state.gradesList,
      globalWeights: DEFAULT_WEIGHTS,
      updatedAt: new Date().toISOString()
    }, { merge: true });
  } catch (err) {
    console.error("云端同步失败:", err);
  }
}

window.saveState = function() {
  localStorage.setItem('grade_tracker_subjects_v3', JSON.stringify(state.subjects));
  localStorage.setItem('grade_tracker_grades_v3', JSON.stringify(state.gradesList));
  localStorage.setItem('grade_tracker_global_weights', JSON.stringify(DEFAULT_WEIGHTS));

  updateGlobalCards();
  if (state.activePage === 'analytics') updateAnalyticsView();

  if (currentUser) {
    syncToCloud();
  }
};