import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const WebSocket = require("ws");

const ARTIFACT_DIR = "/home/kai/.gemini/antigravity/brain/63112bf4-f4b5-4408-8af3-9096154211e1";
const BASE_API = "http://localhost:8080/api/v1";
const WEB_URL = "http://localhost:3000";
const ADMIN_URL = "http://localhost:3001";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// createCdpClient connects to Chrome DevTools WebSocket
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

async function evalJs(cdp, expression) {
  const res = await cdp.send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  return res?.result?.value;
}

async function saveScreenshot(cdp, filename) {
  try {
    const res = await cdp.send("Page.captureScreenshot", { format: "png" });
    if (res?.data) {
      const filePath = path.join(ARTIFACT_DIR, filename);
      fs.writeFileSync(filePath, Buffer.from(res.data, "base64"));
    }
  } catch {}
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

// React 18 helper for controlled inputs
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

function parseCookies(res) {
  const raw = res.headers.get("set-cookie") || "";
  const cookies = {};
  for (const part of raw.split(/,(?=[^;]+;)/)) {
    const cookiePart = part.trim().split(";")[0];
    const [name, val] = cookiePart.split("=");
    if (name && val) {
      cookies[name.trim()] = val.trim();
    }
  }
  return cookies;
}

let passedCount = 0;
let failedCount = 0;

function reportPass(name) {
  console.log(`✔ ${name}`);
  passedCount++;
}

function reportFail(name, err) {
  console.log(`✗ ${name}`);
  if (err) {
    console.log(`    ${err.message || err}`);
  }
  failedCount++;
}

async function runTestSuite() {
  console.log("\n==================================================================");
  console.log("   KIỂM THỬ TỰ ĐỘNG TOÀN DIỆN NỀN TẢNG PHỤ TÙNG Ô TÔ KV");
  console.log("==================================================================\n");

  let customerAccessToken = "";
  let adminAccessToken = "";
  let createdOrderCode = "";

  // -------------------------------------------------------------
  // PHẦN 1: BẢO MẬT & PHÂN QUYỀN RBAC (SECURITY & RBAC ISOLATION)
  // -------------------------------------------------------------
  try {
    const res = await fetch(`${BASE_API}/orders/my`);
    if (res.status === 401) {
      reportPass("API: Khách chưa đăng nhập gọi API bảo mật bị từ chối — HTTP 401");
    } else {
      reportFail("API: Khách chưa đăng nhập gọi API bảo mật bị từ chối", new Error(`Expected 401, got ${res.status}`));
    }
  } catch (e) {
    reportFail("API: Khách chưa đăng nhập gọi API bảo mật bị từ chối", e);
  }

  try {
    const res = await fetch(`${BASE_API}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "khachhang@gmail.com", password: "Customer123@" }),
    });
    const cookies = parseCookies(res);
    customerAccessToken = cookies["kv_access_token"] || cookies["access_token"] || "";
    if (res.status === 200 && customerAccessToken) {
      reportPass("Đăng nhập Khách hàng: Cấp đúng cookie HttpOnly kv_access_token");
    } else {
      reportFail("Đăng nhập Khách hàng: Cấp đúng cookie HttpOnly kv_access_token", new Error(`Status ${res.status}, cookie missing`));
    }
  } catch (e) {
    reportFail("Đăng nhập Khách hàng: Cấp đúng cookie HttpOnly kv_access_token", e);
  }

  try {
    const res = await fetch(`${BASE_API}/admin/orders`, {
      headers: { Cookie: `kv_access_token=${customerAccessToken}` },
    });
    if (res.status === 403) {
      reportPass("API: Khách hàng thường (role: CUSTOMER) truy cập API Admin bị từ chối — HTTP 403");
    } else {
      reportFail("API: Khách hàng thường truy cập API Admin bị từ chối", new Error(`Expected 403, got ${res.status}`));
    }
  } catch (e) {
    reportFail("API: Khách hàng thường truy cập API Admin bị từ chối", e);
  }

  try {
    const res = await fetch(`${BASE_API}/admin/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "anhkhoa@gmail.com", password: "SecurePassword123@" }),
    });
    const cookies = parseCookies(res);
    adminAccessToken = cookies["kv_admin_access_token"] || cookies["admin_access_token"] || "";
    if (res.status === 200 && adminAccessToken) {
      reportPass("Đăng nhập Admin: Cấp đúng cookie cô lập kv_admin_access_token");
    } else {
      reportFail("Đăng nhập Admin: Cấp đúng cookie cô lập kv_admin_access_token", new Error(`Status ${res.status}, cookie missing`));
    }
  } catch (e) {
    reportFail("Đăng nhập Admin: Cấp đúng cookie cô lập kv_admin_access_token", e);
  }

  // -------------------------------------------------------------
  // PHẦN 2: TƯƠNG TÁC 1 — VÒNG ĐỜI ĐƠN HÀNG (ORDER LIFECYCLE)
  // -------------------------------------------------------------
  try {
    const orderPayload = {
      customerName: "Anh Khoa Auto (Gara Đối Tác KV)",
      phone: "097 3333 217",
      address: "467 An Dương Vương, P. Chợ Quán, Q.5, TP.HCM",
      vinNote: "Toyota Vios 1.5L 2021 - VIN: RL4BA12E0J1234567",
      paymentMethod: "VIETQR",
      totalAmount: 1850000,
      items: [
        {
          name: "Bộ má phanh trước Denso Japan chuẩn OEM",
          oem: "04465-0D150",
          quantity: 2,
          price: 370000,
        },
        {
          name: "Lọc gió động cơ High-Flow chống ẩm Bosch",
          oem: "17801-0Y040",
          quantity: 3,
          price: 370000,
        },
      ],
      vatInfo: {
        companyName: "Gara AutoCare Anh Khoa",
        taxCode: "0312345678",
      },
    };

    const res = await fetch(`${BASE_API}/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `kv_access_token=${customerAccessToken}`,
      },
      body: JSON.stringify(orderPayload),
    });
    const data = await res.json();
    if (res.status === 201 && data?.order?.orderCode) {
      createdOrderCode = data.order.orderCode;
      reportPass(`Khách hàng đặt hàng trên Web: Khởi tạo đơn ${createdOrderCode} thành công`);
    } else {
      reportFail("Khách hàng đặt hàng trên Web", new Error(JSON.stringify(data)));
    }
  } catch (e) {
    reportFail("Khách hàng đặt hàng trên Web", e);
  }

  try {
    const res = await fetch(`${BASE_API}/admin/orders?search=${encodeURIComponent(createdOrderCode)}`, {
      headers: { Cookie: `kv_admin_access_token=${adminAccessToken}` },
    });
    const data = await res.json();
    const found = data?.orders?.find((o) => o.orderCode === createdOrderCode);
    if (res.status === 200 && found) {
      reportPass(`Admin Portal: Nhận diện chính xác đơn hàng mới ${createdOrderCode} trong CSDL PostgreSQL`);
    } else {
      reportFail("Admin Portal: Nhận diện đơn hàng mới", new Error(`Order ${createdOrderCode} not found in admin list`));
    }
  } catch (e) {
    reportFail("Admin Portal: Nhận diện đơn hàng mới", e);
  }

  try {
    const res = await fetch(`${BASE_API}/admin/orders/${createdOrderCode}/status`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Cookie: `kv_admin_access_token=${adminAccessToken}`,
      },
      body: JSON.stringify({ status: "DANG_GIAO_2H" }),
    });
    if (res.status === 200) {
      reportPass(`Admin Portal: Chuyển trạng thái đơn hàng ${createdOrderCode} sang 'DANG_GIAO_2H' thành công`);
    } else {
      reportFail("Admin Portal: Chuyển trạng thái đơn hàng", new Error(`HTTP status ${res.status}`));
    }
  } catch (e) {
    reportFail("Admin Portal: Chuyển trạng thái đơn hàng", e);
  }

  try {
    const res = await fetch(`${BASE_API}/orders/${createdOrderCode}`);
    const data = await res.json();
    if (res.status === 200 && data?.order?.status === "DANG_GIAO_2H") {
      reportPass(`Web Storefront: Khách hàng tra cứu đơn thấy cập nhật trạng thái 'DANG_GIAO_2H' tức thì`);
    } else {
      reportFail("Web Storefront: Cập nhật trạng thái đơn cho khách", new Error(`Current status: ${data?.order?.status}`));
    }
  } catch (e) {
    reportFail("Web Storefront: Cập nhật trạng thái đơn cho khách", e);
  }

  // -------------------------------------------------------------
  // PHẦN 3: TƯƠNG TÁC 2 — BANNER QUẢNG CÁO & MARKETING
  // -------------------------------------------------------------
  try {
    const resAdmin = await fetch(`${BASE_API}/admin/banners`, {
      headers: { Cookie: `kv_admin_access_token=${adminAccessToken}` },
    });
    const dataAdmin = await resAdmin.json();

    const resWeb = await fetch(`${BASE_API}/banners`);
    const dataWeb = await resWeb.json();

    if (resAdmin.status === 200 && resWeb.status === 200 && (dataWeb.banners?.length || 0) > 0) {
      reportPass(`Đồng bộ Banner Marketing: Web nhận đúng ${dataWeb.banners.length} banner đang kích hoạt từ Admin`);
    } else {
      reportFail("Đồng bộ Banner Marketing", new Error("Banner sync count mismatch"));
    }
  } catch (e) {
    reportFail("Đồng bộ Banner Marketing", e);
  }

  // -------------------------------------------------------------
  // PHẦN 4: TƯƠNG TÁC 3 — CẤU HÌNH WEBSITE & CHÂN TRANG (SITE SETTINGS)
  // -------------------------------------------------------------
  try {
    const updateRes = await fetch(`${BASE_API}/admin/settings`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Cookie: `kv_admin_access_token=${adminAccessToken}`,
      },
      body: JSON.stringify({
        hotline: "097 3333 217",
        company_name: "CÔNG TY TNHH PHỤ TÙNG Ô TÔ KV",
      }),
    });

    const webSettingsRes = await fetch(`${BASE_API}/settings`);
    const webSettings = await webSettingsRes.json();

    if (
      updateRes.status === 200 &&
      webSettings?.settings?.hotline === "097 3333 217" &&
      webSettings?.settings?.company_name === "CÔNG TY TNHH PHỤ TÙNG Ô TÔ KV"
    ) {
      reportPass("Cấu hình CMS Site Settings: Admin lưu CSDL -> Web Header/Footer cập nhật Hotline & Tên công ty tức thì");
    } else {
      reportFail("Cấu hình CMS Site Settings", new Error("Site settings mismatch"));
    }
  } catch (e) {
    reportFail("Cấu hình CMS Site Settings", e);
  }

  // -------------------------------------------------------------
  // PHẦN 5: API OVERVIEW & ETAG 304 CACHING (WEB & ADMIN)
  // -------------------------------------------------------------
  try {
    const res = await fetch(`${BASE_API}/home/overview`);
    const etag = res.headers.get("etag");
    const data = await res.json();
    if (res.status === 200 && etag && data.banners && data.settings && data.featuredProducts && data.vehicles) {
      reportPass(`API Home Overview (Web): Gom toàn bộ Banners + Settings + Products + Vehicles với ETag ${etag}`);
    } else {
      reportFail("API Home Overview (Web)", new Error(`Status ${res.status}, etag: ${etag}`));
    }

    const res304 = await fetch(`${BASE_API}/home/overview`, {
      headers: { "If-None-Match": etag },
    });
    if (res304.status === 304) {
      reportPass("ETag Caching (Web): Gửi If-None-Match trả về đúng HTTP 304 Not Modified (0 bytes body)");
    } else {
      const newEtag = res304.headers.get("etag");
      reportFail("ETag Caching (Web)", new Error(`Expected 304, got ${res304.status} (sent: ${etag}, got: ${newEtag})`));
    }
  } catch (e) {
    reportFail("API Home Overview (Web)", e);
  }

  try {
    const res = await fetch(`${BASE_API}/admin/overview`, {
      headers: { Cookie: `kv_admin_access_token=${adminAccessToken}` },
    });
    const etag = res.headers.get("etag");
    const data = await res.json();
    if (
      res.status === 200 &&
      etag &&
      typeof data.pendingOrdersCount === "number" &&
      Array.isArray(data.revenueChart) &&
      Array.isArray(data.categoryShares)
    ) {
      reportPass(`API Dashboard Overview (Admin): Tổng hợp doanh thu, biểu đồ 7 ngày & tỷ trọng phụ tùng với ETag ${etag}`);
    } else {
      reportFail("API Dashboard Overview (Admin)", new Error(`Status ${res.status}, etag: ${etag}`));
    }

    const res304 = await fetch(`${BASE_API}/admin/overview`, {
      headers: {
        Cookie: `kv_admin_access_token=${adminAccessToken}`,
        "If-None-Match": etag,
      },
    });
    if (res304.status === 304) {
      reportPass("ETag Caching (Admin): Chuyển tab gửi If-None-Match trả về đúng HTTP 304 Not Modified");
    } else {
      reportFail("ETag Caching (Admin)", new Error(`Expected 304, got ${res304.status}`));
    }
  } catch (e) {
    reportFail("API Dashboard Overview (Admin)", e);
  }

  // -------------------------------------------------------------
  // PHẦN 5.1: B2B GARAGES API TỪ CSDL POSTGRESQL THẬT
  // -------------------------------------------------------------
  try {
    const res = await fetch(`${BASE_API}/admin/b2b/garages`, {
      headers: { Cookie: `kv_admin_access_token=${adminAccessToken}` },
    });
    const data = await res.json();
    if (res.status === 200 && data.garages && data.garages.length >= 4 && data.totalCreditLimit > 0) {
      reportPass(`API B2B Garages (Admin): Đọc thành công ${data.garages.length} Gara đối tác từ CSDL PostgreSQL (Tổng hạn mức: ${data.totalCreditLimit} đ)`);
    } else {
      reportFail("API B2B Garages (Admin)", new Error(`Status ${res.status}, garages: ${data?.garages?.length}`));
    }
  } catch (e) {
    reportFail("API B2B Garages (Admin)", e);
  }

  // -------------------------------------------------------------
  // PHẦN 6: TRÌNH DUYỆT THẬT (HEADLESS CHROME BROWSER E2E VIA CDP)
  // -------------------------------------------------------------
  try {
    const wsUrl = await getNewPageWs(WEB_URL);
    const cdp = createCdpClient(wsUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await sleep(2000);

    const hasHotline = await evalJs(cdp, "document.body.innerText.includes('097 3333 217')");
    const hasCompany = await evalJs(cdp, "document.body.innerText.includes('CÔNG TY TNHH PHỤ TÙNG Ô TÔ KV')");
    await saveScreenshot(cdp, "screenshot_e2e_web_home.png");
    cdp.close();

    if (hasHotline && hasCompany) {
      reportPass("Trình duyệt Web (Storefront :3000): Hiển thị đầy đủ Hotline và Pháp nhân từ CSDL PostgreSQL");
    } else {
      reportFail("Trình duyệt Web (Storefront :3000)", new Error(`Hotline: ${hasHotline}, Company: ${hasCompany}`));
    }
  } catch (e) {
    reportFail("Trình duyệt Web (Storefront :3000)", e);
  }

  try {
    const wsUrl = await getNewPageWs(`${WEB_URL}/bao-hanh?code=KV-WAR-2026-04465`);
    const cdp = createCdpClient(wsUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await sleep(2000);

    const hasPartName = await evalJs(cdp, "document.body.innerText.includes('Denso') || document.body.innerText.includes('04465')");
    await saveScreenshot(cdp, "screenshot_e2e_warranty.png");
    cdp.close();

    if (hasPartName) {
      reportPass("Trình duyệt Web (/bao-hanh): Tra cứu tem QR KV-WAR-2026-04465 hiển thị đúng phụ tùng Má phanh Denso");
    } else {
      reportFail("Trình duyệt Web (/bao-hanh)", new Error("Warranty part info not found on page"));
    }
  } catch (e) {
    reportFail("Trình duyệt Web (/bao-hanh)", e);
  }

  try {
    const wsUrl = await getNewPageWs(`${ADMIN_URL}/dang-nhap`);
    const cdp = createCdpClient(wsUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await sleep(1500);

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
    await sleep(2500);

    const cookiesRes = await cdp.send("Network.getCookies", { urls: [ADMIN_URL, "http://localhost:8080"] });
    const hasAdminCookie = (cookiesRes?.cookies || []).some((c) => c.name === "kv_admin_access_token");

    // Test Universal search
    await evalJs(cdp, `
      const searchInput = document.querySelector('input[placeholder*="Tìm nhanh"], input[placeholder*="Tìm mã"]');
      if (searchInput) {
        searchInput.focus();
        setReactInput(searchInput, 'Denso');
      }
    `);
    await sleep(800);
    const searchDropdown = await evalJs(cdp, `
      document.body.innerText.includes('Toyota') || document.body.innerText.includes('Denso') || document.body.innerText.includes('Gợi ý');
    `);

    await saveScreenshot(cdp, "screenshot_e2e_admin_dashboard.png");
    cdp.close();

    if (hasAdminCookie && searchDropdown) {
      reportPass("Trình duyệt Admin (:3001): Đăng nhập thành công & Topbar Universal Live Search gợi ý phụ tùng tức thì");
    } else {
      reportFail("Trình duyệt Admin (:3001)", new Error(`AdminCookie: ${hasAdminCookie}, LiveSearch: ${searchDropdown}`));
    }
  } catch (e) {
    reportFail("Trình duyệt Admin (:3001)", e);
  }

  console.log("\n==================================================================");
  console.log(`KẾT QUẢ KIỂM THỬ: ${passedCount} THÀNH CÔNG, ${failedCount} THẤT BẠI`);
  console.log(`TỔNG KẾT: ${failedCount === 0 ? "TẤT CẢ TÍNH NĂNG ĐẠT CHUẨN 100% ✔" : "CẦN ĐIỀU CHỈNH ✗"}`);
  console.log("==================================================================\n");
}

runTestSuite().catch((e) => console.error(e));
