(() => {
  const storageKey = "dexlaunchpad-theme";
  const root = document.documentElement;
  let theme = "light";

  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === "dark" || saved === "light") theme = saved;
  } catch {
    // Keep the light default when browser storage is unavailable.
  }

  const apply = () => {
    root.dataset.theme = theme;
    const light = theme === "light";
    const icon = document.getElementById("theme-icon");
    const label = document.getElementById("theme-label");
    const sidebarIcon = document.getElementById("sidebar-theme-icon");
    const sidebarLabel = document.querySelector("#sidebar-theme-toggle small");

    if (icon) icon.textContent = light ? "☾" : "☼";
    if (label) label.textContent = light ? "浅色" : "深色";
    if (sidebarIcon) sidebarIcon.textContent = light ? "☾" : "☼";
    if (sidebarLabel) sidebarLabel.textContent = light ? "浅色" : "深色";

    document.querySelectorAll(".theme-toggle").forEach((button) => {
      button.setAttribute("aria-label", light ? "切换到深色主题" : "切换到浅色主题");
    });
    const sidebarToggle = document.getElementById("sidebar-theme-toggle");
    if (sidebarToggle) {
      sidebarToggle.setAttribute("aria-label", light ? "切换到深色主题" : "切换到浅色主题");
    }
  };

  const toggle = (event) => {
    event?.preventDefault();
    theme = theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(storageKey, theme);
    } catch {
      // The selected theme still applies for this page view.
    }
    apply();
  };

  document.querySelectorAll(".theme-toggle").forEach((button) => {
    button.addEventListener("click", toggle);
  });
  document.getElementById("sidebar-theme-toggle")?.addEventListener("click", toggle);
  apply();
})();
