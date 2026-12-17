import { auth, db } from "./firebase-config.js";
import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import {
  doc,
  getDoc,
  collection,
  addDoc,
  deleteDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const userNameEl = document.getElementById("userName");
const userWilayaEl = document.getElementById("userWilaya");
const userRoleEl = document.getElementById("userRole");
const userEmailEl = document.getElementById("userEmail");
const logoutBtn = document.getElementById("logoutBtn");
const dashAlert = document.getElementById("dashAlert");
const pageTitle = document.getElementById("pageTitle");

const menuBtns = document.querySelectorAll(".menu-btn");
const tabSections = document.querySelectorAll(".tab-section");
const quickAddOfferBtn = document.getElementById("quickAddOfferBtn");

const offerForm = document.getElementById("offerForm");
const marketList = document.getElementById("marketList");
const offersCountEl = document.getElementById("offersCount");
const totalWeightEl = document.getElementById("totalWeight");

const requestForm = document.getElementById("requestForm");
const requestsList = document.getElementById("requestsList");
const requestsCountEl = document.getElementById("requestsCount");
const detectGpsBtn = document.getElementById("detectGpsBtn");
const gpsStatus = document.getElementById("gpsStatus");
const recentFeed = document.getElementById("recentFeed");

let currentUser = null;
let currentUserProfile = { name: "مستخدم", wilaya: "الجزائر", role: "individual" };
let currentCoords = null;
let latestOffers = [];
let latestRequests = [];

const roleLabels = {
  individual: "فرد",
  organization: "مؤسسة",
  municipality: "بلدية",
  recycling_center: "مركز تدوير"
};

const tabTitles = {
  overview: "نظرة عامة على العمليات",
  market: "سوق المواد القابلة للتدوير",
  requests: "طلبات الجمع وتحديد المواقع (GPS)",
  contracts: "العقود الإلكترونية"
};

function showAlert(msg, type = "error") {
  dashAlert.textContent = msg;
  dashAlert.className = `alert ${type}`;
  setTimeout(() => {
    dashAlert.className = "alert";
    dashAlert.textContent = "";
  }, 4500);
}

function switchTab(tabName) {
  menuBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  tabSections.forEach((sec) => {
    sec.style.display = sec.id === `tab-${tabName}` ? "block" : "none";
  });
  pageTitle.textContent = tabTitles[tabName] || "لوحة التحكم";
}

menuBtns.forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

quickAddOfferBtn.addEventListener("click", () => switchTab("market"));

logoutBtn.addEventListener("click", async () => {
  await signOut(auth);
  window.location.href = "auth.html";
});

detectGpsBtn.addEventListener("click", () => {
  if (!navigator.geolocation) {
    gpsStatus.textContent = "المتصفح لا يدعم تحديد الموقع الجغرافي.";
    return;
  }
  gpsStatus.textContent = "جاري تحديد إحداثياتكِ الجغرافية...";
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      currentCoords = {
        lat: pos.coords.latitude.toFixed(6),
        lng: pos.coords.longitude.toFixed(6)
      };
      gpsStatus.innerHTML = `<i class="fa-solid fa-check-circle" style="color: var(--emerald);"></i> تم تحديد الموقع: <strong>Lat: ${currentCoords.lat}</strong> | <strong>Lng: ${currentCoords.lng}</strong>`;
    },
    () => {
      gpsStatus.textContent = "تعذر الحصول على الموقع تلقائياً. يمكنكِ كتابة العنوان يدوياً في الحقل أدناه.";
    }
  );
});

offerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  const materialType = document.getElementById("materialType").value;
  const weight = parseFloat(document.getElementById("materialWeight").value);
  const price = document.getElementById("materialPrice").value.trim();
  const notes = document.getElementById("materialNotes").value.trim();
  const btn = document.getElementById("saveOfferBtn");

  try {
    btn.disabled = true;
    btn.textContent = "جاري النشر...";

    await addDoc(collection(db, "market_offers"), {
      materialType,
      weight,
      price,
      notes,
      wilaya: currentUserProfile.wilaya,
      ownerName: currentUserProfile.name,
      ownerUid: currentUser.uid,
      createdAt: serverTimestamp()
    });

    offerForm.reset();
    showAlert("تم نشر العرض وحفظه في قاعدة بيانات Firestore بنجاح.", "success");
  } catch (err) {
    console.error(err);
    showAlert("تعذر حفظ العرض، تأكدي من قواعد Firestore أو الاتصال.", "error");
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<i class="fa-solid fa-cloud-arrow-up"></i> نشر العرض في Firestore`;
  }
});

requestForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  const wasteType = document.getElementById("reqWasteType").value.trim();
  const address = document.getElementById("reqAddress").value.trim();
  const btn = document.getElementById("saveRequestBtn");

  try {
    btn.disabled = true;
    btn.textContent = "جاري الإرسال...";

    await addDoc(collection(db, "collection_requests"), {
      wasteType,
      address,
      coords: currentCoords,
      status: "قيد المعالجة",
      requesterName: currentUserProfile.name,
      requesterUid: currentUser.uid,
      createdAt: serverTimestamp()
    });

    requestForm.reset();
    currentCoords = null;
    gpsStatus.textContent = "تم إرسال الطلب — يمكنكِ تحديد موقع جديد لطلب آخر.";
    showAlert("تم تسجيل طلب الجمع بنجاح في قاعدة البيانات.", "success");
  } catch (err) {
    console.error(err);
    showAlert("تعذر إرسال طلب الجمع.", "error");
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> إرسال طلب الجمع`;
  }
});

marketList.addEventListener("click", async (e) => {
  const delBtn = e.target.closest(".delete-offer-btn");
  if (!delBtn) return;
  const offerId = delBtn.dataset.id;
  try {
    await deleteDoc(doc(db, "market_offers", offerId));
    showAlert("تم حذف العرض بنجاح.", "success");
  } catch (err) {
    console.error(err);
    showAlert("تعذر حذف العرض.", "error");
  }
});

function renderOverviewFeed() {
  const combined = [
    ...latestOffers.map((o) => ({
      kind: "عرض سوق",
      title: `${o.materialType} (${o.weight} كغ)`,
      sub: `${o.price} — ${o.ownerName}`
    })),
    ...latestRequests.map((r) => ({
      kind: "طلب جمع GPS",
      title: r.wasteType,
      sub: `${r.address} (${r.status})`
    }))
  ].slice(0, 6);

  if (combined.length === 0) {
    recentFeed.innerHTML = `<p style="color: var(--slate-600);">لا توجد عمليات مسجلة بعد. ابدئي بإضافة عرض في السوق أو طلب جمع.</p>`;
    return;
  }

  recentFeed.innerHTML = combined
    .map(
      (item) => `
      <div class="data-card">
        <div class="data-card-top">
          <span class="tag">${item.kind}</span>
        </div>
        <strong style="color: var(--slate-900);">${item.title}</strong>
        <span style="font-size: 0.85rem; color: var(--slate-600);">${item.sub}</span>
      </div>
    `
    )
    .join("");
}

function listenToCollections() {
  const offersQ = query(collection(db, "market_offers"), orderBy("createdAt", "desc"));
  onSnapshot(offersQ, (snap) => {
    latestOffers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    offersCountEl.textContent = latestOffers.length;
    const sumWeight = latestOffers.reduce((acc, item) => acc + (Number(item.weight) || 0), 0);
    totalWeightEl.textContent = sumWeight.toFixed(1);

    marketList.innerHTML =
      latestOffers.length === 0
        ? `<p style="color: var(--slate-600);">لا توجد عروض حالياً.</p>`
        : latestOffers
            .map(
              (o) => `
          <div class="data-card">
            <div class="data-card-top">
              <span class="tag">${o.materialType}</span>
              <strong>${o.weight} كغ</strong>
            </div>
            <div style="font-weight: 700; color: var(--emerald-dark);">${o.price}</div>
            <p style="font-size: 0.85rem; color: var(--slate-600);">${o.notes || "بدون ملاحظات إضافية"}</p>
            <small style="color: var(--slate-400);">بواسطة: ${o.ownerName} (${o.wilaya || ""})</small>
            ${
              currentUser && o.ownerUid === currentUser.uid
                ? `<div style="margin-top: 6px;"><button type="button" class="btn-danger-sm delete-offer-btn" data-id="${o.id}"><i class="fa-solid fa-trash"></i> حذف العرض</button></div>`
                : ""
            }
          </div>
        `
            )
            .join("");

    renderOverviewFeed();
  });

  const reqQ = query(collection(db, "collection_requests"), orderBy("createdAt", "desc"));
  onSnapshot(reqQ, (snap) => {
    latestRequests = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    requestsCountEl.textContent = latestRequests.length;

    requestsList.innerHTML =
      latestRequests.length === 0
        ? `<p style="color: var(--slate-600);">لا توجد طلبات جمع مسجلة.</p>`
        : latestRequests
            .map(
              (r) => `
          <div class="data-card">
            <div class="data-card-top">
              <span class="tag">${r.status || "جديد"}</span>
              <small style="color: var(--slate-600);">${r.requesterName || ""}</small>
            </div>
            <strong style="color: var(--slate-900);">${r.wasteType}</strong>
            <span style="font-size: 0.85rem; color: var(--slate-600);"><i class="fa-solid fa-location-dot"></i> ${r.address}</span>
            ${
              r.coords
                ? `<small style="color: var(--emerald-dark);">GPS: ${r.coords.lat}, ${r.coords.lng}</small>`
                : `<small style="color: var(--slate-400);">بدون إحداثيات GPS</small>`
            }
          </div>
        `
            )
            .join("");

    renderOverviewFeed();
  });
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "auth.html";
    return;
  }
  currentUser = user;
  userEmailEl.textContent = user.email || "";

  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    if (snap.exists()) {
      currentUserProfile = snap.data();
    }
  } catch (e) {
    console.error(e);
  }

  userNameEl.textContent = currentUserProfile.name || user.email;
  userWilayaEl.textContent = currentUserProfile.wilaya || "الجزائر";
  userRoleEl.innerHTML = `<i class="fa-solid fa-user-check"></i> ${roleLabels[currentUserProfile.role] || "مستخدم"}`;

  listenToCollections();
});

