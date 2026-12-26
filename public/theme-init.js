(function () {
  try {
    var stored = localStorage.getItem("hv_theme") || "system";
    var prefersDark =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    var resolved =
      stored === "system" ? (prefersDark ? "dark" : "light") : stored;
    var root = document.documentElement;
    if (resolved === "dark") {
      root.classList.add("dark");
      root.style.colorScheme = "dark";
    } else {
      root.classList.remove("dark");
      root.style.colorScheme = "light";
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", resolved === "dark" ? "#090b10" : "#f4f6f9");
    }
  } catch {
    document.documentElement.classList.add("dark");
  }
})();
