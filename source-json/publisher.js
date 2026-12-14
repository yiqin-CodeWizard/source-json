// Use the English publication names from the source records across mobile and desktop sites.
const publications = {
  "36kr.com": "36Kr",
  "arbormed.com": "ArborMed",
  "biospectator.com": "Biospectator",
  "biotimes.co.kr": "Biotimes",
  "bjnews.com.cn": "BJ News",
  "cninfo.com.cn": "Cninfo",
  "cs.com.cn": "China Securities Journal",
  "csrc.gov.cn": "China Securities Regulatory Commission",
  "dapharm.com": "Dong-A Pharmaceutical",
  "dart.fss.or.kr": "Financial Supervisory Service",
  "dealsite.co.kr": "DealSite",
  "eastmoney.com": "Eastmoney",
  "edaily.co.kr": "Edaily",
  "eugenefn.com": "Eugene Investment & Securities",
  "finance-scope.com": "Finance Scope",
  "foodsafetykorea.go.kr": "Ministry of Food and Drug Safety",
  "gasgoo.com": "Gasgoo",
  "github.com": "GitHub",
  "hankyung.com": "Hankyung",
  "hkexnews.hk": "HKEX",
  "jiemian.com": "Jiemian",
  "jobkorea.co.kr": "JobKorea",
  "koreabizdaily.com": "The Korea Biz Daily",
  "linkedin.com": "LinkedIn",
  "mss.go.kr": "Ministry of SMEs and Startups",
  "pharmnews.com": "PharmNews",
  "saramin.co.kr": "Saramin",
  "sina.com.cn": "Sina",
  "sohu.com": "Sohu",
  "stcn.com": "STCN",
  "thebell.co.kr": "the bell",
  "tidenews.com.cn": "Tidenews",
  "tmtpost.com": "TMTPost"
};

export function validPublisher(name) {
  // Permit international brand spellings, including accented Latin letters.
  return /\p{Script=Latin}/u.test(name) && !/[^\p{Script=Latin}\p{M}\p{N}\p{P}\p{S} ]/u.test(name)
    && !/^(?:https?:\/\/|www\.)/i.test(name);
}

export function publisherKey(url) {
  return "publisher:" + new URL(url).hostname.replace(/^www\./, "");
}

export function englishPublisher(url, names = []) {
  const saved = localStorage.getItem(publisherKey(url));
  if (saved && validPublisher(saved)) return saved;
  const host = new URL(url).hostname;
  for (const [domain, name] of Object.entries(publications)) {
    if (host === domain || host.endsWith("." + domain)) return name;
  }
  const brand = names.find(validPublisher);
  if (brand) return brand;
  // Some sites put the English edition in parentheses beside their local name.
  for (const name of names) {
    const parts = name.split(/[()（）|｜]/).map(part => part.trim());
    const english = parts.find(validPublisher);
    if (english) return english;
  }
  return "";
}
