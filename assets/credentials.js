/* Public credential snapshot; refreshed by GitHub Actions once per day. */
(() => {
  "use strict";
  const views = [...document.querySelectorAll("[data-credential-view]")];
  if (!views.length) return;
  const url = "https://raw.githubusercontent.com/ppsudipta/ppsudipta/main/credly/badges.json";
  const profile = "https://www.credly.com/users/ppsudipta";
  const key = "ppsudipta-credly-public-snapshot-v1";
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const text = s => typeof s === "string" && s.trim().length > 0 && s.length <= 300;
  const date = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s));
  const image = s => {
    try {
      const u = new URL(s);
      return u.protocol === "https:" && u.host === "images.credly.com" && !u.username && !u.password &&
        u.pathname.startsWith("/images/") && !u.search && !u.hash;
    } catch (_) { return false; }
  };
  function valid(data) {
    if (!data || data.version !== 1 || data.profile !== profile || !date(data.updated_at) ||
        !Array.isArray(data.badges) || data.badges.length > 2400) return false;
    const ids = new Set();
    return data.badges.every(b => {
      if (!b || !uuid.test(b.id) || ids.has(b.id) || !text(b.name) || !text(b.issuer) ||
          !text(b.category) || !date(b.issued_at) || !(b.expires_at === null || date(b.expires_at)) ||
          !image(b.image_url) || b.verification_url !== "https://www.credly.com/badges/" + b.id + "/public_url") return false;
      ids.add(b.id);
      return true;
    });
  }
  function el(tag, cls, content) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (content !== undefined) e.textContent = content;
    return e;
  }
  function link(url, cls, text, label) {
    const a = el("a", cls, text);
    a.href = url;
    if (label) a.setAttribute("aria-label", label);
    return a;
  }
  function badgeCard(b, home) {
    const category = ({Learning:"Training / learning badge",Validation:"Skill / validation badge",Certification:"Certification"})[b.category] || b.category;
    const card = el("article","credential-card");
    card.dataset.credentialId = b.id;
    const imgLink = link(b.verification_url,"credential-image",undefined,"Verify " + b.name);
    const img = el("img");
    img.src = b.image_url;
    img.alt = b.name;
    img.width = img.height = 84;
    img.loading = "lazy";
    img.decoding = "async";
    imgLink.append(img);
    const body = el("div","credential-body");
    const issued = el("p","credential-date","Issued ");
    const time = el("time",null,b.issued_at);
    time.dateTime = b.issued_at;
    issued.append(time);
    if (b.expires_at) {
      const expired = Date.parse(b.expires_at + "T23:59:59Z") < Date.now();
      issued.append(document.createTextNode((expired ? " · Expired " : " · Expires ") + b.expires_at));
    }
    body.append(el("p","eyebrow",category),el(home?"h3":"h2",null,b.name),el("p","credential-issuer",b.issuer),issued,
      link(b.verification_url,"repo-link","Verify on Credly ↗","Verify " + b.name + " on Credly"));
    card.append(imgLink,body);
    return card;
  }
  function render(data, cached = false) {
    for (const view of views) {
      const list = view.querySelector("[data-credential-list]");
      const status = view.querySelector("[data-credential-status]");
      const limit = Number(view.dataset.credentialLimit) || 0;
      const badges = limit ? data.badges.slice(0,limit) : data.badges;
      list.replaceChildren(...(badges.length ? badges.map(b => badgeCard(b, !!limit)) :
        [el("p",null,"No public, accepted credentials currently listed.")]));
      status.textContent = (cached ? "Showing saved credentials. Last content update: " : "Credential snapshot · updated ") + data.updated_at + ".";
    }
  }
  // Preserve the last valid public snapshot if the raw GitHub feed is temporarily unavailable.
  try {
    const cache = JSON.parse(localStorage.getItem(key));
    if (valid(cache)) render(cache,true);
  } catch (_) {}
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  fetch(url,{cache:"no-cache",credentials:"omit",signal:controller.signal})
    .then(response => {
      if (!response.ok) throw new Error("Credential snapshot unavailable");
      return response.json();
    })
    .then(data => {
      if (!valid(data)) throw new Error("Invalid credential snapshot");
      render(data);
      try { localStorage.setItem(key,JSON.stringify(data)); } catch (_) {}
    })
    .catch(() => {
      for (const view of views) {
        const status = view.querySelector("[data-credential-status]");
        status.append(document.createTextNode(" Live verification is available on Credly."));
      }
    })
    .finally(() => clearTimeout(timeout));
})();
