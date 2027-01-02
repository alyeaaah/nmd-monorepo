(function () {
  var preference = "system";
  try {
    var stored = window.localStorage.getItem("nmdc-reader-theme");
    if (stored === "light" || stored === "dark") preference = stored;
  } catch (_) {}
  var dark = preference === "dark" || (preference === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
})();
