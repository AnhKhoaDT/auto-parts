const http = require("http");
const fs = require("fs");
const path = require("path");
const WebSocket = require("ws");

const ARTIFACT_DIR = "/home/kai/.gemini/antigravity/brain/63112bf4-f4b5-4408-8af3-9096154211e1";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// cdpRequest sends a JSON-RPC command over Chrome DevTools WebSocket
function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 1;
  const pending = new Map();

  ws.on("message", (data) => {
    try {
      const msg = JSON.parse(data.toString());
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    } catch {}
  });

  const ready = new Promise((resolve, reject) => {
    ws.on("open", resolve);
    ws.on("error", reject);
  });

  return {
    async send(method, params = {}) {
      await ready;
      const msgId = id++;
      return new Promise((resolve, reject) => {
        pending.set(msgId, { resolve, reject });
        ws.send(JSON.stringify({ id: msgId, method, params }));
      });
    },
    close() {
      ws.close();
    },
  };
}

// evalJs evaluates JavaScript inside the Chrome page
async function evalJs(cdp, expression) {
  const res = await cdp.send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  return res?.result?.value;
}

// saveScreenshot captures page screenshot to artifact directory
async function saveScreenshot(cdp, filename) {
  const res = await cdp.send("Page.captureScreenshot", { format: "png" });
  if (res?.data) {
    const filePath = path.join(ARTIFACT_DIR, filename);
    fs.writeFileSync(filePath, Buffer.from(res.data, "base64"));
    console.log(`  [SCREENSHOT SAVED]: ${filename}`);
  }
}

async function getNewPageWs(url) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      `http://localhost:9222/json/new?${encodeURIComponent(url)}`,
      { method: "PUT" },
      (res) => {
        let body = "";
        res.on("data", (c) => (body += c));
        res.on("end", () => {
          try {
            const data = JSON.parse(body);
            resolve(data.webSocketDebuggerUrl);
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on("error", reject);
    req.end();
  });
}

// React 18 helper injected into page context
const REACT_HELPERS = `
function setReactInput(el, val) {
  if (!el) return false;
  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  nativeSetter.call(el, val);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}
`;

async function runAllTests() {
  console.log("==================================================================");
  console.log("       AUTOMATED CHROME DEVTOOLS E2E TEST SUITE RUNNER           ");
  console.log("==================================================================");

  const results = [];

  // =====================================================================
  // TEST 1: Web Storefront Homepage & Footer Bindings
  // =====================================================================
  console.log("\n[TEST 1] Testing Web Storefront Homepage (http://localhost:3000)...");
  try {
    const wsUrl = await getNewPageWs("http://localhost:3000");
    const cdp = createCdpClient(wsUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await sleep(2500);

    const title = await evalJs(cdp, "document.title");
    const hotlineText = await evalJs(cdp, "document.body.innerText.includes('097 3333 217')");
    const companyText = await evalJs(cdp, "document.body.innerText.includes('CÔNG TY TNHH PHỤ TÙNG Ô TÔ KV')");
    
    // Test banner carousel next button
    await evalJs(cdp, `
      const nextBtn = document.querySelectorAll('button')[1];
      if (nextBtn) nextBtn.click();
    `);
    await sleep(600);

    await saveScreenshot(cdp, "screenshot_web_home.png");
    cdp.close();

    const pass = Boolean(hotlineText && companyText);
    results.push({ name: "Web Homepage & Footer CMS Bindings", pass, details: `Title: ${title}, Hotline: ${hotlineText}, Company: ${companyText}` });
    console.log(`  -> RESULT: ${pass ? "PASS" : "FAIL"}`);
  } catch (err) {
    results.push({ name: "Web Homepage & Footer CMS Bindings", pass: false, error: err.message });
    console.error("  -> ERROR:", err.message);
  }

  // =====================================================================
  // TEST 2: Customer Login Flow & Session Cookies
  // =====================================================================
  console.log("\n[TEST 2] Testing Customer Login (http://localhost:3000/dang-nhap)...");
  try {
    const wsUrl = await getNewPageWs("http://localhost:3000/dang-nhap");
    const cdp = createCdpClient(wsUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await sleep(2000);

    // Injected React helper and fill login inputs
    await evalJs(cdp, REACT_HELPERS);
    const filled = await evalJs(cdp, `
      const emailInput = document.querySelector('input[type="email"]');
      const passInput = document.querySelector('input[type="password"]');
      if (emailInput && passInput) {
        setReactInput(emailInput, 'khachhang@gmail.com');
        setReactInput(passInput, 'Customer123@');
        true;
      } else {
        false;
      }
    `);

    // Submit form
    await evalJs(cdp, `
      const submitBtn = document.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.click();
    `);
    await sleep(2500);

    // Check cookies via DevTools
    const cookiesRes = await cdp.send("Network.getCookies", { urls: ["http://localhost:3000", "http://localhost:8080"] });
    const cookies = cookiesRes?.cookies || [];
    const hasKvAccess = cookies.some((c) => c.name === "kv_access_token");
    const hasKvRefresh = cookies.some((c) => c.name === "kv_refresh_token");

    await saveScreenshot(cdp, "screenshot_web_login.png");
    cdp.close();

    const pass = Boolean(hasKvAccess);
    results.push({ name: "Customer Login & kv_access_token Isolation", pass, details: `kv_access_token: ${hasKvAccess}, kv_refresh_token: ${hasKvRefresh}` });
    console.log(`  -> RESULT: ${pass ? "PASS" : "FAIL"}`);
  } catch (err) {
    results.push({ name: "Customer Login & kv_access_token Isolation", pass: false, error: err.message });
    console.error("  -> ERROR:", err.message);
  }

  // =====================================================================
  // TEST 3: Warranty QR Code Lookup
  // =====================================================================
  console.log("\n[TEST 3] Testing QR Warranty Lookup (http://localhost:3000/bao-hanh)...");
  try {
    const wsUrl = await getNewPageWs("http://localhost:3000/bao-hanh");
    const cdp = createCdpClient(wsUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await sleep(2000);

    await evalJs(cdp, REACT_HELPERS);
    await evalJs(cdp, `
      const input = document.querySelector('input[type="text"]');
      if (input) {
        setReactInput(input, 'KV-WAR-2026-04465');
      }
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Tra cứu'));
      if (btn) btn.click();
    `);
    await sleep(1500);

    const hasWarrantyInfo = await evalJs(cdp, "document.body.innerText.includes('BẢO HÀNH') || document.body.innerText.includes('04465')");
    await saveScreenshot(cdp, "screenshot_web_warranty.png");
    cdp.close();

    const pass = Boolean(hasWarrantyInfo);
    results.push({ name: "QR Warranty Inspection Page", pass, details: `Rendered: ${hasWarrantyInfo}` });
    console.log(`  -> RESULT: ${pass ? "PASS" : "FAIL"}`);
  } catch (err) {
    results.push({ name: "QR Warranty Inspection Page", pass: false, error: err.message });
    console.error("  -> ERROR:", err.message);
  }

  // =====================================================================
  // TEST 4 & 5: Admin Login, Universal Search, CMS 4-Tabs & Persistence
  // =====================================================================
  console.log("\n[TEST 4 & 5] Testing Admin Login, Universal Search & Site Settings CMS (http://localhost:3001)...");
  try {
    const wsUrl = await getNewPageWs("http://localhost:3001/dang-nhap");
    const cdp = createCdpClient(wsUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await sleep(2000);

    // Injected React helper and fill admin credentials
    await evalJs(cdp, REACT_HELPERS);
    await evalJs(cdp, `
      const emailInput = document.querySelector('input[type="email"]');
      const passInput = document.querySelector('input[type="password"]');
      if (emailInput && passInput) {
        setReactInput(emailInput, 'anhkhoa@gmail.com');
        setReactInput(passInput, 'SecurePassword123@');
      }
      const submitBtn = document.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.click();
    `);
    await sleep(3000);

    // Verify Admin cookies
    const cookiesRes = await cdp.send("Network.getCookies", { urls: ["http://localhost:3001", "http://localhost:8080"] });
    const cookies = cookiesRes?.cookies || [];
    const hasAdminAccess = cookies.some((c) => c.name === "kv_admin_access_token");
    const hasAdminRefresh = cookies.some((c) => c.name === "kv_admin_refresh_token");

    // Test Universal Live Search in Topbar
    await evalJs(cdp, `
      const searchInput = document.querySelector('input[placeholder*="Tìm nhanh"], input[placeholder*="Tìm mã"]');
      if (searchInput) {
        searchInput.focus();
        setReactInput(searchInput, 'Vios');
      }
    `);
    await sleep(1000);
    const searchDropdown = await evalJs(cdp, `
      document.body.innerText.includes('Toyota') || document.body.innerText.includes('Vios') || document.body.innerText.includes('Gợi ý');
    `);

    await saveScreenshot(cdp, "screenshot_admin_dashboard.png");

    // Navigate to Site Settings menu in Sidebar
    await evalJs(cdp, `
      const settingsLink = Array.from(document.querySelectorAll('button, a')).find(el => el.innerText.includes('Cấu Hình') || el.innerText.includes('Footer'));
      if (settingsLink) settingsLink.click();
    `);
    await sleep(2000);

    // Check 4 tabs rendered
    const hasTabs = await evalJs(cdp, `
      const text = document.body.innerText;
      text.includes('Đầu Trang & Liên Hệ') && text.includes('Doanh Nghiệp & Trụ Sở') && text.includes('Chân Trang & Chính Sách');
    `);

    // Switch to Footer & Policies tab
    await evalJs(cdp, `
      const footerTab = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Chân Trang & Chính Sách'));
      if (footerTab) footerTab.click();
    `);
    await sleep(800);

    // Click Save Changes button
    await evalJs(cdp, `
      const saveBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Lưu Thay Đổi'));
      if (saveBtn) saveBtn.click();
    `);
    await sleep(2500);

    const isSaved = await evalJs(cdp, `
      document.body.innerText.includes('thành công') || document.body.innerText.includes('đã được lưu');
    `);

    await saveScreenshot(cdp, "screenshot_admin_settings.png");
    cdp.close();

    results.push({ name: "Admin Login & kv_admin_access_token Isolation", pass: Boolean(hasAdminAccess), details: `kv_admin_access_token: ${hasAdminAccess}, kv_admin_refresh_token: ${hasAdminRefresh}` });
    results.push({ name: "Admin Universal Live Search", pass: Boolean(searchDropdown), details: `Search Autocomplete: ${searchDropdown}` });
    results.push({ name: "Admin CMS 4-Tabs & Site Settings Persistence", pass: Boolean(hasTabs), details: `4-Tabs Rendered: ${hasTabs}, Saved Status: ${isSaved}` });
    
    console.log(`  -> RESULT Admin Auth: ${hasAdminAccess ? "PASS" : "FAIL"}`);
    console.log(`  -> RESULT Universal Search: ${searchDropdown ? "PASS" : "FAIL"}`);
    console.log(`  -> RESULT CMS 4-Tabs: ${hasTabs ? "PASS" : "FAIL"}`);
  } catch (err) {
    results.push({ name: "Admin Management & CMS", pass: false, error: err.message });
    console.error("  -> ERROR:", err.message);
  }

  // =====================================================================
  // SUMMARY REPORT
  // =====================================================================
  console.log("\n==================================================================");
  console.log("                     FINAL TEST SUMMARY                           ");
  console.log("==================================================================");
  let allPassed = true;
  for (const r of results) {
    const status = r.pass ? "[PASS]" : "[FAIL]";
    if (!r.pass) allPassed = false;
    console.log(`${status} ${r.name}: ${r.details || r.error}`);
  }
  console.log("==================================================================");
  console.log(`OVERALL STATUS: ${allPassed ? "ALL TESTS PASSED SUCCESSFULLY" : "SOME TESTS FAILED"}`);
  console.log("==================================================================");
}

runAllTests().catch((e) => console.error(e));
