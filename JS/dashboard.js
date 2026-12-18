import { auth, db } from "./firebase-config.js";
import { suggestWasteCategoryFromFile } from "./waste-ai.js";
import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import {
  collection,
  addDoc,
  onSnapshot,
  updateDoc,
  deleteDoc,
  doc,
  getDoc,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const ROLE_META = {
  individual: {
    label: "فرد (Individual)",
    desc: "نشر عروض بيع أو طلبات شراء، وإرسال طلبات جمع محلية (GPS) ومتابعتها.",
    cardTitle: "إضافة عرض بيع / طلب شراء / طلب جمع",
    defaultOp: "sell_offer",
    listTitle: "سجل العروض وطلبات الجمع"
  },
  company: {
    label: "مؤسسة / ورشة صناعية",
    desc: "إنشاء طلبات تصريف النفايات الصناعية أو طلب مواد قابلة لإعادة التدوير للإنتاج.",
    cardTitle: "طلب تصريف نفايات صناعية أو تزويد مواد",
    defaultOp: "industrial_disposal",
    listTitle: "طلبات التصريف والتزويد الصناعي"
  },
  recycler: {
    label: "مركز إعادة تدوير",
    desc: "إدارة المخزون الرقمي (متاح / محجوز / مباع) واستقبال وتثمين المواد الواردة.",
    cardTitle: "إضافة دفعة للمخزون الرقمي أو طلب تزويد",
    defaultOp: "sell_offer",
    listTitle: "المخزون الرقمي وطلبات الاستقبال"
  },
  collector: {
    label: "جامع تقليدي",
    desc: "استقبال وقبول طلبات الجمع، تسجيل الكميات المجموعة، والتنسيق مع مراكز التدوير والنقل.",
    cardTitle: "تسجيل كمية مجمّعة أو إنشاء عرض / طلب جمع",
    defaultOp: "collection_gps",
    listTitle: "طلبات الجمع والكميات المتاحة"
  },
  transporter: {
    label: "صاحب شاحنة نقل",
    desc: "متابعة مهام الجمع والنقل المرتبطة بـ GPS وتأكيد الاستلام والتسليم.",
    cardTitle: "تسجيل مهمة / توفر نقل (GPS)",
    defaultOp: "collection_gps",
    listTitle: "مهام وطلبات النقل الجغرافية"
  },
  municipality: {
    label: "بلدية (Municipality)",
    desc: "مؤشرات مجمّعة للكميات والعمليات البيئية ضمن النطاق الجغرافي دون كشف بيانات الأفراد الشخصية.",
    cardTitle: "تسجيل مؤشر أو نقطة تجميع بلدية",
    defaultOp: "collection_gps",
    listTitle: "المؤشرات والعمليات المجمّعة"
  },
  admin: {
    label: "إدارة EcoTechDZ (Admin)",
    desc: "متابعة كافة العمليات والصفقات والكميات وإدارة واعتماد الحسابات.",
    cardTitle: "إضافة أو متابعة عملية في المنظومة",
    defaultOp: "sell_offer",
    listTitle: "جميع العمليات المسجلة في المنصة"
  }
};

const OP_LABELS = {
  sell_offer: "عرض بيع",
  buy_request: "طلب شراء",
  industrial_disposal: "تصريف صناعي",
  collection_gps: "جمع ونقل GPS"
};

let currentUser = null;
let currentRole = "individual";
let allOperations = [];
let unsubscribeOps = null;
let unsubscribeUsers = null;

const params = new URLSearchParams(window.location.search);
const roleSwitcher = document.getElementById("roleSwitcher");
const dashAlert = document.getElementById("dashAlert");
const operationsList = document.getElementById("operationsList");
const adminUsersSection = document.getElementById("adminUsersSection");
const adminUsersList = document.getElementById("adminUsersList");
const detectWasteBtn = document.getElementById("detectWasteBtn");
const wasteImageInput = document.getElementById("wasteImageInput");
const aiDetectionStatus = document.getElementById("aiDetectionStatus");
const subCategoryInput = document.getElementById("subCategoryInput");

function showAlert(msg, type = "error") {
  dashAlert.textContent = msg;
  dashAlert.className = `alert show ${type === "success" ? "alert-success" : "alert-error"}`;
}

function applyRoleUI(role) {
  currentRole = ROLE_META[role] ? role : "individual";
  const meta = ROLE_META[currentRole];

  roleSwitcher.value = currentRole;
  document.getElementById("headerRoleSub").textContent = `فضاء ${meta.label}`;
  document.getElementById("welcomeDesc").textContent = meta.desc;
  document.getElementById("activeRoleBadge").textContent = `نوع الحساب: ${meta.label}`;
  document.getElementById("actionCardTitle").textContent = meta.cardTitle;
  document.getElementById("listSectionTitle").textContent = meta.listTitle;
  document.getElementById("opKind").value = meta.defaultOp;

  renderOperations();
  if (currentUser) {
    startListenersForUser(currentUser);
  }
}

if (detectWasteBtn) {
  detectWasteBtn.addEventListener("click", () => {
    const file = wasteImageInput?.files?.[0];
    const currentNotes = document.getElementById("notesField").value;
    const suggestion = suggestWasteCategoryFromFile(file, currentNotes);

    const categorySelect = document.getElementById("wasteCategory");
    const hasOption = Array.from(categorySelect.options).some((o) => o.value === suggestion.category);
    if (hasOption) categorySelect.value = suggestion.category;

    if (subCategoryInput) subCategoryInput.value = suggestion.subCategory;
    if (aiDetectionStatus) {
      aiDetectionStatus.textContent = `اقتراح: ${suggestion.category} (${suggestion.confidence})`;
    }
  });
}

roleSwitcher.addEventListener("change", (e) => {
  const nextRole = e.target.value;
  const nextUrl = new URL(window.location.href);
  nextUrl.searchParams.set("role", nextRole);
  window.history.replaceState({}, "", nextUrl);
  applyRoleUI(nextRole);
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
  await signOut(auth);
  window.location.href = "index.html";
});

document.getElementById("mainActionForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) {
    showAlert("يرجى تسجيل الدخول أولاً لحفظ العمليات في قاعدة البيانات.");
    return;
  }

  const btn = document.getElementById("submitActionBtn");
  btn.disabled = true;
  btn.textContent = "جاري الحفظ...";

  const opKind = document.getElementById("opKind").value;
  const category = document.getElementById("wasteCategory").value;
  const subCategory = subCategoryInput ? subCategoryInput.value.trim() : "";
  const quantityKg = Number(document.getElementById("quantityKg").value) || 0;
  const priceOrBudget = Number(document.getElementById("priceOrBudget").value) || 0;
  const gpsLocation = document.getElementById("gpsLocation").value.trim();
  const notes = document.getElementById("notesField").value.trim();

  try {
    await addDoc(collection(db, "operations"), {
      opKind,
      category,
      subCategory,
      quantityKg,
      priceOrBudget,
      gpsLocation,
      notes,
      status: "متاح",
      createdByRole: currentRole,
      ownerUid: currentUser.uid,
      ownerEmail: currentUser.email,
      createdAt: serverTimestamp()
    });

    e.target.reset();
    if (aiDetectionStatus) aiDetectionStatus.textContent = "";
    document.getElementById("opKind").value = ROLE_META[currentRole].defaultOp;
    showAlert("تم حفظ العملية ونشرها بنجاح.", "success");
  } catch (err) {
    console.error("Save operation error:", err);
    showAlert(`تعذّر حفظ العملية (${err.code || err.message}).`);
  } finally {
    btn.disabled = false;
    btn.textContent = "حفظ ونشر العملية";
  }
});

function renderStats(list) {
  const marketCount = list.filter((i) => i.opKind === "sell_offer" || i.opKind === "buy_request").length;
  const gpsCount = list.filter((i) => i.opKind === "collection_gps" || i.opKind === "industrial_disposal").length;
  const totalKg = list.reduce((sum, i) => sum + (Number(i.quantityKg) || 0), 0);
  const doneOrReserved = list.filter((i) => i.status === "محجوز" || i.status === "مكتمل").length;

  document.getElementById("stat1Val").textContent = marketCount;
  document.getElementById("stat2Val").textContent = gpsCount;
  document.getElementById("stat3Val").textContent = `${totalKg.toLocaleString("ar-DZ")} كغ`;
  document.getElementById("stat4Val").textContent = doneOrReserved;
}

function renderOperations() {
  const searchVal = (document.getElementById("searchInput").value || "").trim().toLowerCase();
  const filterVal = document.getElementById("filterType").value;

  const filtered = allOperations.filter((item) => {
    const matchesType = filterVal === "ALL" || item.opKind === filterVal;
    const text = `${item.category || ""} ${item.subCategory || ""} ${item.gpsLocation || ""} ${item.status || ""} ${item.notes || ""}`.toLowerCase();
    const matchesSearch = !searchVal || text.includes(searchVal);
    return matchesType && matchesSearch;
  });

  renderStats(allOperations);

  if (!filtered.length) {
    operationsList.innerHTML = `<p style="color: var(--text-muted);">لا توجد عمليات مطابقة حالياً.</p>`;
    return;
  }

  operationsList.innerHTML = filtered
    .map((item) => {
      const isOwner = currentUser && item.ownerUid === currentUser.uid;
      const badgeClass = item.status === "محجوز" || item.status === "مكتمل" ? "badge badge-ok" : "badge";
      const locationDisplay = currentRole === "municipality" && item.createdByRole === "individual"
        ? "نطاق بلدي مجمع (الخصوصية محفوظة)"
        : (item.gpsLocation || "غير محدد");

      return `
        <div class="list-item">
          <div class="list-item-top">
            <strong>${OP_LABELS[item.opKind] || item.opKind} — ${item.category}${item.subCategory ? ` (${item.subCategory})` : ""}</strong>
            <span class="${badgeClass}">${item.status || "متاح"}</span>
          </div>
          <p style="font-size: 0.88rem; color: var(--text-muted);">
            الكمية: <strong style="color: var(--text-main);">${item.quantityKg} كغ</strong>
            ${item.priceOrBudget ? ` • السعر/الميزانية: <strong style="color: var(--gold);">${item.priceOrBudget} د.ج</strong>` : ""}
            • الموقع: ${locationDisplay}
          </p>
          ${item.notes ? `<p style="font-size: 0.84rem; color: var(--text-muted); margin-top: 4px;">${item.notes}</p>` : ""}
          <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px;">
            ${item.status === "متاح" ? `<button type="button" class="btn btn-success btn-sm" data-action="reserve" data-id="${item.id}">حجز / قبول</button>` : ""}
            ${item.status === "محجوز" ? `<button type="button" class="btn btn-primary btn-sm" data-action="complete" data-id="${item.id}">تأكيد الإتمام</button>` : ""}
            ${(isOwner || currentRole === "admin") ? `<button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${item.id}">حذف</button>` : ""}
          </div>
        </div>
      `;
    })
    .join("");
}

operationsList.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const action = btn.dataset.action;
  const id = btn.dataset.id;

  try {
    if (action === "reserve") {
      await updateDoc(doc(db, "operations", id), { status: "محجوز" });
    } else if (action === "complete") {
      await updateDoc(doc(db, "operations", id), { status: "مكتمل" });
    } else if (action === "delete") {
      await deleteDoc(doc(db, "operations", id));
    }
  } catch (err) {
    console.error("Action update error:", err);
    showAlert(`تعذّر تحديث حالة العملية (${err.code || err.message}).`);
  }
});

adminUsersList?.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-verify-uid]");
  if (!btn) return;
  try {
    await updateDoc(doc(db, "users", btn.dataset.verifyUid), {
      verified: btn.dataset.verified === "true"
    });
  } catch (err) {
    console.error("Verify user error:", err);
    showAlert(`تعذّر تحديث حالة اعتماد الحساب (${err.code || err.message}).`);
  }
});

document.getElementById("searchInput").addEventListener("input", renderOperations);
document.getElementById("filterType").addEventListener("change", renderOperations);

document.getElementById("exportCsvBtn").addEventListener("click", () => {
  const rows = [
    ["النوع", "المادة", "الصنف_الفرعي", "الكمية_كغ", "السعر_دج", "الموقع", "الحالة"],
    ...allOperations.map((i) => [
      OP_LABELS[i.opKind] || i.opKind,
      i.category || "",
      i.subCategory || "",
      i.quantityKg || 0,
      i.priceOrBudget || 0,
      i.gpsLocation || "",
      i.status || ""
    ])
  ];
  const csv = "\uFEFF" + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "ecotechdz-operations.csv";
  a.click();
  URL.revokeObjectURL(url);
});

function startListenersForUser() {
  if (unsubscribeOps) unsubscribeOps();
  if (unsubscribeUsers) unsubscribeUsers();

  const qOps = query(collection(db, "operations"), orderBy("createdAt", "desc"));
  unsubscribeOps = onSnapshot(
    qOps,
    (snap) => {
      allOperations = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderOperations();
    },
    (err) => {
      console.error("Snapshot error:", err);
      operationsList.innerHTML = `<p style="color: var(--text-muted);">تعذّر قراءة العمليات (${err.code || err.message}).</p>`;
    }
  );

  if (currentRole === "admin" && adminUsersSection && adminUsersList) {
    adminUsersSection.style.display = "block";
    unsubscribeUsers = onSnapshot(
      collection(db, "users"),
      (snap) => {
        const users = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        adminUsersList.innerHTML = users.length
          ? users.map((u) => `
              <div class="list-item">
                <div class="list-item-top">
                  <strong>${u.fullName || "بدون اسم"}</strong>
                  <span class="badge">${u.role || "individual"}</span>
                </div>
                <p style="font-size:0.85rem;color:var(--text-muted);">
                  ${u.email || ""} • ${u.phone || ""} • ${u.location || ""} • الحالة: ${u.verified ? "معتمد" : "قيد المراجعة"}
                </p>
                <div style="margin-top:8px;">
                  <button type="button" class="btn btn-success btn-sm" data-verify-uid="${u.id}" data-verified="${!u.verified}">
                    ${u.verified ? "إلغاء الاعتماد" : "اعتماد الحساب"}
                  </button>
                </div>
              </div>
            `).join("")
          : `<p style="color:var(--text-muted);">لا توجد حسابات مسجلة بعد.</p>`;
      },
      (err) => {
        adminUsersList.innerHTML = `<p style="color:var(--text-muted);">تعذّر قراءة قائمة الحسابات (${err.code || err.message}). تأكد أن حسابك يحمل دور admin في Firestore.</p>`;
      }
    );
  } else if (adminUsersSection) {
    adminUsersSection.style.display = "none";
  }
}

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  if (!user) {
    operationsList.innerHTML = `<p style="color: var(--text-muted);">سجّلي الدخول لعرض العمليات وحفظها في قاعدة البيانات.</p>`;
    return;
  }

  let roleFromUrl = params.get("role");
  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    const dbRole = snap.exists() && snap.data().role ? snap.data().role : "individual";
    if (!roleFromUrl) roleFromUrl = dbRole;
  } catch (_) {}

  applyRoleUI(roleFromUrl || "individual");
});

