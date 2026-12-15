const { MongoClient } = require("mongodb");

const uris = {
  BKS: process.env.MONGO_URI_BKS,
  BDG: process.env.MONGO_URI_BDG,
  SMG: process.env.MONGO_URI_SMG,
  SBY: process.env.MONGO_URI_SBY,
  MLG: process.env.MONGO_URI_MLG,
};

const SHARED_COLS = [
  "cabang",
  "barang",
  "supplier",
  "stok_barang",
  "pelanggan",
  "transaksi_masuk",
  "transaksi_keluar",
  "permintaan_barang",
  "pengiriman_barang",
];

const PUSAT_COLS = [
  "pembelian_barang",
  "penerimaan_pembelian",
  "ringkasan_stok_cabang",
  "event_sinkronisasi",
];

const dbs = {};

async function ensureCollections(db, kode) {
  const existing = (await db.listCollections().toArray()).map((c) => c.name);
  const targets = kode === "BKS" ? [...SHARED_COLS, ...PUSAT_COLS] : SHARED_COLS;

  for (const name of targets) {
    if (!existing.includes(name)) {
      await db.createCollection(name);
    }
  }
}

async function connectDB() {
  await Promise.allSettled(
    Object.entries(uris).map(async ([kode, uri]) => {
      if (!uri) return;
      try {
        const client = new MongoClient(uri, {
          serverSelectionTimeoutMS: 2500,
          connectTimeoutMS: 2500,
          socketTimeoutMS: 2500,
        });
        await client.connect();
        dbs[kode] = client.db("db_sparepart");
        await ensureCollections(dbs[kode], kode);
        console.log(`[OK] Terhubung & collection siap di node ${kode}`);
      } catch (err) {
        console.log(`[OFFLINE] Node ${kode} gagal konek: ${err.message}`);
      }
    })
  );
}

function getNodeDB(kodeCabang) {
  return dbs[kodeCabang];
}

function getAllNodes() {
  return dbs;
}

module.exports = { connectDB, getNodeDB, getAllNodes };