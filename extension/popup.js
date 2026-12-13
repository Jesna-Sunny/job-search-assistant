const DEFAULT_APP_URL = "http://localhost:3000";
const $ = (id) => document.getElementById(id);
let captured = null;

async function getAppUrl() {
  const { appUrl } = await chrome.storage.sync.get("appUrl");
  return appUrl || DEFAULT_APP_URL;
}

async function init() {
  $("app-url").value = await getAppUrl();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id || !/^https?:/.test(tab.url || "")) {
    $("status").textContent = "Open a job page first, then click the extension.";
    return;
  }
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractJobFromPage });
    captured = res && res.result;
  } catch (e) {
    $("status").textContent = "This page can't be read. Paste the job into the app instead.";
    return;
  }
  if (!captured || (!captured.title && !captured.description)) {
    $("status").textContent = "No job found on this page. Select the job description text and click again.";
    return;
  }
  $("p-title").textContent = captured.title || "—";
  $("p-company").textContent = captured.company || "—";
  $("p-location").textContent = captured.location || "—";
  const words = captured.description.split(/\s+/).filter(Boolean).length;
  $("p-desc").textContent = words ? `${words} words captured` : "Not found. Select the description text on the page and click again.";
  $("p-method").textContent = captured.method.length ? `Read from: ${captured.method.join(", ")}` : "";
  $("preview").hidden = false;
  $("status").hidden = true;
}

$("send").addEventListener("click", async () => {
  const appUrl = await getAppUrl();
  if (!isAllowedAppUrl(appUrl)) {
    $("status").hidden = false;
    $("status").textContent = "Set a valid app address below first.";
    return;
  }
  const { method, ...job } = captured;
  const url = new URL("/saved-jobs/new", appUrl);
  url.hash = "capture=" + encodeCapture({ v: 1, ...job });
  await chrome.tabs.create({ url: url.toString() });
  window.close();
});

$("settings").addEventListener("submit", async (e) => {
  e.preventDefault();
  const value = $("app-url").value.trim().replace(/\/+$/, "");
  if (!isAllowedAppUrl(value)) {
    $("app-url").setCustomValidity("Use https://, or http://localhost for local testing.");
    $("app-url").reportValidity();
    return;
  }
  $("app-url").setCustomValidity("");
  await chrome.storage.sync.set({ appUrl: value });
  $("status").hidden = false;
  $("status").textContent = "App address saved.";
});

init();
