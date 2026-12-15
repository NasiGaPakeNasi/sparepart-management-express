document.addEventListener("DOMContentLoaded", () => {
  if (window.lucide) window.lucide.createIcons();

  const roleSelect = document.getElementById("roleSelect");
  const branchPicker = document.getElementById("branchPicker");
  const branchSelect = document.getElementById("branchSelect");

  function navigateContext() {
    const role = roleSelect ? roleSelect.value : "pusat";
    const branch = branchSelect ? branchSelect.value : "Semarang";
    const url = new URL(window.location.href);
    url.searchParams.set("role", role);
    if (role === "cabang") url.searchParams.set("branch", branch);
    else url.searchParams.delete("branch");
    window.location.href = url.pathname + url.search;
  }

  if (roleSelect) roleSelect.addEventListener("change", () => {
    if (branchPicker) branchPicker.classList.toggle("hidden", roleSelect.value !== "cabang");
    navigateContext();
  });
  if (branchSelect) branchSelect.addEventListener("change", navigateContext);

  const sidebar = document.getElementById("sidebar");
  const mobileMenu = document.getElementById("mobileMenu");
  if (mobileMenu && sidebar) {
    mobileMenu.addEventListener("click", () => sidebar.classList.toggle("sidebar-open"));
  }

  const search = document.getElementById("tableSearch");
  const table = document.getElementById("dataTable");
  if (search && table) {
    search.addEventListener("input", () => {
      const term = search.value.toLowerCase();
      table.querySelectorAll("tbody tr").forEach(row => {
        row.hidden = !row.innerText.toLowerCase().includes(term);
      });
    });
  }

  const modal = document.getElementById("requestModal");
  const open = document.getElementById("openRequest");
  const closeButtons = ["closeRequest", "cancelRequest"]
    .map(id => document.getElementById(id)).filter(Boolean);
  if (open && modal) open.addEventListener("click", () => modal.classList.add("show"));
  closeButtons.forEach(button => button.addEventListener("click", () => modal.classList.remove("show")));
  if (modal) modal.addEventListener("click", event => {
    if (event.target === modal) modal.classList.remove("show");
  });
});

function demoNotice(message) {
  window.alert(message + "\n\nIni masih prototype UI. Belum ada penyimpanan database.");
}
