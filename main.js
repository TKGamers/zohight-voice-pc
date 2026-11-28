// ZoHight Voice (Windows) - ห่อหน้าเว็บเสียงเป็นแอปคอม
// ข้อดีเทียบกับเปิดในเบราว์เซอร์: ไมค์ไม่ถูกหยุดตอนย่อหน้าต่าง/สลับไปเล่นเกม, อนุญาตไมค์อัตโนมัติ,
// ใช้ DNS แบบเข้ารหัส (DoH) กันปัญหาเปิดเว็บไม่ติดจาก DNS ของเครือข่าย, มีหน้า error บอกสาเหตุ
const { app, BrowserWindow, session, shell, powerSaveBlocker, Menu } = require("electron");
const path = require("path");
const fs = require("fs");

let cfg = { serverUrl: "https://mc-voice-1.onrender.com" };
try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(path.join(__dirname, "app-config.json"), "utf8")) }; } catch {}
const SERVER = cfg.serverUrl.replace(/\/+$/, "");
const HOST = new URL(SERVER).host;

// ไม่ให้ Chromium ลดความสำคัญของแอปตอนอยู่เบื้องหลัง (ไม่งั้นไมค์/เสียงจะสะดุดตอนสลับไปเล่น Minecraft)
app.commandLine.appendSwitch("disable-renderer-backgrounding");
app.commandLine.appendSwitch("disable-background-timer-throttling");
app.commandLine.appendSwitch("disable-backgrounding-occluded-windows");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null;

function loadApp() {
  if (!win) return;
  win.loadURL(SERVER + "/").catch(() => {});
}

function createWindow() {
  win = new BrowserWindow({
    width: 460, height: 760, minWidth: 360, minHeight: 560,
    title: "ZoHight Voice", backgroundColor: "#0b0d1a", autoHideMenuBar: true,
    webPreferences: { backgroundThrottling: false, contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  Menu.setApplicationMenu(null);

  win.webContents.on("did-fail-load", (_e, code, desc, url, isMain) => {
    if (!isMain || code === -3) return; // -3 = ยกเลิกเอง
    const q = new URLSearchParams({ code: String(code), desc, url, server: SERVER });
    win.loadFile(path.join(__dirname, "offline.html"), { search: q.toString() });
  });
  // ลิงก์ภายนอกเปิดในเบราว์เซอร์ปกติ
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => {
    if (url.startsWith("file:")) return;
    if (new URL(url).host !== HOST) { e.preventDefault(); shell.openExternal(url); }
  });
  loadApp();
  win.on("closed", () => { win = null; });
}

app.whenReady().then(() => {
  // DNS แบบเข้ารหัส: แก้เคสเครือข่าย/ISP บางที่เปิด onrender.com ไม่ได้
  try {
    app.configureHostResolver({
      secureDnsMode: "automatic",
      secureDnsServers: ["https://cloudflare-dns.com/dns-query", "https://dns.google/dns-query"]
    });
  } catch {}

  // อนุญาตไมค์ให้หน้าเว็บของเซิร์ฟเวอร์เราเท่านั้น
  const okOrigin = (u) => { try { return new URL(u).host === HOST; } catch { return false; } };
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb, details) => {
    const allow = (permission === "media" || permission === "audioCapture") && okOrigin(details.requestingUrl || wc.getURL());
    cb(allow);
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission, origin) =>
    (permission === "media" || permission === "audioCapture") && okOrigin(origin || (wc && wc.getURL())));

  powerSaveBlocker.start("prevent-app-suspension");
  createWindow();
  app.on("activate", () => { if (!win) createWindow(); });
});

app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on("window-all-closed", () => app.quit());
