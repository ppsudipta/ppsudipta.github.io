export default {
  async fetch(request) {
    const primaryUrl = "https://api-primary.ppsudipta.dev";
    const drUrl = "https://api-dr.ppsudipta.dev";
    const url = new URL(request.url);
    try {
      const res = await fetch(primaryUrl + url.pathname, { cf: { cacheTtl: 0 } });
      if (res.status >= 500) throw new Error("Primary origin unhealthy");
      return res;
    } catch (err) {
      return fetch(drUrl + url.pathname);
    }
  }
};
