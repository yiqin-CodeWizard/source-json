import { readSource } from "./extract.js";
import { englishPublisher, publisherKey, validPublisher } from "./publisher.js";

const byId = id => document.getElementById(id);
const urlInput = byId("url");
const record = byId("record");
const fields = record.querySelector("fieldset");
const alternatives = byId("alternatives");
const copy = byId("copy");
const publisher = byId("publisher");
const monthNames = new Intl.DateTimeFormat("en", { month: "long" });
for (let month = 1; month <= 12; month++) {
  byId("month").add(new Option(monthNames.format(new Date(2020, month - 1, 1)), month));
}

let request;
let source;
let feedbackTimer;

function status(message, warning = false) {
  byId("status").textContent = message;
  byId("status").classList.toggle("warning", warning);
}

function reset() {
  request?.abort();
  request = new AbortController();
  source = null;
  record.reset();
  fields.disabled = true;
  alternatives.hidden = true;
  byId("dates").hidden = true;
  byId("sourceId").setCustomValidity("");
  publisher.setCustomValidity("");
  byId("publisherHint").hidden = true;
  copy.textContent = "Copy JSON";
  status("");
  return request.signal;
}

function webUrl(text) {
  try {
    const url = new URL(text.trim());
    if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return url;
  } catch {
    return null;
  }
  return null;
}

function cleanSourceUrl(url) {
  // Keep the original encoding and order of parameters used by the site.
  const hash = url.indexOf("#");
  let address = hash < 0 ? url : url.slice(0, hash);
  let fragment = hash < 0 ? "" : url.slice(hash);
  const query = address.indexOf("?");
  if (query >= 0) {
    const params = address.slice(query + 1).split("&");
    const kept = params.filter(param => {
      const [key] = new URLSearchParams(param).keys();
      return !/^(utm_source|utm_souce)$/i.test(key);
    });
    if (kept.length !== params.length) {
      const search = kept.join("&");
      address = address.slice(0, query) + (search ? "?" + search : "");
    }
  }

  const marker = fragment.indexOf(":~:");
  if (marker >= 0) {
    const directives = fragment.slice(marker + 3).split("&");
    const kept = directives.filter(part => !/^text=/i.test(part));
    if (kept.length !== directives.length) {
      const rest = kept.join("&");
      fragment = fragment.slice(0, marker) + (rest ? ":~:" + rest : "");
      if (fragment === "#") fragment = "";
    }
  }
  return address + fragment;
}

function updatePreview() {
  clearTimeout(feedbackTimer);
  copy.textContent = "Copy JSON";
  const id = byId("sourceId");
  const name = publisher.value.trim();
  publisher.setCustomValidity(validPublisher(name) ? "" : "Enter the publisher’s English name.");
  byId("publisherHint").hidden = Boolean(name && name === source.publisher);
  id.setCustomValidity(Number.isSafeInteger(Number(id.value)) ? "" : "Enter a whole number within the safe integer range.");
  const publicationMonth = Number(byId("month").value) || null;
  const publicationYear = Number(byId("year").value) || null;
  for (const key of ["published", "updated"]) {
    const date = source[key];
    const selected = date?.month === publicationMonth && date?.year === publicationYear;
    byId(key).setAttribute("aria-pressed", String(selected));
  }
  byId("preview").value = record.checkValidity() ? JSON.stringify({
    fileId: null,
    fileUrl: null,
    id: id.value ? Number(id.value) : null,
    language: null,
    order: 0,
    publicationMonth,
    publicationYear,
    publisher: name,
    title: byId("title").value.trim() || null,
    url: source.url
  }) : "";
}

function selectDate(date) {
  byId("month").value = date?.month || "";
  byId("year").value = date?.year || "";
  updatePreview();
}

function showSource(data, warning) {
  const url = cleanSourceUrl(data.url);
  source = { ...data, url, publisher: englishPublisher(url, data.publisherNames) };
  if (urlInput.value !== url) {
    urlInput.value = url;
    if (document.activeElement === urlInput) urlInput.select();
  }
  fields.disabled = false;
  publisher.value = source.publisher;
  byId("title").value = data.titles[0] || "";
  alternatives.replaceChildren(new Option("Other titles", ""));
  for (const title of data.titles) alternatives.add(new Option(title, title));
  alternatives.hidden = data.titles.length < 2;

  const { published, updated } = data;
  const date = updated || published;
  const different = published && updated && (published.year !== updated.year || published.month !== updated.month);
  byId("dates").hidden = !different;
  if (different) {
    for (const key of ["published", "updated"]) {
      const { month, year } = data[key];
      const label = key === "updated" ? "Updated" : "Published";
      byId(key).textContent = label + " " + byId("month").options[month].text.slice(0, 3) + " " + year;
    }
  }
  selectDate(date);
  if (warning) status(warning, true);
  else if (!data.titles.length) status("No headline found. Enter one or open the page and use its tab.", true);
  else if (!date) status("No date found. Blank fields copy as null.");
  else if (!published) status("Only an update date was found.");
  else status("");
}

function manual(url, message) {
  showSource({ url, titles: [] }, message);
}

async function currentTab() {
  const signal = reset();
  urlInput.value = "";
  status("Reading current tab…");
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (signal.aborted) return;
  if (!webUrl(tab?.url)) {
    status("Paste an article URL to get started.");
    return;
  }
  urlInput.value = tab.url;
  urlInput.select();
  try {
    const [frame] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readSource });
    if (signal.aborted) return;
    if (!webUrl(frame?.result?.url)) throw new Error("Page unavailable");
    showSource(frame.result);
  } catch {
    if (!signal.aborted) manual(tab.url, "Chrome couldn’t read this tab. Try Extract or fill in the fields.");
  }
}

async function extract() {
  const signal = reset();
  const url = webUrl(urlInput.value);
  if (!url) {
    status("Enter an HTTP or HTTPS link without login credentials.", true);
    return;
  }
  const original = urlInput.value.trim();
  status("Reading article…");
  try {
    const response = await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)])
    });
    const type = response.headers.get("Content-Type") || "";
    if (!response.ok || (type && !/text\/html|application\/xhtml\+xml/i.test(type))) {
      await response.body?.cancel();
      throw new Error("No article HTML");
    }
    const buffer = await response.arrayBuffer();
    if (signal.aborted) return;
    const head = new TextDecoder().decode(buffer.slice(0, 4096));
    const charset = /charset\s*=\s*["']?([\w.-]+)/i;
    const encoding = type.match(charset)?.[1] || head.match(charset)?.[1] || "utf-8";
    let decoder;
    try {
      decoder = new TextDecoder(encoding);
    } catch {
      decoder = new TextDecoder();
    }
    const html = decoder.decode(buffer);
    const doc = new DOMParser().parseFromString(html, "text/html");
    showSource(readSource(doc, original));
  } catch {
    if (!signal.aborted) manual(original, "Couldn’t read this link. Open it and use its tab, or enter details here.");
  }
}

byId("current").addEventListener("click", currentTab);
byId("lookup").addEventListener("submit", event => {
  event.preventDefault();
  extract();
});
urlInput.addEventListener("input", event => {
  if (event.inputType === "insertFromPaste") extract();
  else reset();
});
alternatives.addEventListener("change", () => {
  if (alternatives.value) byId("title").value = alternatives.value;
  alternatives.selectedIndex = 0;
  updatePreview();
});
for (const key of ["published", "updated"]) {
  byId(key).addEventListener("click", () => selectDate(source[key]));
}
record.addEventListener("input", updatePreview);
record.addEventListener("submit", async event => {
  event.preventDefault();
  const json = byId("preview").value;
  if (!source || !json) return;
  const name = publisher.value.trim();
  if (name !== source.publisher) {
    localStorage.setItem(publisherKey(source.url), name);
    source.publisher = name;
    byId("publisherHint").hidden = true;
  }
  try {
    await navigator.clipboard.writeText(json);
    if (byId("preview").value !== json) return;
    copy.textContent = "Copied!";
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => { copy.textContent = "Copy JSON"; }, 1800);
  } catch {
    record.querySelector("details").open = true;
    byId("preview").select();
    status("Copy the selected JSON with ⌘C or Ctrl+C.", true);
  }
});

urlInput.focus();
currentTab();
