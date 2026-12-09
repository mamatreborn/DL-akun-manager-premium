import { english } from "./locales/en";
import { indonesian } from "./locales/id";

export type AppLanguage = "en" | "id";

const LANGUAGE_STORAGE_KEY = "dl.akunmanager_language";
const LEGACY_LANGUAGE_STORAGE_KEY = "maam_language";
const SUPPORTED_LANGUAGES: readonly AppLanguage[] = ["en", "id"];

// Source strings are Simplified Chinese (internal lookup keys only);
// there is no zh-CN language option any more: only "en" and "id".
const catalogs: Readonly<Record<AppLanguage, Readonly<Record<string, string>>>> = {
  en: english,
  id: indonesian,
};

export function isAppLanguage(value: unknown): value is AppLanguage {
  return typeof value === "string" && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

function loadLanguage(): AppLanguage {
  try {
    // Migrasi kunci storage internal lama ke kunci baru DL Akun Manager (selalu jalan).
    migrateStorageKey("maam_unread_counts_v1", "dl.akunmanager_unread_counts_v1");
    migrateStorageKey("maam_theme_mode", "dl.akunmanager_theme_mode");
    migrateStorageKey("maam_desktop_sidebar_layout_v1", "dl.akunmanager_desktop_sidebar_layout_v1");
    migrateStorageKey("maam_chat_platform_filter_v1", "dl.akunmanager_chat_platform_filter_v1");
    migrateStorageKey("maam_sync_relay_url", "dl.akunmanager_sync_relay_url");
    migrateStorageKey("maam.mobile.collapsedGroups", "dl.akunmanager.mobile.collapsedGroups");
    migrateStorageKey("maam.desktop.collapsedGroups", "dl.akunmanager.desktop.collapsedGroups");
    migrateStorageKey("maam.desktop.pinnedIds", "dl.akunmanager.desktop.pinnedIds");
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isAppLanguage(saved)) return saved;
    // Migrasi sekali dari kunci lama (v0.6.1-ID awal): baca lalu simpan ke kunci baru.
    const legacy = localStorage.getItem(LEGACY_LANGUAGE_STORAGE_KEY);
    if (isAppLanguage(legacy)) {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, legacy);
      localStorage.removeItem(LEGACY_LANGUAGE_STORAGE_KEY);
      return legacy;
    }
    // Bahasa Mandarin sudah dihapus (v0.6.2-ID): nilai lama "zh-CN"/"zh" dialihkan ke Indonesia.
    const legacyZh = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (legacyZh === "zh-CN" || legacyZh === "zh") {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, "id");
      return "id";
    }
    const legacyZh2 = localStorage.getItem(LEGACY_LANGUAGE_STORAGE_KEY);
    if (legacyZh2 === "zh-CN" || legacyZh2 === "zh") {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, "id");
      localStorage.removeItem(LEGACY_LANGUAGE_STORAGE_KEY);
      return "id";
    }
  } catch {
  }
  // Default selalu Bahasa Indonesia, apa pun bahasa sistemnya.
  return "id";
}

function migrateStorageKey(oldKey: string, newKey: string): void {
  try {
    if (localStorage.getItem(newKey) === null) {
      const oldVal = localStorage.getItem(oldKey);
      if (oldVal !== null) localStorage.setItem(newKey, oldVal);
    }
    localStorage.removeItem(oldKey);
  } catch {
  }
}

function lookup(source: string): string | undefined {
  const catalog = catalogs[language];
  if (Object.hasOwn(catalog, source)) return catalog[source];
  // Strings missing from a non-English catalog fall back to English rather than raw Chinese.
  return Object.hasOwn(catalogs.en, source) ? catalogs.en[source] : undefined;
}

let language = loadLanguage();
document.documentElement.lang = language;
document.title = "DL Akun Manager";

export function getLanguage(): AppLanguage {
  return language;
}

export function setLanguage(next: AppLanguage): void {
  language = next;
  document.documentElement.lang = next;
  document.title = "DL Akun Manager";
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
  } catch {
  }
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

type MessageValue = string | number | boolean | null | undefined;

function interpolate(message: string, values: MessageValue[]): string {
  if (values.length === 0) return message;
  return message.replace(/\{(\d+)\}/g, (placeholder, index) =>
    Number(index) < values.length ? String(values[Number(index)]) : placeholder
  );
}

export function t(source: string, ...values: MessageValue[]): string {
  return interpolate(lookup(source) ?? source, values);
}

export function tHtml(source: string, ...values: MessageValue[]): string {
  const translated = lookup(source);
  return interpolate(translated === undefined ? source : escapeHtml(translated), values);
}

const CJK_RE = /[\u4e00-\u9fff]/;

const BACKEND_EXACT_EN: Readonly<Record<string, string>> = {
  "每日上限": "Daily limit",
  "每月上限": "Monthly limit",
  "周限额": "Weekly limit",
  "5小时": "5h",
  "每日": "Daily",
  "月上限": "Monthly",
  "额外": "Extra",
  "额外的使用额度": "Extra usage quota",
  "基础额度": "Base quota",
  "订阅版": "Subscribed",
  "赠送版": "Complimentary",
  "免费版": "Free",
  "无限额度": "Unlimited",
  "额度充足": "Sufficient quota",
  "额度偏低": "Low quota",
  "额度已用尽": "Quota depleted",
  "已用尽": "Depleted",
  "已满": "Full",
  "用尽": "Depleted",
  "从不过期": "Never expires",
  "正在同步额度…": "Syncing quota…",
  "协议已连接": "Connected",
  "Hark 额度": "Hark Quota",
  "Hark 用量": "Hark Usage",
  "套餐": "Plan",
  "周": "Weekly",
  "DL Akun Manager · Tes Notifikasi": "DL Akun Manager · Notification Test",
  "Notifikasi balasan AI telah diaktifkan": "AI reply notifications are enabled",
  "Aktifkan setidaknya salah satu dari \"Notifikasi popup sistem\" atau \"Suara notifikasi\"": "Enable at least one of \"System popup notifications\" or \"Notification sound\"",
  "Izin notifikasi sistem belum diberikan, izinkan \"DL Akun Manager\" mengirim notifikasi di pengaturan sistem": "System notification permission not granted. Allow \"DL Akun Manager\" to send notifications in system settings",
  "[Balasan gambar/lampiran diterima]": "[Image/attachment reply received]",
  "Balasan baru diterima": "New reply received",
  "Sesi login kedaluwarsa, silakan login ulang di dashboard atau beralih ke akun lain yang tersedia": "Session expired. Sign in again from the dashboard or switch to another available account",
  "Kuota akun saat ini habis, disarankan beralih ke akun lain yang tersedia di dashboard": "This account's quota is depleted. Switch to another available account from the dashboard",
  "Cookie kedaluwarsa, segera segarkan atau login ulang": "Cookie expired. Refresh it or sign in again soon",
  "Cookie akan kedaluwarsa dalam 24 jam, disarankan memperbarui lebih awal": "Cookie expires within 24 hours. Renew it early",
  // v0.6.3-ID: pesan error Rust sinkronisasi (sudah Bahasa Indonesia di sumber) -> English.
  "Isi cadangan sinkronisasi tidak boleh kosong": "Sync backup content must not be empty",
  "File cadangan sinkronisasi terlalu besar": "Sync backup file is too large",
  "Format cadangan sinkronisasi tidak valid, pastikan memakai file terenkripsi .dlam": "Invalid sync backup format, make sure to use an encrypted .dlam file",
  "Versi cadangan sinkronisasi tidak didukung": "Unsupported sync backup version",
  "Algoritma enkripsi tidak didukung": "Unsupported encryption algorithm",
  "Parameter enkripsi cadangan sinkronisasi tidak valid": "Invalid sync backup encryption parameters",
  "Data cadangan sinkronisasi rusak (salt)": "Sync backup data is corrupted (salt)",
  "Data cadangan sinkronisasi rusak (nonce)": "Sync backup data is corrupted (nonce)",
  "Data cadangan sinkronisasi rusak (ciphertext)": "Sync backup data is corrupted (ciphertext)",
  "Panjang nonce cadangan sinkronisasi tidak valid": "Invalid sync backup nonce length",
  "Gagal menginisialisasi dekripsi": "Failed to initialize decryption",
  "Kata sandi salah atau file cadangan rusak": "Wrong passphrase or backup file is corrupted",
  "Gagal mengurai isi cadangan sinkronisasi": "Failed to parse sync backup content",
  "Masukkan alamat sinkronisasi LAN yang valid (mis. 192.168.1.10:52345)": "Enter a valid LAN sync address (e.g. 192.168.1.10:52345)",
  "Hanya alamat IPv4 LAN yang didukung": "Only LAN IPv4 addresses are supported",
  "Demi keamanan, sinkronisasi LAN hanya mengizinkan alamat IPv4 internal atau lokal": "For security, LAN sync only allows internal or local IPv4 addresses",
  "Nomor port sinkronisasi tidak valid": "Invalid sync port number",
  "Format string sinkronisasi relay tidak valid": "Invalid relay sync string format",
  "Nama file GitHub Gist hanya boleh satu tingkat (mis. dlam-sync.dlam)": "GitHub Gist filename must be a single-level filename (e.g. dlam-sync.dlam)",
  "Hanya halaman pengelola akun yang dapat mengekspor cadangan sinkronisasi": "Only the account manager page can export sync backups",
  "Hanya halaman pengelola akun yang dapat menyimpan cadangan sinkronisasi": "Only the account manager page can save sync backups",
  "Nama file cadangan tidak valid (harus .dlam)": "Invalid backup filename (must be .dlam)",
  "Platform ini tidak mendukung membuka folder lokal": "This platform does not support opening the local folder",
  // v0.6.4-ID: pesan guard (Rust sudah Indonesia) -> English.
  "Hanya halaman pengelola akun yang dapat keluar dari akun ChatGPT Dot": "Only the account manager page can log out of the ChatGPT Dot account",
  "Hanya halaman pengelola akun yang dapat keluar dari akun Xiaodou": "Only the account manager page can log out of the Xiaodou account",
  "Hanya halaman pengelola akun yang dapat masuk ke akun Xiaodou": "Only the account manager page can log in to the Xiaodou account",
  "Hanya halaman pengelola akun yang dapat melihat aturan adaptasi situs": "Only the account manager page can view site adaptation rules",
  "Hanya halaman pengelola akun yang dapat melihat status pendamping browser": "Only the account manager page can view the browser companion status",
  "Hanya halaman pengelola akun yang dapat melihat status saluran pesan": "Only the account manager page can view the message channel status",
  "Hanya halaman pengelola akun yang dapat memanaskan akun": "Only the account manager page can warm up the account",
  "Hanya halaman pengelola akun yang dapat memanggil sinkronisasi pindai kode": "Only the account manager page can call QR-code sync",
  "Hanya halaman pengelola akun yang dapat membaca cache media": "Only the account manager page can read the media cache",
  "Hanya halaman pengelola akun yang dapat membatalkan operasi catatan AI": "Only the account manager page can cancel the AI note operation",
  "Hanya halaman pengelola akun yang dapat membatalkan penantian browser": "Only the account manager page can cancel the browser wait",
  "Hanya halaman pengelola akun yang dapat membatalkan penantian login ChatGPT Dot": "Only the account manager page can cancel the ChatGPT Dot login wait",
  "Hanya halaman pengelola akun yang dapat membersihkan cache akun": "Only the account manager page can clear the account cache",
  "Hanya halaman pengelola akun yang dapat membuat kode konfigurasi sinkronisasi cloud": "Only the account manager page can create a cloud sync configuration code",
  "Hanya halaman pengelola akun yang dapat membuat obrolan grup": "Only the account manager page can create a group chat",
  "Hanya halaman pengelola akun yang dapat membuka direktori ekstensi browser": "Only the account manager page can open the browser extension directory",
  "Hanya halaman pengelola akun yang dapat membuka folder unduhan": "Only the account manager page can open the downloads folder",
  "Hanya halaman pengelola akun yang dapat membuka jendela autentikasi Xiaodou": "Only the account manager page can open the Xiaodou auth window",
  "Hanya halaman pengelola akun yang dapat memeriksa status pindai kode WeChat": "Only the account manager page can check the WeChat QR-code scan status",
  "Hanya halaman pengelola akun yang dapat memeriksa status pindai kode Xiaodou": "Only the account manager page can check the Xiaodou QR-code scan status",
  "Hanya halaman pengelola akun yang dapat memulai login Cue": "Only the account manager page can start the Cue login",
  "Hanya halaman pengelola akun yang dapat memulai login Hark": "Only the account manager page can start the Hark login",
  "Hanya halaman pengelola akun yang dapat memulai login otorisasi ChatGPT Dot": "Only the account manager page can start the ChatGPT Dot authorization login",
  "Hanya halaman pengelola akun yang dapat memulai login pindai kode Xiaodou": "Only the account manager page can start the Xiaodou QR-code login",
  "Hanya halaman pengelola akun yang dapat memulai pengikatan pindai kode WeChat": "Only the account manager page can start the WeChat QR-code binding",
  "Hanya halaman pengelola akun yang dapat memulai percakapan baru": "Only the account manager page can start a new conversation",
  "Hanya halaman pengelola akun yang dapat memulai percakapan baru Cue": "Only the account manager page can start a new Cue conversation",
  "Hanya halaman pengelola akun yang dapat memulai topik baru": "Only the account manager page can start a new topic",
  "Hanya halaman pengelola akun yang dapat menambahkan situs kustom": "Only the account manager page can add a custom site",
  "Hanya halaman pengelola akun yang dapat menangani otorisasi obrolan grup": "Only the account manager page can handle group chat authorization",
  "Hanya halaman pengelola akun yang dapat menangani otorisasi obrolan pribadi": "Only the account manager page can handle private chat authorization",
  "Hanya halaman pengelola akun yang dapat menangani permintaan catatan AI": "Only the account manager page can handle AI note requests",
  "Hanya halaman pengelola akun yang dapat menarik node langganan": "Only the account manager page can pull subscription nodes",
  "Hanya halaman pengelola akun yang dapat menarik sinkronisasi LAN": "Only the account manager page can pull LAN sync",
  "Hanya halaman pengelola akun yang dapat menarik sinkronisasi WebDAV": "Only the account manager page can pull WebDAV sync",
  "Hanya halaman pengelola akun yang dapat menarik sinkronisasi cloud": "Only the account manager page can pull cloud sync",
  "Hanya halaman pengelola akun yang dapat mendeteksi latensi proxy": "Only the account manager page can detect proxy latency",
  "Hanya halaman pengelola akun yang dapat mengaktifkan sinkronisasi LAN": "Only the account manager page can enable LAN sync",
  "Hanya halaman pengelola akun yang dapat mengaktifkan sinkronisasi relay terenkripsi": "Only the account manager page can enable encrypted relay sync",
  "Hanya halaman pengelola akun yang dapat mengalihkan diagnosis tangkapan paket protokol": "Only the account manager page can toggle protocol packet capture diagnostics",
  "Hanya halaman pengelola akun yang dapat mengalihkan izin Buku Catatan AI": "Only the account manager page can toggle AI Notebook permission",
  "Hanya halaman pengelola akun yang dapat mengalihkan mode obrolan pribadi ringan": "Only the account manager page can toggle lightweight private chat mode",
  "Hanya halaman pengelola akun yang dapat mengalihkan mode ringan secara massal": "Only the account manager page can bulk toggle lightweight mode",
  "Hanya halaman pengelola akun yang dapat mengalihkan obrolan grup": "Only the account manager page can switch group chats",
  "Hanya halaman pengelola akun yang dapat mengalihkan tema aplikasi": "Only the account manager page can switch the app theme",
  "Hanya halaman pengelola akun yang dapat mengalihkan topik percakapan": "Only the account manager page can switch conversation topics",
  "Hanya halaman pengelola akun yang dapat mengatur ulang aturan adaptasi situs": "Only the account manager page can reset site adaptation rules",
  "Hanya halaman pengelola akun yang dapat mengatur ulang sesi terikat anggota": "Only the account manager page can reset member-bound sessions",
  "Hanya halaman pengelola akun yang dapat mengedit obrolan grup": "Only the account manager page can edit the group chat",
  "Hanya halaman pengelola akun yang dapat mengekspor catatan": "Only the account manager page can export notes",
  "Hanya halaman pengelola akun yang dapat mengekspor log tangkapan paket protokol": "Only the account manager page can export the protocol packet capture log",
  "Hanya halaman pengelola akun yang dapat mengekspor riwayat percakapan": "Only the account manager page can export conversation history",
  "Hanya halaman pengelola akun yang dapat mengelola anggota API / CLI": "Only the account manager page can manage API / CLI members",
  "Hanya halaman pengelola akun yang dapat menghapus anggota API / CLI": "Only the account manager page can delete API / CLI members",
  "Hanya halaman pengelola akun yang dapat menghapus catatan": "Only the account manager page can delete notes",
  "Hanya halaman pengelola akun yang dapat menghapus kumpulan proxy": "Only the account manager page can delete the proxy pool",
  "Hanya halaman pengelola akun yang dapat menghapus obrolan grup": "Only the account manager page can delete the group chat",
  "Hanya halaman pengelola akun yang dapat menghapus riwayat obrolan grup": "Only the account manager page can delete group chat history",
  "Hanya halaman pengelola akun yang dapat menghapus saluran pesan": "Only the account manager page can delete the message channel",
  "Hanya halaman pengelola akun yang dapat menghapus situs kustom": "Only the account manager page can delete custom sites",
  "Hanya halaman pengelola akun yang dapat menghapus templat prompt": "Only the account manager page can delete prompt templates",
  "Hanya halaman pengelola akun yang dapat menghapus topik riwayat": "Only the account manager page can delete history topics",
  "Hanya halaman pengelola akun yang dapat menghentikan balasan obrolan pribadi": "Only the account manager page can stop private chat replies",
  "Hanya halaman pengelola akun yang dapat menghentikan berbagi sinkronisasi": "Only the account manager page can stop sync sharing",
  "Hanya halaman pengelola akun yang dapat mengimpor Cookie": "Only the account manager page can import cookies",
  "Hanya halaman pengelola akun yang dapat mengimpor cadangan sinkronisasi": "Only the account manager page can import the sync backup",
  "Hanya halaman pengelola akun yang dapat mengimpor kode konfigurasi sinkronisasi cloud": "Only the account manager page can import a cloud sync configuration code",
  "Hanya halaman pengelola akun yang dapat mengimpor kredensial Cue": "Only the account manager page can import Cue credentials",
  "Hanya halaman pengelola akun yang dapat mengimpor kredensial otorisasi ChatGPT Dot": "Only the account manager page can import ChatGPT Dot authorization credentials",
  "Hanya halaman pengelola akun yang dapat mengirim kode verifikasi SMS Xiaodou": "Only the account manager page can send the Xiaodou SMS verification code",
  "Hanya halaman pengelola akun yang dapat mengirim pesan obrolan grup": "Only the account manager page can send group chat messages",
  "Hanya halaman pengelola akun yang dapat mengirim pesan obrolan pribadi": "Only the account manager page can send private chat messages",
  "Hanya halaman pengelola akun yang dapat mengirim pesan obrolan pribadi Cue": "Only the account manager page can send Cue private chat messages",
  "Hanya halaman pengelola akun yang dapat mengonfigurasi kumpulan proxy": "Only the account manager page can configure the proxy pool",
  "Hanya halaman pengelola akun yang dapat mengonfigurasi pendamping browser": "Only the account manager page can configure the browser companion",
  "Hanya halaman pengelola akun yang dapat mengonfigurasi proxy jalur depan global": "Only the account manager page can configure the global front-line proxy",
  "Hanya halaman pengelola akun yang dapat mengonfigurasi sinkronisasi otomatis WebDAV": "Only the account manager page can configure automatic WebDAV sync",
  "Hanya halaman pengelola akun yang dapat mengonfigurasi sinkronisasi otomatis cloud": "Only the account manager page can configure automatic cloud sync",
  "Hanya halaman pengelola akun yang dapat mengontrol jendela utama": "Only the account manager page can control the main window",
  "Hanya halaman pengelola akun yang dapat mengubah mode kolaborasi": "Only the account manager page can change the collaboration mode",
  "Hanya halaman pengelola akun yang dapat mengubah pengaturan aplikasi": "Only the account manager page can change app settings",
  "Hanya halaman pengelola akun yang dapat mengubah rasio zoom": "Only the account manager page can change the zoom ratio",
  "Hanya halaman pengelola akun yang dapat mengubah urutan akun": "Only the account manager page can change the account order",
  "Hanya halaman pengelola akun yang dapat menguji kecepatan kumpulan proxy": "Only the account manager page can test the proxy pool speed",
  "Hanya halaman pengelola akun yang dapat menguji koneksi proxy": "Only the account manager page can test the proxy connection",
  "Hanya halaman pengelola akun yang dapat menguji notifikasi": "Only the account manager page can test notifications",
  "Hanya halaman pengelola akun yang dapat menguji sinkronisasi WebDAV": "Only the account manager page can test WebDAV sync",
  "Hanya halaman pengelola akun yang dapat menguji sinkronisasi cloud": "Only the account manager page can test cloud sync",
  "Hanya halaman pengelola akun yang dapat mengulangi balasan obrolan pribadi": "Only the account manager page can repeat private chat replies",
  "Hanya halaman pengelola akun yang dapat mengulangi pesan obrolan grup": "Only the account manager page can repeat group chat messages",
  "Hanya halaman pengelola akun yang dapat mengunggah sinkronisasi WebDAV": "Only the account manager page can upload WebDAV sync",
  "Hanya halaman pengelola akun yang dapat mengunggah sinkronisasi cloud": "Only the account manager page can upload cloud sync",
  "Hanya halaman pengelola akun yang dapat menyalin Cookie": "Only the account manager page can copy cookies",
  "Hanya halaman pengelola akun yang dapat menyegarkan akun": "Only the account manager page can refresh the account",
  "Hanya halaman pengelola akun yang dapat menyegarkan sesi proxy": "Only the account manager page can refresh the proxy session",
  "Hanya halaman pengelola akun yang dapat menyimpan aturan adaptasi situs": "Only the account manager page can save site adaptation rules",
  "Hanya halaman pengelola akun yang dapat menyimpan catatan": "Only the account manager page can save notes",
  "Hanya halaman pengelola akun yang dapat menyimpan konfigurasi pengetahuan obrolan grup": "Only the account manager page can save the group chat knowledge configuration",
  "Hanya halaman pengelola akun yang dapat menyimpan konfigurasi saluran pesan": "Only the account manager page can save the message channel configuration",
  "Hanya halaman pengelola akun yang dapat menyimpan konteks obrolan grup": "Only the account manager page can save the group chat context",
  "Hanya halaman pengelola akun yang dapat menyimpan lampiran": "Only the account manager page can save attachments",
  "Hanya halaman pengelola akun yang dapat menyimpan templat prompt": "Only the account manager page can save prompt templates",
  "Hanya halaman pengelola akun yang dapat menyinkronkan balasan obrolan grup": "Only the account manager page can sync group chat replies",
  "Hanya halaman pengelola akun yang dapat menyinkronkan status login Xiaodou": "Only the account manager page can sync the Xiaodou login status",
  // v0.6.4-ID: pesan Periksa pembaruan (updater.rs sudah Indonesia) -> English.
  "Alamat pembaruan tidak memiliki nama host": "The update URL has no host",
  "Alamat tautan tidak valid": "The link URL is invalid",
  "Alamat unduhan IPA versi baru sudah dibuka di Safari, setelah diunduh silakan instal menimpa lewat alat self-sign": "The new IPA download URL has been opened in Safari; after downloading, install it over the current app with a self-signing tool",
  "Alamat unduhan paket pembaruan tidak valid": "The update package download URL is invalid",
  "Citra DMG sudah dibuka, seret aplikasi ke Applications untuk menyelesaikan instalasi pengganti": "The DMG image is open; drag the app into Applications to finish the replacement install",
  "Direktori aplikasi saat ini tidak memiliki izin tulis, direktori versi baru sudah dibuka, silakan seret secara manual untuk mengganti": "The current app directory is not writable; the new version directory is open, drag it manually to replace it",
  "Format paket instalasi Windows tidak didukung": "Windows installer package format is not supported",
  "Gagal mengekstrak arsip pembaruan": "Failed to extract the update archive",
  "Hanya tautan HTTPS yang didukung": "Only HTTPS links are supported",
  "Jalur paket pembaruan tidak wajar": "The update package path looks suspicious",
  "Memeriksa keutuhan paket pembaruan...": "Verifying the update package…",
  "Memulai program instalasi...": "Starting the installer…",
  "Mengekstrak aplikasi versi baru...": "Extracting the new app…",
  "Menghubungkan ke server unduhan...": "Connecting to the download server…",
  "Mengunduh paket pembaruan...": "Downloading the update package…",
  "Paket pembaruan hanya boleh diunduh lewat HTTPS": "The update package may only be downloaded over HTTPS",
  "Paket pembaruan sudah diunduh dan file dibuka": "The update package has been downloaded and the file is open",
  "Pembaruan siap, aplikasi sedang dimulai ulang...": "Update ready, the app is restarting…",
  "Program instalasi sudah dimulai, aplikasi keluar untuk menyelesaikan penggantian...": "The installer has started; the app is exiting to complete the replacement…",
  "Repositori ini belum menerbitkan versi GitHub Release apa pun.": "This repository has not published any GitHub Release yet.",
  "Respons pembaruan dialihkan ke alamat non-HTTPS": "The update response redirected to a non-HTTPS address",
  "Respons unduhan dialihkan ke alamat non-HTTPS": "The download response redirected to a non-HTTPS address",
  "Saat ini dalam mode pengembangan, versi baru sudah diekstrak ke direktori, silakan ganti secara manual": "Running in development mode; the new version was extracted to a directory, replace it manually",
  "Sudah ada tugas pembaruan yang sedang berjalan": "An update task is already running",
  "Tidak dapat menemukan direktori aplikasi saat ini": "Cannot find the current app directory",
  "Verifikasi SHA-256 paket pembaruan gagal, silakan coba lagi": "SHA-256 verification of the update package failed, please try again",
};

const BACKEND_EXACT_ID: Readonly<Record<string, string>> = {
  "每日上限": "Batas harian",
  "每月上限": "Batas bulanan",
  "周限额": "Batas mingguan",
  "5小时": "5 jam",
  "每日": "Harian",
  "月上限": "Bulanan",
  "额外": "Tambahan",
  "额外的使用额度": "Kuota penggunaan tambahan",
  "基础额度": "Kuota dasar",
  "订阅版": "Berlangganan",
  "赠送版": "Hadiah",
  "免费版": "Gratis",
  "无限额度": "Tanpa batas",
  "额度充足": "Kuota mencukupi",
  "额度偏低": "Kuota rendah",
  "额度已用尽": "Kuota habis",
  "已用尽": "Habis",
  "已满": "Penuh",
  "用尽": "Habis",
  "从不过期": "Tidak pernah kedaluwarsa",
  "正在同步额度…": "Menyinkronkan kuota…",
  "协议已连接": "Terhubung",
  "Hark 额度": "Kuota Hark",
  "Hark 用量": "Penggunaan Hark",
  "套餐": "Paket",
  "周": "Mingguan",
};

const BACKEND_PATTERN_RULES: ReadonlyArray<readonly [RegExp, (...args: string[]) => string]> = [
  [/^(.+?)\s*·\s*每日$/, (_, p) => `${tBackend(p)} · Daily`],
  [/^(.+?)\s*·\s*每月$/, (_, p) => `${tBackend(p)} · Monthly`],
  [/^(?:已使用|已用)\s*(\d+(?:\.\d+)?)%$/, (_, pct) => `Used ${pct}%`],
  [/^已用\s*(.+?)\s*\/\s*(.+)$/, (_, u, total) => `Used ${u} / ${total}`],
  [/^(\d+(?:\.\d+)?)%（剩余\s*(.+?)）$/, (_, pct, rem) => `${pct}% (${rem} left)`],
  [/^剩余\s*(\d+(?:\.\d+)?)%$/, (_, pct) => `${pct}% left`],
  [/^剩余(?:额度)?\s*(.+)$/, (_, rem) => `${rem} left`],
  [/^余\s*(.+?)\s*积分$/, (_, rem) => `${rem} credits left`],
  [/^余\s*(.+)$/, (_, rem) => `${rem} left`],
  [/^(.+?)\s*积分$/, (_, n) => `${n} credits`],
  [/^Credits 余额\s*(.+)$/, (_, bal) => `Credits: ${bal}`],
  [/^当前\s*(.+?)\s*\/\s*(.+)$/, (_, cur, max) => `${cur} / ${max}`],
  [/^今天\s*(.+?)\s*重置$/, (_, tm) => `Resets today ${tm}`],
  [/^明天\s*(.+?)\s*重置$/, (_, tm) => `Resets tomorrow ${tm}`],
  [/^(?:将在\s*)?(\d{4})年(\d{1,2})月(\d{1,2})日(?:\s*([0-9:]+))?\s*重置$/, (_, y, m, d, tm) => (tm ? `Resets ${y}-${m}-${d} ${tm}` : `Resets ${y}-${m}-${d}`)],
  [/^(?:将在\s*)?(\d{1,2})月(\d{1,2})日(?:\s*([0-9:]+))?\s*重置$/, (_, m, d, tm) => (tm ? `Resets ${m}/${d} ${tm}` : `Resets ${m}/${d}`)],
  [/^(?:每周限额将在|周限额重置时间[:：]?|将在)\s*(.+?)\s*重置$/, (_, val) => `Resets ${val}`],
  [/^(?:每周限额将在|周限额重置时间[:：]?|将在)\s*(.+)$/, (_, val) => `Resets ${val}`],
  [/^约\s*(\d+)\s*天后重置$/, (_, d) => `Resets in ~${d}d`],
  [/^约\s*(\d+)\s*小时\s*(\d+)\s*分\s*后重置$/, (_, h, m) => `Resets in ~${h}h ${m}m`],
  [/^约\s*(\d+)\s*小时后重置$/, (_, h) => `Resets in ~${h}h`],
  [/^约\s*(\d+)\s*分钟后重置$/, (_, m) => `Resets in ~${m}m`],
  [/^(.+?)\s*重置$/, (_, tm) => `Resets ${tm}`],
  [/^周期[:：]\s*(.+)$/, (_, period) => `Period: ${period}`],
  [/^有效期至\s*(.+)$/, (_, d) => `Valid until ${d}`],
  [/^(.+?)额度$/, (_, name) => `${tBackend(name)} quota`],
  [/^(.+?)（HTTP\s*(\d+)）$/, (_, msg, code) => `${tBackend(msg)} (HTTP ${code})`],
  [/^(.+?)\s*\(HTTP\s*(\d+)\)$/, (_, msg, code) => `${tBackend(msg)} (HTTP ${code})`],
  [/^Gagal mengirim notifikasi tes[:：]\s*(.*)$/, (_, err) => `Failed to send test notification: ${tBackend(err)}`],
  [/^Gagal membuat paket terenkripsi[:：]\s*(.*)$/, (_, err) => `Failed to create encrypted package: ${tBackend(err)}`],
  [/^Gagal menyimpan file cadangan[:：]\s*(.*)$/, (_, err) => `Failed to save backup file: ${tBackend(err)}`],
  // v0.6.4-ID: pesan Periksa pembaruan bertemplate (updater.rs) -> English.
  [/^Gagal\ membaca\ data\ unduhan[:：]\s*(.*)$/, (_, err) => `Failed to read download data: ${tBackend(err)}`],
  [/^Gagal\ membaca\ isi\ respons\ pembaruan[:：]\s*(.*)$/, (_, err) => `Failed to read the update response body: ${tBackend(err)}`],
  [/^Gagal\ membuat\ direktori\ ekstraksi[:：]\s*(.*)$/, (_, err) => `Failed to create the extraction directory: ${tBackend(err)}`],
  [/^Gagal\ membuat\ direktori\ pembaruan[:：]\s*(.*)$/, (_, err) => `Failed to create the update directory: ${tBackend(err)}`],
  [/^Gagal\ membuat\ klien\ jaringan[:：]\s*(.*)$/, (_, err) => `Failed to create the network client: ${tBackend(err)}`],
  [/^Gagal\ membuka\ direktori\ versi\ baru[:：]\s*(.*)$/, (_, err) => `Failed to open the new version directory: ${tBackend(err)}`],
  [/^Gagal\ membuka\ file\ pembaruan[:：]\s*(.*)$/, (_, err) => `Failed to open the update file: ${tBackend(err)}`],
  [/^Gagal\ membuka\ paket\ instalasi\ DMG[:：]\s*(.*)$/, (_, err) => `Failed to open the DMG installer package: ${tBackend(err)}`],
  [/^Gagal\ memindai\ direktori\ hasil\ ekstraksi[:：]\s*(.*)$/, (_, err) => `Failed to scan the extracted directory: ${tBackend(err)}`],
  [/^Gagal\ memulai\ program\ instalasi[:：]\s*(.*)$/, (_, err) => `Failed to start the installer: ${tBackend(err)}`],
  [/^Gagal\ memulai\ proses\ pembaruan\ pengganti[:：]\s*(.*)$/, (_, err) => `Failed to start the replacement update process: ${tBackend(err)}`],
  [/^Gagal\ mendapatkan\ direktori\ cache[:：]\s*(.*)$/, (_, err) => `Failed to get the cache directory: ${tBackend(err)}`],
  [/^Gagal\ mengunduh\ paket\ pembaruan[:：]\s*(.*)$/, (_, err) => `Failed to download the update package: ${tBackend(err)}`],
  [/^Gagal\ mengurai\ informasi\ pembaruan[:：]\s*(.*)$/, (_, err) => `Failed to parse update information: ${tBackend(err)}`],
  [/^Gagal\ menyegarkan\ cache[:：]\s*(.*)$/, (_, err) => `Failed to refresh the cache: ${tBackend(err)}`],
  [/^Gagal\ menyimpan\ paket\ pembaruan[:：]\s*(.*)$/, (_, err) => `Failed to save the update package: ${tBackend(err)}`],
  [/^Gagal\ memanggil\ tar\ untuk\ mengekstrak[:：]\s*(.*)$/, (_, err) => `Failed to call tar to extract: ${tBackend(err)}`],
  [/^Permintaan\ jaringan\ pemeriksaan\ pembaruan\ gagal[:：]\s*(.*)$/, (_, err) => `Update check network request failed: ${tBackend(err)}`],
  [/^Tugas\ ekstraksi\ terputus[:：]\s*(.*)$/, (_, err) => `Extraction task interrupted: ${tBackend(err)}`],
  [/^Gagal mengunduh paket pembaruan \(HTTP (\d+)\)$/, (_, code) => `Failed to download the update package (HTTP ${code})`],
  [/^Host sumber pembaruan tidak didukung[:：]\s*(.*)$/, (_, host) => `Update source host not supported: ${host}`],
  [/^Pemeriksaan pembaruan gagal \(GitHub API HTTP (\d+)\)$/, (_, code) => `Update check failed (GitHub API HTTP ${code})`],
];
const BACKEND_PATTERN_ID: ReadonlyArray<readonly [RegExp, (...args: string[]) => string]> = [
  [/^(.+?)\s*·\s*每日$/, (_, p) => `${tBackend(p)} · Harian`],
  [/^(.+?)\s*·\s*每月$/, (_, p) => `${tBackend(p)} · Bulanan`],
  [/^(?:已使用|已用)\s*(\d+(?:\.\d+)?)%$/, (_, pct) => `Terpakai ${pct}%`],
  [/^已用\s*(.+?)\s*\/\s*(.+)$/, (_, u, total) => `Terpakai ${u} / ${total}`],
  [/^(\d+(?:\.\d+)?)%（剩余\s*(.+?)）$/, (_, pct, rem) => `${pct}% (sisa ${rem})`],
  [/^剩余\s*(\d+(?:\.\d+)?)%$/, (_, pct) => `Sisa ${pct}%`],
  [/^剩余(?:额度)?\s*(.+)$/, (_, rem) => `Sisa ${rem}`],
  [/^余\s*(.+?)\s*积分$/, (_, rem) => `Sisa ${rem} kredit`],
  [/^余\s*(.+)$/, (_, rem) => `Sisa ${rem}`],
  [/^(.+?)\s*积分$/, (_, n) => `${n} kredit`],
  [/^Credits 余额\s*(.+)$/, (_, bal) => `Kredit: ${bal}`],
  [/^当前\s*(.+?)\s*\/\s*(.+)$/, (_, cur, max) => `${cur} / ${max}`],
  [/^今天\s*(.+?)\s*重置$/, (_, tm) => `Reset hari ini ${tm}`],
  [/^明天\s*(.+?)\s*重置$/, (_, tm) => `Reset besok ${tm}`],
  [/^(?:将在\s*)?(\d{4})年(\d{1,2})月(\d{1,2})日(?:\s*([0-9:]+))?\s*重置$/, (_, y, m, d, tm) => (tm ? `Reset ${y}-${m}-${d} ${tm}` : `Reset ${y}-${m}-${d}`)],
  [/^(?:将在\s*)?(\d{1,2})月(\d{1,2})日(?:\s*([0-9:]+))?\s*重置$/, (_, m, d, tm) => (tm ? `Reset ${m}/${d} ${tm}` : `Reset ${m}/${d}`)],
  [/^(?:每周限额将在|周限额重置时间[:：]?|将在)\s*(.+?)\s*重置$/, (_, val) => `Reset ${val}`],
  [/^(?:每周限额将在|周限额重置时间[:：]?|将在)\s*(.+)$/, (_, val) => `Reset ${val}`],
  [/^约\s*(\d+)\s*天后重置$/, (_, d) => `Reset sekitar ${d} hari lagi`],
  [/^约\s*(\d+)\s*小时\s*(\d+)\s*分\s*后重置$/, (_, h, m) => `Reset sekitar ${h} jam ${m} menit lagi`],
  [/^约\s*(\d+)\s*小时后重置$/, (_, h) => `Reset sekitar ${h} jam lagi`],
  [/^约\s*(\d+)\s*分钟后重置$/, (_, m) => `Reset sekitar ${m} menit lagi`],
  [/^(.+?)\s*重置$/, (_, tm) => `Reset ${tm}`],
  [/^周期[:：]\s*(.+)$/, (_, period) => `Periode: ${period}`],
  [/^有效期至\s*(.+)$/, (_, d) => `Berlaku hingga ${d}`],
  [/^(.+?)额度$/, (_, name) => `Kuota ${tBackend(name)}`],
  [/^(.+?)（HTTP\s*(\d+)）$/, (_, msg, code) => `${tBackend(msg)} (HTTP ${code})`],
  [/^(.+?)\s*\(HTTP\s*(\d+)\)$/, (_, msg, code) => `${tBackend(msg)} (HTTP ${code})`],
];

export function tBackend(source: string): string {
  if (!source) return source;
  // Pesan backend baru sudah berbahasa Indonesia; untuk pengguna English,
  // terjemahkan dulu lewat peta Indonesia -> English di bawah.
  if (language === "en" && Object.hasOwn(BACKEND_EXACT_EN, source.trim())) {
    return BACKEND_EXACT_EN[source.trim()];
  }
  if (!CJK_RE.test(source)) {
    return source;
  }
  const trimmed = source.trim();
  const localized = lookup(trimmed);
  if (localized !== undefined) {
    return localized;
  }
  if (language === "id") {
    if (Object.hasOwn(BACKEND_EXACT_ID, trimmed)) {
      return BACKEND_EXACT_ID[trimmed];
    }
    for (const [re, formatter] of BACKEND_PATTERN_ID) {
      const match = trimmed.match(re);
      if (match) {
        return formatter(...match);
      }
    }
  }
  if (Object.hasOwn(BACKEND_EXACT_EN, trimmed)) {
    return BACKEND_EXACT_EN[trimmed];
  }
  for (const [re, formatter] of BACKEND_PATTERN_RULES) {
    const match = trimmed.match(re);
    if (match) {
      return formatter(...match);
    }
  }
  return source;
}

export function tError(err: unknown): string {
  return tBackend(String(err));
}
