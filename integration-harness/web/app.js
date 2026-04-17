const state = {
  baseUrl: localStorage.getItem("lakipass.baseUrl") || "http://localhost:4000/api",
  customerAccessToken: localStorage.getItem("lakipass.customerAccessToken") || "",
  operatorAccessToken: localStorage.getItem("lakipass.operatorAccessToken") || "",
  customerRefreshToken: localStorage.getItem("lakipass.customerRefreshToken") || "",
  resetOtpCode: ""
};

const el = (id) => document.getElementById(id);
const out = el("output");

function write(title, payload) {
  const text = typeof payload === "string" ? payload : JSON.stringify(payload, null, 2);
  out.textContent = `[${new Date().toISOString()}] ${title}\n${text}`;
}

async function api(path, options = {}) {
  const url = `${state.baseUrl}${path}`;
  const res = await fetch(url, options);
  let body;
  try {
    body = await res.json();
  } catch {
    body = { raw: await res.text() };
  }
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status}`);
    err.response = body;
    throw err;
  }
  return body;
}

function authHeaders(token, extra = {}) {
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra
  };
}

function randomIdempotencyKey() {
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function customerLogin() {
  const body = await api("/auth/login", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      phone: el("customerPhone").value.trim(),
      password: el("password").value
    })
  });
  state.customerAccessToken = body.accessToken;
  state.customerRefreshToken = body.refreshToken;
  localStorage.setItem("lakipass.customerAccessToken", state.customerAccessToken);
  localStorage.setItem("lakipass.customerRefreshToken", state.customerRefreshToken);
  write("Customer login success", body);
}

async function requestPasswordOtp() {
  const phone = el("resetPhone").value.trim();
  const body = await api("/auth/password/otp/request", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ phone })
  });
  if (body?.mockOtpCode) {
    state.resetOtpCode = body.mockOtpCode;
    el("resetOtpCode").value = body.mockOtpCode;
  }
  write("Password reset OTP requested", body);
}

async function verifyPasswordOtp() {
  const phone = el("resetPhone").value.trim();
  const code = el("resetOtpCode").value.trim();
  if (!code) {
    write("Verify reset OTP error", "OTP code is required");
    return;
  }
  const body = await api("/auth/password/otp/verify", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ phone, code })
  });
  write("Password reset OTP verified", body);
}

async function resetPassword() {
  const phone = el("resetPhone").value.trim();
  const newPassword = el("newPassword").value;
  if (!newPassword || newPassword.length < 8) {
    write("Reset password error", "New password must be at least 8 characters");
    return;
  }
  const body = await api("/auth/password/reset", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ phone, newPassword })
  });
  write("Password reset complete", body);
}

async function operatorLogin() {
  const body = await api("/auth/login", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      phone: el("operatorPhone").value.trim(),
      password: el("password").value
    })
  });
  state.operatorAccessToken = body.accessToken;
  localStorage.setItem("lakipass.operatorAccessToken", state.operatorAccessToken);
  write("Operator login success", body);
}

async function listPlaygrounds() {
  if (!state.customerAccessToken) {
    write("List playgrounds error", "Login as customer first");
    return;
  }
  const body = await api("/playgrounds?page=1&limit=20", {
    method: "GET",
    headers: authHeaders(state.customerAccessToken)
  });
  const first = body?.items?.[0];
  if (first?.id) {
    el("playgroundId").value = first.id;
  }
  write("Playgrounds listed", body);
}

async function customerMe() {
  const body = await api("/auth/me", {
    method: "GET",
    headers: authHeaders(state.customerAccessToken)
  });
  write("Customer /auth/me", body);
}

async function customerWallet() {
  const body = await api("/wallet/me", {
    method: "GET",
    headers: authHeaders(state.customerAccessToken)
  });
  write("Customer wallet", body);
}

async function purchasePackage() {
  const packageId = el("packageId").value.trim();
  if (!packageId) {
    write("Purchase error", "packageId is required");
    return;
  }
  const inputKey = el("idempotencyKey").value.trim();
  const key = inputKey || randomIdempotencyKey();
  if (!inputKey) {
    el("idempotencyKey").value = key;
  }
  const body = await api("/wallet/purchase", {
    method: "POST",
    headers: authHeaders(state.customerAccessToken, { "Idempotency-Key": key }),
    body: JSON.stringify({ packageId })
  });
  write("Wallet purchase", body);
}

async function generateQr() {
  const playgroundId = el("playgroundId").value.trim();
  if (!playgroundId) {
    write("Generate QR error", "playgroundId is required");
    return;
  }
  const body = await api("/qr-sessions/generate", {
    method: "POST",
    headers: authHeaders(state.customerAccessToken),
    body: JSON.stringify({ playgroundId })
  });
  if (body?.qrPayload) {
    el("qrPayload").value = body.qrPayload;
  }
  write("QR generated", body);
}

async function validateEntry() {
  const qrPayload = el("qrPayload").value.trim();
  if (!qrPayload) {
    write("Validate entry error", "qrPayload is required");
    return;
  }
  const body = await api("/entry/validate", {
    method: "POST",
    headers: authHeaders(state.operatorAccessToken),
    body: JSON.stringify({ qrPayload })
  });
  write("Entry validation", body);
}

function bind(id, fn) {
  el(id).addEventListener("click", async () => {
    try {
      await fn();
    } catch (error) {
      write(`${id} failed`, {
        error: error.message,
        response: error.response || null
      });
    }
  });
}

function init() {
  el("baseUrl").value = state.baseUrl;
  bind("customerLogin", customerLogin);
  bind("operatorLogin", operatorLogin);
  bind("customerMe", customerMe);
  bind("requestPasswordOtp", requestPasswordOtp);
  bind("verifyPasswordOtp", verifyPasswordOtp);
  bind("resetPassword", resetPassword);
  bind("listPlaygrounds", listPlaygrounds);
  bind("customerWallet", customerWallet);
  bind("purchasePackage", purchasePackage);
  bind("generateQr", generateQr);
  bind("validateEntry", validateEntry);

  el("saveConfig").addEventListener("click", () => {
    state.baseUrl = el("baseUrl").value.trim().replace(/\/+$/, "");
    localStorage.setItem("lakipass.baseUrl", state.baseUrl);
    write("Config saved", { baseUrl: state.baseUrl });
  });
}

init();
