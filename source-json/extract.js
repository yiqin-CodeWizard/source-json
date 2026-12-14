// Chrome serializes this function when reading a live tab. Keep its helpers local.
export function readSource(doc = document, url = location.href) {
  function clean(value) {
    return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  }

  const metadata = new Map();
  const englishNames = [];
  const otherNames = [];
  const localNames = [];
  // A Latin spelling alone cannot distinguish, for example, French from English.
  let localLanguage = "";
  if (doc.documentElement.lang) {
    try {
      const locale = new Intl.Locale(doc.documentElement.lang.replaceAll("_", "-")).maximize();
      if (locale.language !== "en" && locale.script === "Latn") localLanguage = locale.language;
    } catch {
      // Use each name's own language tag when the document language is malformed.
    }
  }
  for (const tag of doc.querySelectorAll("meta[content]")) {
    for (const key of ["property", "name", "itemprop"]) {
      const name = clean(tag.getAttribute(key)).toLowerCase();
      const value = clean(tag.content);
      if (name && value && !metadata.has(name)) metadata.set(name, value);
      if (["og:site_name", "application-name", "publisher", "dc.publisher", "citation_publisher"].includes(name)) {
        addName(value, tag.lang);
      }
    }
  }
  function meta(...names) {
    return names.map(name => metadata.get(name)).find(Boolean) || "";
  }

  // Follow article and publisher references in schema.org graphs.
  const nodes = [];
  function collect(value) {
    if (Array.isArray(value)) {
      value.forEach(collect);
    } else if (value && typeof value === "object") {
      nodes.push(value);
      collect(value["@graph"]);
      collect(value.mainEntity);
    }
  }
  for (const tag of doc.querySelectorAll('script[type="application/ld+json" i]')) {
    try {
      collect(JSON.parse(tag.textContent));
    } catch {
      // Some publishers include malformed JSON alongside usable blocks.
    }
  }
  function hasType(node, pattern) {
    return [node["@type"]].flat().some(type => pattern.test(type));
  }
  const site = nodes.find(node => hasType(node, /WebSite$/i));
  const article = nodes.find(node => hasType(node, /Article$|Posting$|Report$|PressRelease$/i))
    || nodes.find(node => node.headline)
    || nodes.find(node => hasType(node, /WebPage$/i)) || {};

  function addName(value, language = "") {
    if (Array.isArray(value)) {
      value.forEach(item => addName(item, language));
      return;
    }
    const name = clean(value?.["@value"] ?? value);
    const lang = value?.["@language"] || language || localLanguage;
    if (!name) return;
    if (/^en(?:$|[-_])/i.test(lang)) englishNames.push(name);
    else if (!lang) otherNames.push(name);
    else localNames.push(name);
  }
  function addOrganization(value) {
    for (const item of [value].flat()) {
      const ref = item?.["@id"];
      const entity = ref && nodes.find(node => node["@id"] === ref && node.name);
      addName(item?.name ?? item);
      addName(item?.alternateName);
      addName(entity?.name);
      addName(entity?.alternateName);
    }
  }
  addOrganization(site);
  addOrganization(article.publisher);
  addOrganization(site?.publisher);
  const publisherNames = [...new Set([...englishNames, ...otherNames])];
  const host = new URL(url).hostname.replace(/^www\./, "");

  function firstText(selector) {
    for (const element of doc.querySelectorAll(selector)) {
      if (element.closest("nav, aside, footer, .logo, .site-title, [hidden], [aria-hidden=true]")) continue;
      const text = clean(element.textContent);
      if (text && text.length <= 600) return text;
    }
    return "";
  }

  const names = [...publisherNames, ...localNames, host].map(name => name.toLowerCase());
  function headline(value) {
    let title = clean(value);
    // Only strip a prefix or suffix that matches a known site or publisher.
    const parts = title.split(/\s+[|–—-]\s+|\s*[|｜]\s*/);
    if (parts.length > 1 && names.includes(parts.at(-1).toLowerCase())) {
      title = title.slice(0, -parts.at(-1).length).replace(/[\s|｜–—-]+$/, "");
    }
    if (parts.length > 1 && names.includes(parts[0].toLowerCase())) {
      title = title.slice(parts[0].length).replace(/^[\s|｜–—-]+/, "");
    }
    return title;
  }

  const candidates = [
    article.headline, meta("headline", "citation_title"), meta("og:title"), meta("twitter:title"),
    firstText('[itemprop~="headline"]'), firstText("article h1"),
    firstText('.article-title, .article_title, .article-headline, .entry-title, .post-title, .headline, #articleTitle, #title_area, #activity-name, [data-testid="headline"]'),
    firstText("main h1, [role=main] h1"), article.name, meta("dc.title", "title"),
    firstText("h1"), firstText("[role=heading][aria-level='1']"), doc.title,
    firstText("article h2, main h2, article h3, main h3")
  ].map(headline).filter(Boolean);
  const titles = [...new Set(candidates)];
  const specific = titles.filter(title => !names.includes(title.toLowerCase()));

  // Retain the calendar month as written, even at a timezone boundary.
  function dateParts(value) {
    const text = clean(value);
    const numeric = text.match(/(?:^|\D)((?:19|20)\d{2})\s*[-./年년]\s*(1[0-2]|0?[1-9])(?!\d)/);
    if (numeric) return { year: Number(numeric[1]), month: Number(numeric[2]) };
    const year = text.match(/\b(?:19|20)\d{2}\b/);
    const month = text.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i);
    if (year && month) {
      const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
      return { year: Number(year[0]), month: months.indexOf(month[1].slice(0, 3).toLowerCase()) + 1 };
    }
    return null;
  }
  function findDate(...values) {
    return values.map(dateParts).find(Boolean) || null;
  }
  function elementDate(selector) {
    const element = doc.querySelector(selector);
    return findDate(element?.getAttribute("datetime"), element?.getAttribute("content"), element?.textContent);
  }

  const byline = firstText(".datetime, .article-date, .publish-date, .post-date, .published, .entry-date, article .date, main .date")
    || firstText(".date, .byline");
  const [original, revision] = byline.split(/(?:수정|更新|(?:last\s+)?(?:updated|modified)\b)/i);
  const published = findDate(article.datePublished, meta("article:published_time", "datepublished", "og:published_time",
    "pubdate", "publishdate", "publication_date", "citation_publication_date", "dc.date", "date"))
    || elementDate('[itemprop="datePublished"], time[pubdate], time.published')
    || dateParts(original)
    || elementDate(':is(article, main) time:not([itemprop="dateModified"], .updated)')
    || elementDate('time[datetime]:not([itemprop="dateModified"], .updated)');
  const updated = findDate(article.dateModified, meta("article:modified_time", "datemodified", "og:updated_time"))
    || elementDate('[itemprop="dateModified"], time.updated, .last-updated')
    || dateParts(revision);

  return { url, titles: specific.length ? specific : titles, publisherNames, published, updated };
}
