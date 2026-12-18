import { auth, db } from "./firebase-config.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import {
  doc,
  setDoc,
  getDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const tabLogin = document.getElementById("tabLogin");
const tabRegister = document.getElementById("tabRegister");
const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const authHeading = document.getElementById("authHeading");
const authSub = document.getElementById("authSub");
const authAlert = document.getElementById("authAlert");

function showAlert(message, type = "error") {
  authAlert.textContent = message;
  authAlert.className = `alert show ${type === "success" ? "alert-success" : "alert-error"}`;
}

function hideAlert() {
  authAlert.className = "alert";
  authAlert.textContent = "";
}

function switchMode(mode) {
  hideAlert();
  if (mode === "register") {
    tabRegister.classList.add("active");
    tabLogin.classList.remove("active");
    registerForm.style.display = "block";
    loginForm.style.display = "none";
    authHeading.textContent = "إنشاء حساب جديد";
    authSub.textContent = "اختر نوع حسابك في منظومة EcoTechDZ للبدء";
  } else {
    tabLogin.classList.add("active");
    tabRegister.classList.remove("active");
    loginForm.style.display = "block";
    registerForm.style.display = "none";
    authHeading.textContent = "تسجيل الدخول";
    authSub.textContent = "أدخل بيانات حسابك للوصول إلى صفحتك ولوحة التحكم";
  }
}

tabLogin.addEventListener("click", () => switchMode("login"));
tabRegister.addEventListener("click", () => switchMode("register"));

const params = new URLSearchParams(window.location.search);
if (params.get("mode") === "register") {
  switchMode("register");
}

function goToUserPage(role) {
  const safeRole = role || "individual";
  window.location.href = `user-view.html?role=${encodeURIComponent(safeRole)}`;
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAlert();
  const btn = document.getElementById("loginSubmitBtn");
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  btn.disabled = true;
  btn.textContent = "جاري الدخول...";

  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    let role = "individual";
    try {
      const userSnap = await getDoc(doc(db, "users", cred.user.uid));
      if (userSnap.exists() && userSnap.data().role) {
        role = userSnap.data().role;
      }
    } catch (_) {}
    showAlert("تم تسجيل الدخول بنجاح، جاري تحويلك إلى صفحتك...", "success");
    setTimeout(() => goToUserPage(role), 400);
  } catch (err) {
    console.error("Login error:", err);
    showAlert(`تعذّر تسجيل الدخول (${err.code || err.message}). تأكد من تفعيل Email/Password وإضافة النطاق في Firebase.`);
    btn.disabled = false;
    btn.textContent = "تسجيل الدخول";
  }
});

registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAlert();
  const btn = document.getElementById("registerSubmitBtn");

  const fullName = document.getElementById("regName").value.trim();
  const role = document.getElementById("regRole").value;
  const phone = document.getElementById("regPhone").value.trim();
  const location = document.getElementById("regLocation").value.trim() || "سكيكدة";
  const email = document.getElementById("regEmail").value.trim();
  const password = document.getElementById("regPassword").value;

  if (!role) {
    showAlert("يرجى اختيار نوع الحساب أولاً.");
    return;
  }

  btn.disabled = true;
  btn.textContent = "جاري إنشاء الحساب...";

  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await setDoc(doc(db, "users", cred.user.uid), {
      uid: cred.user.uid,
      fullName,
      role,
      phone,
      location,
      email,
      verified: role === "individual",
      createdAt: serverTimestamp()
    });

    showAlert("تم إنشاء الحساب وحفظ بياناته بنجاح، جاري فتح صفحتك...", "success");
    setTimeout(() => goToUserPage(role), 500);
  } catch (err) {
    console.error("Register error:", err);
    showAlert(`تعذّر إنشاء الحساب (${err.code || err.message}).`);
    btn.disabled = false;
    btn.textContent = "إنشاء الحساب";
  }
});

onAuthStateChanged(auth, async (user) => {
  if (user && !params.get("stay")) {
    try {
      const snap = await getDoc(doc(db, "users", user.uid));
      const role = snap.exists() && snap.data().role ? snap.data().role : "individual";
      goToUserPage(role);
    } catch (_) {
      goToUserPage("individual");
    }
  }
});

