require("dotenv").config();

const express = require("express");
const path = require("path");
const { connectDB, getNodeDB, getAllNodes } = require("./config/database");

const app = express();
const PORT = process.env.PORT || 3000;

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ============================================================================
// KONFIGURASI 5 NODE CABANG & MENU SIDEBAR
// ============================================================================
const branches = ["Bekasi", "Bandung", "Semarang", "Surabaya", "Malang"];

const BRANCH_TO_CODE = {
  Bekasi: "BKS",
  Bandung: "BDG",
  Semarang: "SMG",
  Surabaya: "SBY",
  Malang: "MLG",
};

const CODE_TO_BRANCH = {
  BKS: "Bekasi",
  BDG: "Bandung",
  SMG: "Semarang",
  SBY: "Surabaya",
  MLG: "Malang",
};

const extractIP = (uri) => (uri ? uri.replace("mongodb://", "").split(":")[0] : "-");

const NODE_INFOS = [
  { code: "BKS", name: "Bekasi", role: "pusat", ip: extractIP(process.env.MONGO_URI_BKS) },
  { code: "BDG", name: "Bandung", role: "cabang", ip: extractIP(process.env.MONGO_URI_BDG) },
  { code: "SMG", name: "Semarang", role: "cabang", ip: extractIP(process.env.MONGO_URI_SMG) },
  { code: "SBY", name: "Surabaya", role: "cabang", ip: extractIP(process.env.MONGO_URI_SBY) },
  { code: "MLG", name: "Malang", role: "cabang", ip: extractIP(process.env.MONGO_URI_MLG) },
];

const menu = [
  {
    title: "UTAMA",
    items: [
      { label: "Dashboard", icon: "layout-dashboard", path: "/" },
      { label: "Master barang", icon: "package", path: "/barang", centerOnly: true },
      { label: "Persediaan", icon: "layers", path: "/persediaan" },
      { label: "Cabang", icon: "network", path: "/cabang" },
    ],
  },
  {
    title: "OPERASIONAL",
    items: [
      { label: "Permintaan barang", icon: "clipboard-list", path: "/permintaan" },
      { label: "Pengiriman", icon: "truck", path: "/pengiriman" },
      { label: "Penerimaan", icon: "package-check", path: "/penerimaan" },
      { label: "Penjualan", icon: "shopping-bag", path: "/penjualan", branchOnly: true },
    ],
  },
];

// ============================================================================
// HELPER FORMAT & OPERASI BASIS DATA TERDISTRIBUSI
// ============================================================================
const formatRupiah = (angka) => "Rp" + Number(angka || 0).toLocaleString("id-ID");

const getStockStatus = (qty) => {
  if (qty <= 0) return "Habis";
  if (qty <= 10) return "Stok menipis";
  return "Tersedia";
};

const formatDate = (dateVal) => {
  const d = dateVal ? new Date(dateVal) : new Date();
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
};

async function replicateMaster(collectionName, doc) {
  const nodes = getAllNodes();
  const masterDB = nodes.BKS;
  if (!masterDB) throw new Error("Node Master Bekasi (BKS) sedang offline.");

  await masterDB.collection(collectionName).insertOne({ ...doc });

  const cabangCodes = ["BDG", "SMG", "SBY", "MLG"];
  const results = await Promise.allSettled(
    cabangCodes.map(async (kode) => {
      if (!nodes[kode]) throw new Error(`Node ${kode} offline`);
      return nodes[kode].collection(collectionName).insertOne({ ...doc });
    })
  );

  for (let i = 0; i < results.length; i++) {
    if (results[i].status === "rejected") {
      await masterDB.collection("event_sinkronisasi").insertOne({
        target_cabang: cabangCodes[i],
        koleksi: collectionName,
        aksi: "INSERT",
        data: doc,
        status: "PENDING",
        created_at: new Date(),
      });
    }
  }
}

async function scatterGather(collectionName, filter = {}) {
  const nodes = getAllNodes();
  const entries = Object.entries(nodes);

  const results = await Promise.all(
    entries.map(async ([kode, db]) => {
      try {
        const docs = await db.collection(collectionName).find(filter).toArray();
        return docs.map((d) => ({
          ...d,
          kode_cabang: d.kode_cabang || kode,
          branch: CODE_TO_BRANCH[d.kode_cabang || kode] || kode,
        }));
      } catch {
        return [];
      }
    })
  );

  return results.flat();
}

async function getProductsWithStock(activeCabang, isCenter, preloadedAllStok = null) {
  const targetDB = isCenter
    ? getNodeDB("BKS") || getNodeDB(activeCabang)
    : getNodeDB(activeCabang) || getNodeDB("BKS");

  const rawProducts = (await targetDB?.collection("barang").find().toArray()) || [];
  const localStok = (await getNodeDB(activeCabang)?.collection("stok_barang").find().toArray()) || [];
  const allStok = isCenter ? (preloadedAllStok || (await scatterGather("stok_barang"))) : [];

  const totalStokMap = {};
  for (const s of allStok) {
    totalStokMap[s.kode_part] = (totalStokMap[s.kode_part] || 0) + Number(s.jumlah_stok || 0);
  }

  const localStokMap = {};
  for (const s of localStok) {
    localStokMap[s.kode_part] = (localStokMap[s.kode_part] || 0) + Number(s.jumlah_stok || 0);
  }

  return rawProducts.map((p) => {
    const localQty = localStokMap[p.kode_part] || 0;
    const qty = isCenter ? (totalStokMap[p.kode_part] || 0) : localQty;
    const harga = Number(p.harga_jual || 0);
    return {
      ...p,
      code: p.kode_part,
      name: p.nama_barang,
      brand: p.merk_sparepart || "-",
      category: p.kategori || "Umum",
      stock: qty,
      localStock: localQty,
      price: formatRupiah(harga),
      rawPrice: harga,
      status: getStockStatus(qty),
    };
  });
}

function buildBranchNodesWithStock(allStok = []) {
  const nodes = getAllNodes();
  const stockPerNode = {};
  for (const s of allStok) {
    stockPerNode[s.kode_cabang] = (stockPerNode[s.kode_cabang] || 0) + Number(s.jumlah_stok || 0);
  }
  return NODE_INFOS.map((n) => ({
    ...n,
    online: Boolean(nodes[n.code]),
    status: nodes[n.code] ? "Online" : "Offline",
    totalStock: stockPerNode[n.code] || 0,
  }));
}

function mapRequests(docs) {
  return docs.map((r) => ({
    ...r,
    id: r.kode_permintaan || String(r._id),
    from: CODE_TO_BRANCH[r.kode_cabang_peminta] || r.kode_cabang_peminta || "-",
    to: CODE_TO_BRANCH[r.kode_cabang_tujuan] || r.kode_cabang_tujuan || "Bekasi",
    item: r.nama_barang ? `${r.nama_barang} (${r.kode_part})` : r.kode_part,
    qty: Number(r.qty || 0),
    date: formatDate(r.tanggal),
    status: r.status || "Menunggu persetujuan",
  }));
}

function mapShipments(docs) {
  return docs.map((s) => ({
    ...s,
    id: s.no_resi || String(s._id),
    from: CODE_TO_BRANCH[s.dari_cabang] || s.dari_cabang || "Bekasi",
    to: CODE_TO_BRANCH[s.ke_cabang] || s.ke_cabang || "-",
    item: s.nama_barang ? `${s.nama_barang} (${s.kode_part})` : s.kode_part,
    qty: Number(s.qty || 0),
    date: formatDate(s.tanggal),
    status: s.status_kirim || "Dalam perjalanan",
  }));
}

// ============================================================================
// MIDDLEWARE GLOBAL (SINKRON & RINGAN TANPA QUERY DB)
// ============================================================================
app.use((req, res, next) => {
  const queryBranch = req.query.branch || req.body?.branch;
  const queryCode = (req.query.cabang || req.body?.kode_cabang || "").toUpperCase();

  const activeCabang =
    (queryCode && CODE_TO_BRANCH[queryCode] ? queryCode : BRANCH_TO_CODE[queryBranch]) || "BKS";
  const branch = CODE_TO_BRANCH[activeCabang] || "Bekasi";
  const role = (req.query.role || req.body?.role || (activeCabang === "BKS" ? "pusat" : "cabang")).toLowerCase();
  const isCenter = role !== "cabang";

  res.locals.role = role;
  res.locals.branch = branch;
  res.locals.activeCabang = activeCabang;
  res.locals.isCenter = isCenter;
  res.locals.menu = menu;
  res.locals.menuGroups = menu;
  res.locals.branches = branches;
  res.locals.branchNodes = buildBranchNodesWithStock();
  res.locals.currentPath = req.path;
  res.locals.activePath = req.path;
  res.locals.userLabel = isCenter ? "Admin Pusat" : `Admin ${branch}`;
  res.locals.modeLabel = isCenter ? "Pusat Distribusi • Bekasi" : `Operasional Cabang • ${branch}`;
  res.locals.title = "Sparepart Management";
  res.locals.pageTitle = "Sparepart Management";

  next();
});

// ============================================================================
// ROUTES HALAMAN (GET)
// ============================================================================
app.get("/", async (req, res) => {
  const { activeCabang, isCenter } = res.locals;
  const db = getNodeDB(activeCabang);

  const allStok = await scatterGather("stok_barang");
  res.locals.branchNodes = buildBranchNodesWithStock(allStok);

  const products = await getProductsWithStock(activeCabang, isCenter, allStok);
  const rawRequests = isCenter
    ? await scatterGather("permintaan_barang")
    : (await db?.collection("permintaan_barang").find().toArray()) || [];
  const rawShipments = isCenter
    ? await scatterGather("pengiriman_barang")
    : (await db?.collection("pengiriman_barang").find().toArray()) || [];

  const requests = mapRequests(rawRequests);
  const shipments = mapShipments(rawShipments);
  const totalStockNum = products.reduce((sum, p) => sum + p.stock, 0);

  res.render("pages/dashboard", {
    title: "Dashboard",
    pageTitle: "Dashboard",
    dashboard: {
      totalProducts: products.length.toLocaleString("id-ID"),
      stock: totalStockNum.toLocaleString("id-ID"),
      requests: String(requests.filter((r) => r.status === "Menunggu persetujuan").length),
      shipments: String(shipments.filter((s) => s.status === "Dalam perjalanan").length),
    },
    products,
    requests,
    shipments,
  });
});

app.get("/barang", async (req, res) => {
  const products = await getProductsWithStock("BKS", true);
  res.render("pages/barang", { title: "Master barang", pageTitle: "Master barang", products });
});

app.get("/persediaan", async (req, res) => {
  const { activeCabang, isCenter } = res.locals;
  const allStok = isCenter ? await scatterGather("stok_barang") : [];
  const products = await getProductsWithStock(activeCabang, isCenter, allStok);

  const branchStock = {};
  for (const s of allStok) {
    const key = `${s.kode_part}_${s.kode_cabang}`;
    branchStock[key] = (branchStock[key] || 0) + Number(s.jumlah_stok || 0);
  }

  res.render("pages/persediaan", {
    title: "Persediaan",
    pageTitle: "Persediaan",
    products,
    branchStock,
  });
});

app.get("/cabang", async (req, res) => {
  const allStok = await scatterGather("stok_barang");
  res.locals.branchNodes = buildBranchNodesWithStock(allStok);

  const pendingSyncCount =
    (await getNodeDB("BKS")?.collection("event_sinkronisasi").countDocuments({ status: "PENDING" })) || 0;
  res.render("pages/cabang", { title: "Cabang", pageTitle: "Cabang", pendingSyncCount });
});

app.get("/permintaan", async (req, res) => {
  const { activeCabang, isCenter } = res.locals;
  const products = await getProductsWithStock(activeCabang, false);
  const rawRequests = isCenter
    ? await scatterGather("permintaan_barang")
    : (await getNodeDB(activeCabang)?.collection("permintaan_barang").find().toArray()) || [];

  res.render("pages/permintaan", {
    title: "Permintaan barang",
    pageTitle: "Permintaan barang",
    products,
    requests: mapRequests(rawRequests),
  });
});

app.get("/pengiriman", async (req, res) => {
  const { activeCabang, isCenter } = res.locals;
  const products = await getProductsWithStock(activeCabang, false);
  const rawShipments = isCenter
    ? await scatterGather("pengiriman_barang")
    : (await getNodeDB(activeCabang)?.collection("pengiriman_barang").find().toArray()) || [];

  res.render("pages/pengiriman", {
    title: "Pengiriman",
    pageTitle: "Pengiriman",
    products,
    shipments: mapShipments(rawShipments),
  });
});

app.get("/penerimaan", async (req, res) => {
  const { activeCabang } = res.locals;
  const rawIncoming = await scatterGather("pengiriman_barang", {
    ke_cabang: activeCabang,
    status_kirim: "Dalam perjalanan",
  });
  const receipts = (await getNodeDB(activeCabang)?.collection("transaksi_masuk").find().toArray()) || [];

  res.render("pages/penerimaan", {
    title: "Penerimaan",
    pageTitle: "Penerimaan",
    shipments: mapShipments(rawIncoming),
    receipts,
  });
});

app.get("/penjualan", async (req, res) => {
  const { activeCabang } = res.locals;
  const products = await getProductsWithStock(activeCabang, false);
  const sales = (await getNodeDB(activeCabang)?.collection("transaksi_keluar").find().toArray()) || [];

  res.render("pages/penjualan", {
    title: "Penjualan",
    pageTitle: "Penjualan",
    products,
    sales,
  });
});

// ============================================================================
// ROUTES AKSI DISTRIBUSI (POST)
// ============================================================================
app.post("/barang", async (req, res) => {
  try {
    const kode_part = req.body.kode_part || req.body.code;
    const nama_barang = req.body.nama_barang || req.body.name;
    const merk_sparepart = req.body.merk_sparepart || req.body.brand || "-";
    const kategori = req.body.kategori || req.body.category || "Umum";
    const harga_jual = Number(req.body.harga_jual || req.body.price || 0);

    await replicateMaster("barang", {
      kode_part,
      nama_barang,
      nomor_part: req.body.nomor_part || kode_part,
      merk_sparepart,
      kategori,
      harga_jual,
      created_at: new Date(),
    });

    res.redirect("/barang?role=pusat&branch=Bekasi");
  } catch (err) {
    res.status(500).send(`Gagal mereplikasi barang: ${err.message}`);
  }
});

app.post("/persediaan/tambah", async (req, res) => {
  const { role, branch, activeCabang } = res.locals;
  const kode_part = req.body.kode_part;
  const qty = Number(req.body.qty || 0);
  const db = getNodeDB(activeCabang);

  if (!db) return res.status(503).send(`Node ${branch} sedang offline.`);

  await db.collection("stok_barang").updateOne(
    { kode_cabang: activeCabang, kode_part },
    { $inc: { jumlah_stok: qty } },
    { upsert: true }
  );

  if (activeCabang === "BKS") {
    await db.collection("penerimaan_pembelian").insertOne({
      no_faktur: `PO-BKS-${Date.now()}`,
      kode_cabang: "BKS",
      kode_part,
      qty,
      sumber: req.body.supplier || "Supplier Pusat",
      tanggal: new Date(),
    });
  }

  res.redirect(`/persediaan?role=${role}&branch=${encodeURIComponent(branch)}`);
});

app.post("/cabang/sync", async (req, res) => {
  const nodes = getAllNodes();
  const masterDB = nodes.BKS;
  if (!masterDB) return res.status(503).send("Node Pusat Bekasi offline.");

  const pendings = await masterDB.collection("event_sinkronisasi").find({ status: "PENDING" }).toArray();
  for (const ev of pendings) {
    const targetDB = nodes[ev.target_cabang];
    if (targetDB) {
      const { _id, ...cleanDoc } = ev.data;
      await targetDB.collection(ev.koleksi).insertOne(cleanDoc);
      await masterDB.collection("event_sinkronisasi").updateOne(
        { _id: ev._id },
        { $set: { status: "SYNCED", synced_at: new Date() } }
      );
    }
  }

  res.redirect("/cabang?role=pusat&branch=Bekasi");
});

app.post("/permintaan", async (req, res) => {
  const { role, branch, activeCabang } = res.locals;
  const tujuan = (req.body.kode_cabang_tujuan || "BKS").toUpperCase();
  const kode_part = req.body.kode_part;
  const qty = Number(req.body.qty || 0);
  const db = getNodeDB(activeCabang);

  if (!db) return res.status(503).send(`Node ${branch} sedang offline.`);
  const barang = await db.collection("barang").findOne({ kode_part });

  await db.collection("permintaan_barang").insertOne({
    kode_permintaan: `REQ-${activeCabang}-${Date.now()}`,
    kode_cabang_peminta: activeCabang,
    kode_cabang_tujuan: tujuan,
    kode_part,
    nama_barang: barang?.nama_barang || kode_part,
    qty,
    status: "Menunggu persetujuan",
    tanggal: new Date(),
  });

  res.redirect(`/permintaan?role=${role}&branch=${encodeURIComponent(branch)}`);
});

app.post("/permintaan/approve", async (req, res) => {
  const { role, branch } = res.locals;
  const { kode_permintaan, peminta, penyedia, kode_part } = req.body;
  const jumlah = Number(req.body.qty || 0);

  const dbPenyedia = getNodeDB(penyedia);
  const dbPeminta = getNodeDB(peminta);
  if (!dbPenyedia) return res.status(503).send(`Node penyedia ${penyedia} sedang offline.`);

  const stok = await dbPenyedia.collection("stok_barang").findOne({ kode_cabang: penyedia, kode_part });
  if (!stok || stok.jumlah_stok < jumlah) {
    return res.status(400).send(`Stok ${kode_part} di ${penyedia} tidak mencukupi untuk menyetujui permintaan.`);
  }

  const barang = await dbPenyedia.collection("barang").findOne({ kode_part });

  await dbPenyedia.collection("stok_barang").updateOne(
    { kode_cabang: penyedia, kode_part },
    { $inc: { jumlah_stok: -jumlah } }
  );

  await dbPenyedia.collection("pengiriman_barang").insertOne({
    no_resi: `SHP-${penyedia}-${Date.now()}`,
    dari_cabang: penyedia,
    ke_cabang: peminta,
    kode_part,
    nama_barang: barang?.nama_barang || kode_part,
    qty: jumlah,
    status_kirim: "Dalam perjalanan",
    tanggal: new Date(),
  });

  if (dbPeminta) {
    await dbPeminta.collection("permintaan_barang").updateOne(
      { kode_permintaan },
      { $set: { status: "Disetujui" } }
    );
  }

  res.redirect(`/permintaan?role=${role}&branch=${encodeURIComponent(branch)}`);
});

app.post("/pengiriman", async (req, res) => {
  const { role, branch, activeCabang } = res.locals;
  const penerima = (req.body.ke_cabang || "BDG").toUpperCase();
  const kode_part = req.body.kode_part;
  const jumlah = Number(req.body.qty || 0);
  const dbPengirim = getNodeDB(activeCabang);

  if (!dbPengirim) return res.status(503).send(`Node ${branch} sedang offline.`);

  const stok = await dbPengirim.collection("stok_barang").findOne({ kode_cabang: activeCabang, kode_part });
  if (!stok || stok.jumlah_stok < jumlah) {
    return res.status(400).send(`Stok ${kode_part} di ${branch} tidak mencukupi.`);
  }

  const barang = await dbPengirim.collection("barang").findOne({ kode_part });

  await dbPengirim.collection("stok_barang").updateOne(
    { kode_cabang: activeCabang, kode_part },
    { $inc: { jumlah_stok: -jumlah } }
  );

  await dbPengirim.collection("pengiriman_barang").insertOne({
    no_resi: `SHP-${activeCabang}-${Date.now()}`,
    dari_cabang: activeCabang,
    ke_cabang: penerima,
    kode_part,
    nama_barang: barang?.nama_barang || kode_part,
    qty: jumlah,
    status_kirim: "Dalam perjalanan",
    tanggal: new Date(),
  });

  res.redirect(`/pengiriman?role=${role}&branch=${encodeURIComponent(branch)}`);
});

app.post("/penerimaan", async (req, res) => {
  const { role, branch, activeCabang } = res.locals;
  const pengirim = (req.body.dari_cabang || "BKS").toUpperCase();
  const { no_resi, kode_part } = req.body;
  const jumlah = Number(req.body.qty || 0);

  const dbPenerima = getNodeDB(activeCabang);
  const dbPengirim = getNodeDB(pengirim);
  if (!dbPenerima) return res.status(503).send(`Node ${branch} sedang offline.`);

  const barang = await dbPenerima.collection("barang").findOne({ kode_part });

  await dbPenerima.collection("stok_barang").updateOne(
    { kode_cabang: activeCabang, kode_part },
    { $inc: { jumlah_stok: jumlah } },
    { upsert: true }
  );

  await dbPenerima.collection("transaksi_masuk").insertOne({
    kode_cabang: activeCabang,
    no_resi,
    dari_cabang: pengirim,
    kode_part,
    nama_barang: barang?.nama_barang || kode_part,
    qty: jumlah,
    tanggal: new Date(),
  });

  if (dbPengirim && no_resi) {
    await dbPengirim.collection("pengiriman_barang").updateOne(
      { no_resi },
      { $set: { status_kirim: "Diterima" } }
    );
  }

  res.redirect(`/penerimaan?role=${role}&branch=${encodeURIComponent(branch)}`);
});

app.post("/penjualan", async (req, res) => {
  const { role, branch, activeCabang } = res.locals;
  const kode_part = req.body.kode_part;
  const jumlah = Number(req.body.qty || 0);
  const db = getNodeDB(activeCabang);

  if (!db) return res.status(503).send(`Node ${branch} sedang offline.`);

  const stok = await db.collection("stok_barang").findOne({ kode_cabang: activeCabang, kode_part });
  if (!stok || stok.jumlah_stok < jumlah) {
    return res.status(400).send(`Stok lokal ${kode_part} di ${branch} habis atau kurang.`);
  }

  const barang = await db.collection("barang").findOne({ kode_part });
  const hargaSatuan = Number(barang?.harga_jual || 0);

  await db.collection("stok_barang").updateOne(
    { kode_cabang: activeCabang, kode_part },
    { $inc: { jumlah_stok: -jumlah } }
  );

  await db.collection("transaksi_keluar").insertOne({
    kode_cabang: activeCabang,
    no_nota: `INV-${activeCabang}-${Date.now()}`,
    nama_pelanggan: req.body.nama_pelanggan || "Pelanggan Umum",
    kode_part,
    nama_barang: barang?.nama_barang || kode_part,
    qty: jumlah,
    total: jumlah * hargaSatuan,
    tanggal: new Date(),
  });

  res.redirect(`/penjualan?role=${role}&branch=${encodeURIComponent(branch)}`);
});

// ============================================================================
// 404 & START SERVER
// ============================================================================
app.use((req, res) => {
  res.status(404).render("pages/404", { title: "Halaman Tidak Ditemukan", pageTitle: "404" });
});

connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Aplikasi berjalan di http://localhost:${PORT}`);
  });
});