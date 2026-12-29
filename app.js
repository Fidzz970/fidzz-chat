import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  onSnapshot,
  collection,
  query,
  where,
  orderBy,
  addDoc,
  getDocs,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Konfigurasi Firebase well-4d139
const firebaseConfig = {
  apiKey: "AIzaSyDKCuDj-l9YQgfO614TgvdL1er8KanA2Rs",
  authDomain: "well-4d139.firebaseapp.com",
  projectId: "well-4d139",
  storageBucket: "well-4d139.firebasestorage.app",
  messagingSenderId: "799895075700",
  appId: "1:799895075700:web:b198ff5521def0e6944a21",
  measurementId: "G-2Q6VGN586W",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const DEVELOPER_PHONE = "6283897823850";
const WHATSAPP_CHANNEL_URL = "https://whatsapp.com/channel/0029Vb9QHXBKrWR0nkQjp11Q";

let currentUser = null;
let currentProfile = null;
let isRegisterMode = false;
let activeChatId = null;
let unsubMessages = null;
let maintEnabled = false;
let aiHistory = [];
let attachedFile = null; // { name, content }

const $ = (id) => document.getElementById(id);

function normalizePhone(raw) {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = "62" + digits.slice(1);
  else if (!digits.startsWith("62") && digits.length <= 12) digits = "62" + digits;
  return digits;
}

function phoneToEmail(phone) {
  return `${phone}@fidzzchat.local`;
}

// Theme Toggle
$("btn-theme").addEventListener("click", () => {
  const html = document.documentElement;
  html.dataset.theme = html.dataset.theme === "dark" ? "light" : "dark";
});

// Bottom Navigation
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    btn.classList.add("active");
    $(btn.dataset.target).classList.add("active");
  });
});

// Preview Modal Close
$("btn-close-preview").addEventListener("click", () => {
  $("preview-modal").classList.add("hidden");
  $("preview-frame").srcdoc = "";
});

// Auth Tabs
$("tab-login").addEventListener("click", () => {
  isRegisterMode = false;
  $("tab-login").classList.add("active");
  $("tab-register").classList.remove("active");
  $("register-fields").classList.add("hidden");
  $("auth-submit").textContent = "Masuk";
  $("auth-subtitle").textContent = "Masuk dengan nomor telepon & password";
});

$("tab-register").addEventListener("click", () => {
  isRegisterMode = true;
  $("tab-register").classList.add("active");
  $("tab-login").classList.remove("active");
  $("register-fields").classList.remove("hidden");
  $("auth-submit").textContent = "Daftar Sekarang";
  $("auth-subtitle").textContent = "Daftar cepat tanpa verifikasi SMS";
});

// Auth Submit
$("auth-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const phone = normalizePhone($("auth-phone").value.trim());
  const password = $("auth-password").value;
  const errEl = $("auth-error");
  errEl.classList.add("hidden");

  if (phone.length < 10) {
    errEl.textContent = "Masukkan nomor telepon yang valid.";
    errEl.classList.remove("hidden");
    return;
  }

  try {
    $("auth-submit").disabled = true;
    const email = phoneToEmail(phone);

    if (isRegisterMode) {
      const username = ($("auth-username").value.trim() || `user_${phone.slice(-4)}`).toLowerCase();
      const displayName = $("auth-name").value.trim() || username;
      const cred = await createUserWithEmailAndPassword(auth, email, password);

      const role = phone === DEVELOPER_PHONE ? "developer" : "user";
      await setDoc(doc(db, "users", cred.user.uid), {
        uid: cred.user.uid,
        phone,
        username,
        displayName,
        role,
        createdAt: serverTimestamp(),
      });
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
  } catch (err) {
    errEl.textContent = err.message.replace("Firebase:", "").trim();
    errEl.classList.remove("hidden");
  } finally {
    $("auth-submit").disabled = false;
  }
});

$("btn-logout").addEventListener("click", () => signOut(auth));

// Maintenance Real-Time
function applyMaintenanceUI() {
  const isDev = currentProfile?.role === "developer";
  if (maintEnabled && !isDev) {
    $("maintenance-screen").classList.remove("hidden");
  } else {
    $("maintenance-screen").classList.add("hidden");
  }
  if (isDev) {
    $("btn-toggle-maint").textContent = maintEnabled
      ? "Matikan Mode Maintenance"
      : "Aktifkan Mode Maintenance";
  }
}

onSnapshot(doc(db, "app_config", "global"), (snap) => {
  if (snap.exists()) {
    const data = snap.data();
    maintEnabled = !!data.maintenance;
    if (data.maintenanceMessage) {
      $("maintenance-message").textContent = data.maintenanceMessage;
    }
    $("maintenance-wa-link").href = data.whatsappChannel || WHATSAPP_CHANNEL_URL;
    applyMaintenanceUI();
  }
});

$("btn-toggle-maint").addEventListener("click", async () => {
  if (currentProfile?.role !== "developer") return;
  try {
    await setDoc(
      doc(db, "app_config", "global"),
      {
        maintenance: !maintEnabled,
        maintenanceMessage: $("dev-maint-msg").value.trim(),
        whatsappChannel: WHATSAPP_CHANNEL_URL,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    $("dev-status").textContent = !maintEnabled
      ? "Mode Maintenance diaktifkan."
      : "Mode Maintenance dimatikan.";
  } catch (err) {
    $("dev-status").textContent = "Gagal mengubah status: " + err.message;
  }
});

// Auth State Observer
onAuthStateChanged(auth, async (user) => {
  $("splash-screen").classList.add("hidden");
  if (!user) {
    currentUser = null;
    currentProfile = null;
    $("app-shell").classList.add("hidden");
    $("auth-screen").classList.remove("hidden");
    applyMaintenanceUI();
    return;
  }

  currentUser = user;
  const snap = await getDoc(doc(db, "users", user.uid));
  currentProfile = snap.exists()
    ? snap.data()
    : { uid: user.uid, phone: user.email.split("@")[0], username: "user", displayName: "Pengguna", role: "user" };

  $("profile-name").textContent = currentProfile.displayName;
  $("profile-username").textContent = "@" + currentProfile.username;
  $("profile-phone").textContent = "+" + currentProfile.phone;
  $("profile-role").textContent = currentProfile.role;
  $("user-badge").textContent = currentProfile.role === "developer" ? "DEVELOPER" : "User";

  if (currentProfile.role === "developer") $("dev-panel").classList.remove("hidden");
  else $("dev-panel").classList.add("hidden");

  $("auth-screen").classList.add("hidden");
  $("app-shell").classList.remove("hidden");
  applyMaintenanceUI();
  loadChatList();
});

// Real-Time Chat List
function loadChatList() {
  if (!currentUser) return;
  const q = query(collection(db, "chats"), where("members", "array-contains", currentUser.uid));
  onSnapshot(q, (snapshot) => {
    const listEl = $("chat-list");
    listEl.innerHTML = "";
    if (snapshot.empty) {
      listEl.innerHTML = `<p class="empty-state">Belum ada percakapan.</p>`;
      return;
    }
    snapshot.forEach((docSnap) => {
      const chat = docSnap.data();
      const title = chat.title || "Chat Pribadi";
      const div = document.createElement("div");
      div.className = "chat-item" + (docSnap.id === activeChatId ? " active" : "");
      div.innerHTML = `<b>${title}</b><br><small style="opacity:.6">${chat.lastMessage || "Mulai mengobrol..."}</small>`;
      div.onclick = () => openChat(docSnap.id, title);
      listEl.appendChild(div);
    });
  });
}

$("btn-new-chat").addEventListener("click", async () => {
  const targetRaw = prompt("Masukkan nomor telepon tujuan (contoh: 081234567890):");
  if (!targetRaw) return;
  const targetPhone = normalizePhone(targetRaw);

  const q = query(collection(db, "users"), where("phone", "==", targetPhone));
  const res = await getDocs(q);
  if (res.empty) {
    alert("Pengguna dengan nomor tersebut belum terdaftar di FIDZZ CHAT.");
    return;
  }
  const targetUser = res.docs[0].data();
  const chatDoc = await addDoc(collection(db, "chats"), {
    title: `${targetUser.displayName} (+${targetUser.phone})`,
    members: [currentUser.uid, targetUser.uid],
    lastMessage: "",
    createdAt: serverTimestamp(),
  });
  openChat(chatDoc.id, `${targetUser.displayName} (+${targetUser.phone})`);
});

function openChat(chatId, title) {
  activeChatId = chatId;
  $("active-chat-title").textContent = title;
  $("chat-form").classList.remove("hidden");

  if (unsubMessages) unsubMessages();
  const msgQ = query(collection(db, "chats", chatId, "messages"), orderBy("createdAt", "asc"));
  unsubMessages = onSnapshot(msgQ, (snap) => {
    const area = $("chat-messages");
    area.innerHTML = "";
    snap.forEach((m) => {
      const data = m.data();
      const b = document.createElement("div");
      b.className = "bubble " + (data.senderId === currentUser.uid ? "me" : "other");
      b.textContent = data.text;
      area.appendChild(b);
    });
    area.scrollTop = area.scrollHeight;
  });
}

$("chat-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!activeChatId) return;
  const text = $("chat-input").value.trim();
  if (!text) return;
  $("chat-input").value = "";

  await addDoc(collection(db, "chats", activeChatId, "messages"), {
    senderId: currentUser.uid,
    text,
    createdAt: serverTimestamp(),
  });
  await setDoc(doc(db, "chats", activeChatId), { lastMessage: text }, { merge: true });
});

// Upload File untuk AI Agent
$("btn-upload-file").addEventListener("click", () => $("ai-file-input").click());

$("ai-file-input").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    attachedFile = { name: file.name, content: String(reader.result || "") };
    $("ai-file-name").textContent = `📄 ${file.name}`;
    $("ai-file-chip").classList.remove("hidden");
  };
  reader.readAsText(file);
});

$("btn-remove-file").addEventListener("click", () => {
  attachedFile = null;
  $("ai-file-input").value = "";
  $("ai-file-chip").classList.add("hidden");
});

// Render Balasan AI dengan Blok Kode + Tombol Copy, Download & Preview HTML
function extFromLang(lang) {
  const map = { html: "html", css: "css", javascript: "js", js: "js", python: "py", py: "py", json: "json", md: "md", sql: "sql" };
  return map[(lang || "").toLowerCase()] || "txt";
}

function downloadTextFile(filename, content) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function renderAIMessage(container, text) {
  container.innerHTML = "";
  const regex = /```(\w*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const span = document.createElement("div");
      span.textContent = text.slice(lastIndex, match.index);
      container.appendChild(span);
    }

    const lang = match[1] || "txt";
    const code = match[2];
    const ext = extFromLang(lang);

    const card = document.createElement("div");
    card.className = "code-card";

    const header = document.createElement("div");
    header.className = "code-card-header";
    header.innerHTML = `<span>${lang.toUpperCase()}</span>`;

    const actions = document.createElement("div");
    actions.className = "code-actions";

    const btnCopy = document.createElement("button");
    btnCopy.textContent = "Copy";
    btnCopy.onclick = () => {
      navigator.clipboard.writeText(code);
      btnCopy.textContent = "Disalin!";
      setTimeout(() => (btnCopy.textContent = "Copy"), 1500);
    };

    const btnDl = document.createElement("button");
    btnDl.textContent = `Download .${ext}`;
    btnDl.onclick = () => downloadTextFile(`fidzz-ai.${ext}`, code);

    actions.appendChild(btnCopy);
    actions.appendChild(btnDl);

    if (ext === "html") {
      const btnPrev = document.createElement("button");
      btnPrev.textContent = "Preview";
      btnPrev.onclick = () => {
        $("preview-frame").srcdoc = code;
        $("preview-modal").classList.remove("hidden");
      };
      actions.appendChild(btnPrev);
    }

    header.appendChild(actions);

    const pre = document.createElement("pre");
    const codeEl = document.createElement("code");
    codeEl.textContent = code;
    pre.appendChild(codeEl);

    card.appendChild(header);
    card.appendChild(pre);
    container.appendChild(card);

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    const rest = document.createElement("div");
    rest.textContent = text.slice(lastIndex);
    container.appendChild(rest);
  }
}

// AI Agent Chat
$("btn-ai-clear").addEventListener("click", () => {
  aiHistory = [];
  $("ai-messages").innerHTML = `<div class="bubble ai">Percakapan baru dimulai. Ada yang bisa saya bantu?</div>`;
});

$("ai-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const rawPrompt = $("ai-input").value.trim();
  if (!rawPrompt && !attachedFile) return;

  let finalPrompt = rawPrompt;
  let displayPrompt = rawPrompt;
  if (attachedFile) {
    finalPrompt = `${rawPrompt || "Analisis file berikut:"}\n\n[File: ${attachedFile.name}]\n\`\`\`\n${attachedFile.content}\n\`\`\``;
    displayPrompt = `${rawPrompt || "Analisis file:"}\n📎 ${attachedFile.name}`;
    attachedFile = null;
    $("ai-file-input").value = "";
    $("ai-file-chip").classList.add("hidden");
  }

  $("ai-input").value = "";
  const area = $("ai-messages");
  const userBubble = document.createElement("div");
  userBubble.className = "bubble me";
  userBubble.textContent = displayPrompt;
  area.appendChild(userBubble);

  const aiBubble = document.createElement("div");
  aiBubble.className = "bubble ai";
  aiBubble.textContent = "Sedang berpikir...";
  area.appendChild(aiBubble);
  area.scrollTop = area.scrollHeight;

  aiHistory.push({ role: "user", content: finalPrompt });

  try {
    const res = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: $("ai-model").value, messages: aiHistory }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Terjadi kesalahan pada AI.");

    const reply = data?.choices?.[0]?.message?.content || "Tidak ada respons.";
    aiHistory.push({ role: "assistant", content: reply });
    renderAIMessage(aiBubble, reply);
  } catch (err) {
    aiBubble.textContent = "Error: " + err.message;
  }
  area.scrollTop = area.scrollHeight;
});