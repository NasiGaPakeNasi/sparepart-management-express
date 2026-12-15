require("dotenv").config();

const express = require("express");
const path = require("path");
const connectDB = require("./config/database");
const { getDashboardData, products, requests, shipments, branches } = require("./data/mockData");

const app = express();
const PORT = process.env.PORT || 3000;

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const menuGroups = [
  {
    title: "UTAMA",
    items: [
      { label: "Dashboard", icon: "layout-dashboard", path: "/" },
      { label: "Master barang", icon: "package", path: "/barang", centerOnly: true },
      { label: "Persediaan", icon: "layers", path: "/persediaan" }
    ]
  },
  {
    title: "OPERASIONAL",
    items: [
      { label: "Permintaan barang", icon: "clipboard-list", path: "/permintaan" },
      { label: "Pengiriman", icon: "truck", path: "/pengiriman" },
      { label: "Penerimaan", icon: "package-check", path: "/penerimaan" },
      { label: "Penjualan", icon: "shopping-bag", path: "/penjualan", branchOnly: true }
    ]
  },
  {
    title: "PENGELOLAAN",
    items: [
      { label: "Supplier", icon: "users", path: "/supplier", centerOnly: true },
      { label: "Pengadaan", icon: "file-text", path: "/pengadaan", centerOnly: true },
      { label: "Data cabang", icon: "store", path: "/cabang", centerOnly: true },
      { label: "Laporan", icon: "chart-no-axes-combined", path: "/laporan" }
    ]
  }
];

function pageContext(req) {
  const role = req.query.role === "cabang" ? "cabang" : "pusat";
  const branch = branches.includes(req.query.branch) ? req.query.branch : "Semarang";
  const menu = menuGroups.map(group => ({
    ...group,
    items: group.items.filter(item =>
      !(item.centerOnly && role !== "pusat") &&
      !(item.branchOnly && role !== "cabang")
    )
  })).filter(group => group.items.length);

  return {
    role,
    branch,
    branches,
    menu,
    activePath: req.path,
    query: req.query,
    modeLabel: role === "pusat" ? "Pusat Bekasi" : `Toko ${branch}`,
    userLabel: role === "pusat" ? "Administrator Pusat" : `Administrator ${branch}`
  };
}

function renderPage(req, res, view, title, extra = {}) {
  res.render(view, {
    title,
    ...pageContext(req),
    products,
    requests,
    shipments,
    dashboard: getDashboardData(req.query.role === "cabang" ? "cabang" : "pusat", req.query.branch || "Semarang"),
    ...extra
  });
}

app.get("/", (req, res) => renderPage(req, res, "pages/dashboard", "Dashboard"));
app.get("/barang", (req, res) => renderPage(req, res, "pages/barang", "Master Barang"));
app.get("/persediaan", (req, res) => renderPage(req, res, "pages/persediaan", "Persediaan"));
app.get("/permintaan", (req, res) => renderPage(req, res, "pages/permintaan", "Permintaan Barang"));
app.get("/pengiriman", (req, res) => renderPage(req, res, "pages/pengiriman", "Pengiriman"));
app.get("/penerimaan", (req, res) => renderPage(req, res, "pages/penerimaan", "Penerimaan Barang"));
app.get("/penjualan", (req, res) => renderPage(req, res, "pages/penjualan", "Penjualan"));
app.get("/supplier", (req, res) => renderPage(req, res, "pages/generic", "Supplier", {
  description: "Kelola data pemasok yang digunakan oleh pusat.",
  rows: ["PT Sumber Makmur", "CV Otomotif Jaya", "PT Mitra Komponen"]
}));
app.get("/pengadaan", (req, res) => renderPage(req, res, "pages/generic", "Pengadaan", {
  description: "Catat pembelian dan penerimaan barang dari supplier di pusat.",
  rows: ["PO-BKS-001 · PT Sumber Makmur · Rp12.500.000", "PO-BKS-002 · CV Otomotif Jaya · Rp8.750.000"]
}));
app.get("/cabang", (req, res) => renderPage(req, res, "pages/cabang", "Data Cabang"));
app.get("/laporan", (req, res) => renderPage(req, res, "pages/generic", "Laporan", {
  description: "Ringkasan persediaan, penjualan toko, pembelian pusat, dan transfer stok.",
  rows: ["Laporan persediaan per lokasi", "Laporan penjualan toko", "Laporan transfer antar-cabang"]
}));

// Endpoint ini hanya simulasi UI. Belum menyimpan dokumen ke MongoDB.
app.post("/permintaan", (req, res) => {
  const role = req.body.role === "cabang" ? "cabang" : "pusat";
  const branch = encodeURIComponent(req.body.branch || "Semarang");
  res.redirect(`/permintaan?role=${role}&branch=${branch}&created=1`);
});

app.use((req, res) => {
  res.status(404).render("pages/404", {
    title: "Halaman tidak ditemukan",
    ...pageContext(req)
  });
});

async function start() {
  if (process.env.USE_MONGODB === "true") {
    await connectDB();
  } else {
    console.log("Mode demo aktif: aplikasi menggunakan data dummy, MongoDB belum dihubungkan.");
  }

  app.listen(PORT, () => {
    console.log(`Aplikasi berjalan di http://localhost:${PORT}`);
  });
}

start().catch(error => {
  console.error("Aplikasi gagal dijalankan:", error.message);
  process.exit(1);
});
