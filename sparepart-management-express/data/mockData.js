const branches = ["Jakarta", "Semarang", "Surabaya", "Bandung", "Malang"];

const products = [
  { code: "BRK-001", name: "Kampas Rem Depan", brand: "Aspira", category: "Sistem pengereman", stock: 128, price: "Rp65.000", status: "Tersedia" },
  { code: "OLI-010", name: "Oli Mesin 10W-40", brand: "Shell", category: "Pelumas", stock: 84, price: "Rp58.000", status: "Tersedia" },
  { code: "FLT-022", name: "Filter Oli", brand: "Denso", category: "Filter", stock: 9, price: "Rp32.000", status: "Stok menipis" },
  { code: "BTR-005", name: "Busi Iridium", brand: "NGK", category: "Sistem pengapian", stock: 42, price: "Rp95.000", status: "Tersedia" },
  { code: "RNT-014", name: "Rantai Motor", brand: "Federal", category: "Transmisi", stock: 0, price: "Rp120.000", status: "Habis" },
  { code: "FLT-030", name: "Filter Udara", brand: "Aspira", category: "Filter", stock: 31, price: "Rp45.000", status: "Tersedia" }
];

const requests = [
  { id: "REQ-2026-001", from: "Semarang", to: "Jakarta", item: "Kampas Rem Depan", qty: 20, date: "01 Des 2026", status: "Menunggu persetujuan" },
  { id: "REQ-2026-002", from: "Bandung", to: "Bekasi", item: "Filter Oli", qty: 15, date: "01 Des 2026", status: "Disetujui" },
  { id: "REQ-2026-003", from: "Malang", to: "Surabaya", item: "Busi Iridium", qty: 10, date: "30 Nov 2026", status: "Dalam pengiriman" },
  { id: "REQ-2026-004", from: "Jakarta", to: "Bekasi", item: "Filter Udara", qty: 12, date: "29 Nov 2026", status: "Diterima" }
];

const shipments = [
  { id: "SHP-2026-001", from: "Jakarta", to: "Semarang", item: "Kampas Rem Depan", qty: 20, date: "01 Des 2026", status: "Dalam perjalanan" },
  { id: "SHP-2026-002", from: "Bekasi", to: "Bandung", item: "Filter Oli", qty: 15, date: "30 Nov 2026", status: "Diterima" },
  { id: "SHP-2026-003", from: "Surabaya", to: "Malang", item: "Busi Iridium", qty: 10, date: "30 Nov 2026", status: "Disiapkan" }
];

function getDashboardData(role, branch) {
  const isCenter = role !== "cabang";
  return {
    totalProducts: isCenter ? "1.284" : "486",
    stock: isCenter ? "8.420" : "1.248",
    requests: isCenter ? "12" : "4",
    shipments: isCenter ? "8" : "2",
    attention: isCenter ? [
      { count: "06", title: "Barang stok menipis", desc: "Periksa kebutuhan pengadaan atau distribusi." },
      { count: "04", title: "Permintaan menunggu", desc: "Perlu persetujuan dari lokasi penyedia." },
      { count: "02", title: "Penerimaan belum dikonfirmasi", desc: "Periksa barang yang sedang diterima." }
    ] : [
      { count: "03", title: "Barang stok menipis", desc: `Periksa persediaan toko ${branch}.` },
      { count: "02", title: "Permintaan menunggu", desc: "Pantau persetujuan permintaan barang." },
      { count: "01", title: "Penerimaan belum dikonfirmasi", desc: "Periksa barang yang sedang diterima." }
    ]
  };
}

module.exports = { branches, products, requests, shipments, getDashboardData };
