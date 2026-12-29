(() => {
  const endpoint = window.DEX_LAUNCHPAD_CONFIG?.goatCounterUrl;
  if (typeof endpoint !== "string" || !/^https:\/\/[a-z0-9-]+\.goatcounter\.com\/count$/i.test(endpoint.trim())) return;
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://gc.zgo.at/count.js";
  script.dataset.goatcounter = endpoint.trim();
  document.head.appendChild(script);
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-track]");
    if (!link || !window.goatcounter?.count) return;
    window.goatcounter.count({path: "event/" + link.dataset.track, title: link.dataset.track});
  });
})();