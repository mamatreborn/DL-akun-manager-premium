package com.dl.akunmanager

import android.app.Activity
import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.PersistableBundle
import android.provider.MediaStore
import android.provider.Settings
import androidx.browser.customtabs.CustomTabsClient
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.content.FileProvider
import androidx.webkit.ProfileStore
import androidx.webkit.WebViewFeature
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.Locale
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread

internal object AccountSessionLanguage {
    private const val PREFS_NAME = "dl.akunmanager_ui_prefs"
    private const val PREF_LANGUAGE_KEY = "ui_language"
    private const val PREF_ENGLISH_KEY = "ui_english"

    @Volatile
    var language: String = fromLocale(Locale.getDefault().language)

    // Mandarin dihapus (v0.6.2-ID): hanya "en" dan "id", default "id".
    private fun fromLocale(code: String): String = when (code) {
        "en" -> "en"
        else -> "id"
    }

    fun init(context: Context) {
        val appCtx = context.applicationContext
        val prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        language = when {
            prefs.contains(PREF_LANGUAGE_KEY) -> prefs.getString(PREF_LANGUAGE_KEY, language)?.takeIf { it == "en" || it == "id" } ?: "id"
            prefs.contains(PREF_ENGLISH_KEY) -> if (prefs.getBoolean(PREF_ENGLISH_KEY, false)) "en" else "id"
            else -> {
                // Migrasi sekali dari prefs lama (maam_ui_prefs).
                val legacy = appCtx.getSharedPreferences("maam_ui_prefs", Context.MODE_PRIVATE)
                when {
                    legacy.contains(PREF_LANGUAGE_KEY) -> legacy.getString(PREF_LANGUAGE_KEY, null)?.takeIf { it == "en" || it == "id" } ?: "id"
                    legacy.contains(PREF_ENGLISH_KEY) -> if (legacy.getBoolean(PREF_ENGLISH_KEY, false)) "en" else "id"
                    else -> fromLocale(Locale.getDefault().language)
                }
            }
        }
    }

    fun setLanguage(context: Context, value: String) {
        language = value
        context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(PREF_LANGUAGE_KEY, value)
            .apply()
    }

    fun setEnglish(context: Context, value: Boolean) {
        setLanguage(context, if (value) "en" else "id")
    }

    fun text(english: String, indonesian: String = english): String = when (language) {
        "id" -> indonesian
        else -> english
    }

    fun localizeTitle(raw: String): String {
        return when (language) {
            "id" -> raw
                .replace("小豆 · 豆包", "Xiaodou · Doubao")
                .replace("小豆", "Xiaodou")
                .replace("已登录账号", "Akun yang sudah login")
            "en" -> raw
                .replace("小豆 · 豆包", "Xiaodou · Doubao")
                .replace("小豆", "Xiaodou")
                .replace("已登录账号", "Signed-in account")
            else -> raw
        }
    }
}

@InvokeArg
class UiLanguageArgs {
    var language: String = ""
    var english: Boolean = false
}

@InvokeArg
class SubscribeEventsArgs {
    lateinit var channel: Channel
}

@InvokeArg
class SwitchableAccountArg {
    var providerId: String = ""
    var uuid: String = ""
    var alias: String = ""
}

@InvokeArg
class OpenSessionArgs {
    var providerId: String = ""
    var providerName: String = ""
    var uuid: String = ""
    var alias: String = ""
    var autoAlias: Boolean = false
    var entryUrl: String = ""
    var allowedHosts: Array<String> = emptyArray()
    var proxyUrl: String? = null
    var timezone: String? = null
    var timezoneInitScript: String? = null
    var switchSeq: Long = 0L
    var viewInstanceId: Long = 0L
    var isColdStart: Boolean = false
    // v0.6.4-ID: daftar akun untuk dialog Ganti Akun di webview native.
    var switchableAccounts: Array<SwitchableAccountArg> = emptyArray()
}

@InvokeArg
class UpdateTitleArgs {
    var switchSeq: Long = 0L
    var title: String = ""
}

@InvokeArg
class CloseSessionArgs {
    var switchSeq: Long = 0L
}

@InvokeArg
class DeleteProfileArgs {
    var uuid: String = ""
}

@InvokeArg
class CopyProfileCookieArgs {
    var uuid: String = ""
    var url: String = ""
    var text: String? = null
}

@InvokeArg
class MobileCookieSpecArg {
    var name: String = ""
    var value: String = ""
    var domain: String = ""
    var path: String = "/"
    var secure: Boolean = true
    var httpOnly: Boolean = false
    var sameSite: String? = null
    var maxAgeSecs: Long? = null
}

@InvokeArg
class ImportProfileCookiesArgs {
    var uuid: String = ""
    var url: String = ""
    var cookies: Array<String> = emptyArray()
    var cookieSpecs: Array<MobileCookieSpecArg> = emptyArray()
}

@InvokeArg
class ExportProfileCookiesArgs {
    var uuid: String = ""
    var allowedHosts: Array<String> = emptyArray()
    var urls: Array<String> = emptyArray()
}

@InvokeArg
class OpenExternalUrlArgs {
    var url: String = ""
}

@InvokeArg
class FetchTextArgs {
    var url: String = ""
    var userAgent: String = ""
    var accept: String? = null
}

@InvokeArg
class HttpRequestArgs {
    var method: String = "GET"
    var url: String = ""
    var headers: Map<String, String>? = null
    var body: String? = null
}

@InvokeArg
class DownloadApkArgs {
    var url: String = ""
    var sha256: String? = null
    var filename: String = ""
    var userAgent: String = ""
}

@InvokeArg
class SaveToDownloadsArgs {
    var sourcePath: String = ""
    var fileName: String = ""
    var mimeType: String = ""
}

@TauriPlugin
class AccountSessionPlugin(private val activity: Activity) : Plugin(activity) {
    init {
        AccountSessionLanguage.init(activity)
    }

    @Volatile
    private var lastDownloadedUrl: String? = null

    @Volatile
    private var lastDownloadedPath: String? = null

    @Command
    fun setUiLanguage(invoke: Invoke) {
        val args = invoke.parseArgs(UiLanguageArgs::class.java)
        val language = when {
            args.language == "en" || args.language == "id" -> args.language
            args.english -> "en"
            else -> "id"
        }
        AccountSessionLanguage.setLanguage(activity, language)
        invoke.resolve(JSObject())
    }

    @Command
    fun subscribeEvents(invoke: Invoke) {
        val args = invoke.parseArgs(SubscribeEventsArgs::class.java)
        AccountSessionCoordinator.setEventChannel(args.channel)
        invoke.resolve(JSObject())
    }

    @Command
    fun checkCapabilities(invoke: Invoke) {
        activity.runOnUiThread {
            try {
                val supported = WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)
                val profiles = JSArray()
                if (supported) {
                    for (name in ProfileStore.getInstance().allProfileNames) {
                        profiles.put(name)
                    }
                }
                val ret = JSObject().apply {
                    put("multiProfileSupported", supported)
                    put("profileNames", profiles)
                }
                invoke.resolve(ret)
            } catch (t: Throwable) {
                invoke.reject(t.message ?: AccountSessionLanguage.text( "Failed to check Android WebView capabilities",  "Gagal memeriksa kemampuan Android WebView"))
            }
        }
    }

    @Command
    fun openAccountSession(invoke: Invoke) {
        try {
            val args = invoke.parseArgs(OpenSessionArgs::class.java)
            activity.runOnUiThread {
                try {
                    if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                        invoke.reject(AccountSessionLanguage.text( "System WebView does not support MULTI_PROFILE",  "WebView sistem tidak mendukung MULTI_PROFILE"))
                        return@runOnUiThread
                    }
                    if (args.isColdStart) {
                        val allNames = ProfileStore.getInstance().allProfileNames
                        if (!allNames.contains(args.uuid)) {
                            invoke.reject(AccountSessionLanguage.text( "Account profile does not exist",  "Profil akun tidak ada"))
                            return@runOnUiThread
                        }
                    }

                    val spec = AndroidAccountSessionSpec(
                        providerId = args.providerId,
                        providerName = args.providerName,
                        uuid = args.uuid,
                        alias = args.alias,
                        autoAlias = args.autoAlias,
                        entryUrl = args.entryUrl,
                        allowedHosts = args.allowedHosts.toList(),
                        timezone = args.timezone,
                        timezoneInitScript = args.timezoneInitScript,
                        proxyUrl = args.proxyUrl,
                        switchSeq = args.switchSeq,
                        viewInstanceId = args.viewInstanceId,
                        isColdStart = args.isColdStart,
                        // v0.6.4-ID: daftar akun untuk dialog Ganti Akun.
                        switchableAccounts = args.switchableAccounts.toList(),
                    )

                    val existing = AccountSessionCoordinator.beginSession(spec)
                    if (!AccountSessionCoordinator.isCurrent(spec.switchSeq, spec.viewInstanceId)) {
                        invoke.reject(AccountSessionLanguage.text( "Switch request expired",  "Permintaan beralih telah kedaluwarsa"))
                        return@runOnUiThread
                    }
                    if (existing != null && !existing.isFinishing && !existing.isDestroyed) {
                        existing.bindSessionSpec(spec)
                    } else {
                        val intent = Intent(activity, AccountWebActivity::class.java).apply {
                            addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
                        }
                        activity.startActivity(intent)
                    }
                    invoke.resolve(JSObject())
                } catch (t: Throwable) {
                    val detail = t.message ?: t.javaClass.simpleName
                    invoke.reject(AccountSessionLanguage.text( "Failed to open account session: $detail",  "Gagal membuka sesi akun: $detail"))
                }
            }
        } catch (t: Throwable) {
            val detail = t.message ?: t.javaClass.simpleName
            invoke.reject(AccountSessionLanguage.text( "Failed to open account session: $detail",  "Gagal membuka sesi akun: $detail"))
        }
    }

    @Command
    fun updateAccountTitle(invoke: Invoke) {
        val args = invoke.parseArgs(UpdateTitleArgs::class.java)
        activity.runOnUiThread {
            AccountSessionCoordinator.markCommittedAndReveal(args.switchSeq, args.title)
            invoke.resolve(JSObject())
        }
    }

    @Command
    fun closeActiveSession(invoke: Invoke) {
        val args = invoke.parseArgs(CloseSessionArgs::class.java)
        activity.runOnUiThread {
            val previous = AccountSessionCoordinator.currentActiveSpec()
            val act = AccountSessionCoordinator.invalidateAndClose(args.switchSeq)
            act?.closeAndFinishFromManager(keepPage = previous != null && args.switchSeq > previous.switchSeq)
            invoke.resolve(JSObject())
        }
    }

    @Command
    fun deleteProfile(invoke: Invoke) {
        val args = invoke.parseArgs(DeleteProfileArgs::class.java)
        activity.runOnUiThread {
            try {
                if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                    invoke.resolve(JSObject())
                    return@runOnUiThread
                }
                if (AccountSessionCoordinator.isUuidActive(args.uuid)) {
                    invoke.reject(AccountSessionLanguage.text( "Target profile view is still active",  "Tampilan profil target masih aktif"))
                    return@runOnUiThread
                }
                RecentAccountPages.discardProfile(args.uuid)
                val store = ProfileStore.getInstance()
                if (store.allProfileNames.contains(args.uuid)) {
                    val deleted = store.deleteProfile(args.uuid)
                    if (!deleted) {
                        invoke.reject(AccountSessionLanguage.text( "System profile is busy; retry after restart",  "Profil sistem sedang dipakai; coba lagi setelah restart"))
                        return@runOnUiThread
                    }
                }
                invoke.resolve(JSObject())
            } catch (t: Throwable) {
                invoke.reject(t.message ?: AccountSessionLanguage.text( "Failed to delete Android profile",  "Gagal menghapus profil Android"))
            }
        }
    }

    @Command
    fun copyProfileCookie(invoke: Invoke) {
        val args = invoke.parseArgs(CopyProfileCookieArgs::class.java)
        activity.runOnUiThread {
            try {
                val cookies = if (!args.text.isNullOrEmpty()) {
                    args.text!!
                } else {
                    if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                        invoke.reject(AccountSessionLanguage.text( "System WebView does not support MULTI_PROFILE",  "WebView sistem tidak mendukung MULTI_PROFILE"))
                        return@runOnUiThread
                    }
                    ProfileStore.getInstance().getProfile(args.uuid)
                        ?.cookieManager?.getCookie(args.url)
                }
                if (cookies.isNullOrEmpty()) {
                    invoke.reject(AccountSessionLanguage.text( "No cookies to copy yet. Please sign in first.",  "Belum ada Cookie yang bisa disalin untuk akun ini. Masuk dulu."))
                    return@runOnUiThread
                }
                val clipboard = activity.getSystemService(ClipboardManager::class.java)
                if (clipboard == null) {
                    invoke.reject(AccountSessionLanguage.text( "Failed to write to clipboard. Please retry.",  "Gagal menulis ke clipboard. Coba lagi."))
                    return@runOnUiThread
                }
                val clip = ClipData.newPlainText("Cookie", cookies)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    clip.description.extras = PersistableBundle().apply {
                        putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true)
                    }
                }
                clipboard.setPrimaryClip(clip)
                invoke.resolve(JSObject())
            } catch (error: Exception) {
                invoke.reject(AccountSessionLanguage.text( "Failed to copy cookies. Please retry later.",  "Gagal menyalin Cookie. Coba lagi nanti."))
            }
        }
    }

    @Command
    fun importProfileCookies(invoke: Invoke) {
        val args = invoke.parseArgs(ImportProfileCookiesArgs::class.java)
        activity.runOnUiThread {
            try {
                if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                    invoke.reject(AccountSessionLanguage.text( "System WebView does not support MULTI_PROFILE",  "WebView sistem tidak mendukung MULTI_PROFILE"))
                    return@runOnUiThread
                }
                val cookieManager = ProfileStore.getInstance().getOrCreateProfile(args.uuid).cookieManager
                cookieManager.setAcceptCookie(true)
                val pairs = ArrayList<Pair<String, String>>()
                if (args.cookieSpecs.isNotEmpty()) {
                    for (spec in args.cookieSpecs) {
                        val name = spec.name.trim()
                        if (name.isEmpty()) continue
                        val rawDom = spec.domain.trim().lowercase()
                        val bareHost = rawDom.trimStart('.')
                        val targetUrl = if (bareHost.isNotEmpty() && !bareHost.contains('/') && !bareHost.contains(' ')) {
                            "https://$bareHost/"
                        } else {
                            args.url
                        }
                        val path = spec.path.ifBlank { "/" }
                        val maxAge = (spec.maxAgeSecs ?: 604800L).coerceIn(60L, 365L * 86400L)
                        val sb = StringBuilder()
                        sb.append(name).append('=').append(spec.value)
                        if (!name.startsWith("__Host-") && rawDom.startsWith(".")) {
                            sb.append("; Domain=").append(rawDom)
                        }
                        sb.append("; Path=").append(path)
                        sb.append("; Max-Age=").append(maxAge)
                        if (spec.secure) sb.append("; Secure")
                        if (spec.httpOnly) sb.append("; HttpOnly")
                        when (spec.sameSite?.trim()?.lowercase()) {
                            "lax" -> sb.append("; SameSite=Lax")
                            "strict" -> sb.append("; SameSite=Strict")
                            "none", "no_restriction" -> sb.append("; SameSite=None")
                        }
                        pairs.add(Pair(targetUrl, sb.toString()))
                    }
                } else {
                    for (header in args.cookies) {
                        if (header.isNotBlank()) {
                            val targetUrl = resolveCookieTargetUrl(header, args.url)
                            pairs.add(Pair(targetUrl, header))
                        }
                    }
                }
                if (pairs.isEmpty()) {
                    invoke.reject(AccountSessionLanguage.text( "No valid cookies found for Android profile. Check format.",  "Tidak ada Cookie valid untuk profil Android. Periksa format."))
                    return@runOnUiThread
                }
                RecentAccountPages.discardProfile(args.uuid)
                val remaining = AtomicInteger(pairs.size)
                for ((targetUrl, header) in pairs) {
                    cookieManager.setCookie(targetUrl, header) {
                        if (remaining.decrementAndGet() == 0) {
                            cookieManager.flush()
                            invoke.resolve(JSObject())
                        }
                    }
                }
            } catch (error: Exception) {
                invoke.reject(AccountSessionLanguage.text( "Failed to import cookies. Check format and retry.",  "Gagal mengimpor Cookie. Periksa format lalu coba lagi."))
            }
        }
    }

    private fun resolveCookieTargetUrl(header: String, fallbackUrl: String): String {
        val parts = header.split(';')
        for (i in 1 until parts.size) {
            val kv = parts[i].trim()
            if (kv.startsWith("domain=", ignoreCase = true)) {
                val rawDomain = kv.substring(7).trim().trim('.', ' ', '"')
                if (rawDomain.isNotEmpty() && !rawDomain.contains('/') && !rawDomain.contains(' ')) {
                    return "https://$rawDomain/"
                }
            }
        }
        return fallbackUrl
    }

    @Command
    fun exportProfileCookies(invoke: Invoke) {
        val args = invoke.parseArgs(ExportProfileCookiesArgs::class.java)
        activity.runOnUiThread {
            try {
                if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                    invoke.reject(AccountSessionLanguage.text( "System WebView does not support MULTI_PROFILE",  "WebView sistem tidak mendukung MULTI_PROFILE"))
                    return@runOnUiThread
                }
                val cookieManager = ProfileStore.getInstance().getProfile(args.uuid)?.cookieManager
                val arr = JSArray()
                val allowedSet = args.allowedHosts
                    .map { it.trim().trimStart('.').lowercase() }
                    .filter { it.isNotEmpty() }
                    .toSet()
                if (cookieManager != null) {
                    val seen = HashSet<String>()
                    for (rawUrl in args.urls) {
                        val u = rawUrl.trim()
                        if (u.isEmpty()) continue
                        val host = try {
                            Uri.parse(u).host?.lowercase()?.trimStart('.') ?: ""
                        } catch (_: Exception) {
                            ""
                        }
                        if (host.isEmpty()) continue
                        val rawCookie = cookieManager.getCookie(u) ?: continue
                        for (pair in rawCookie.split(';')) {
                            val trimmed = pair.trim()
                            val eqIdx = trimmed.indexOf('=')
                            if (eqIdx <= 0) continue
                            val name = trimmed.substring(0, eqIdx).trim()
                            val value = trimmed.substring(eqIdx + 1).trim()
                            if (name.isEmpty()) continue
                            val dedupKey = "$host|$name"
                            if (!seen.add(dedupKey)) continue
                            val exportedDomain = if (!name.startsWith("__Host-") && allowedSet.contains(host)) {
                                ".$host"
                            } else {
                                host
                            }
                            val item = JSObject().apply {
                                put("name", name)
                                put("value", value)
                                put("domain", exportedDomain)
                                put("path", "/")
                                put("secure", u.startsWith("https://", ignoreCase = true))
                                put("httpOnly", false)
                                put("maxAgeSecs", 604800L)
                            }
                            arr.put(item)
                        }
                    }
                }
                val ret = JSObject().apply {
                    put("cookies", arr)
                }
                invoke.resolve(ret)
            } catch (error: Exception) {
                invoke.reject(AccountSessionLanguage.text( "Failed to export cookies. Please retry later.",  "Gagal mengekspor Cookie. Coba lagi nanti."))
            }
        }
    }

    @Command
    fun openExternalUrl(invoke: Invoke) {
        val args = invoke.parseArgs(OpenExternalUrlArgs::class.java)
        activity.runOnUiThread {
            try {
                val uri = Uri.parse(args.url)
                val scheme = uri.scheme?.lowercase() ?: ""
                if (scheme != "http" && scheme != "https") {
                    invoke.reject(AccountSessionLanguage.text( "Only http/https external URLs are allowed",  "Hanya tautan eksternal http/https yang boleh dibuka"))
                    return@runOnUiThread
                }
                val intent = Intent(Intent.ACTION_VIEW, uri).apply {
                    addCategory(Intent.CATEGORY_BROWSABLE)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                activity.startActivity(intent)
                invoke.resolve(JSObject())
            } catch (t: Throwable) {
                invoke.reject(t.message ?: AccountSessionLanguage.text( "Failed to open URL in system browser",  "Gagal membuka URL di browser sistem"))
            }
        }
    }

    @Command
    fun openAuthTab(invoke: Invoke) {
        val args = invoke.parseArgs(OpenExternalUrlArgs::class.java)
        activity.runOnUiThread {
            try {
                val uri = Uri.parse(args.url)
                val scheme = uri.scheme?.lowercase() ?: ""
                if (scheme != "http" && scheme != "https") {
                    invoke.reject(AccountSessionLanguage.text( "Only http/https authorization URLs are allowed",  "Hanya tautan otorisasi http/https yang boleh dibuka"))
                    return@runOnUiThread
                }
                val customTabPkg = runCatching {
                    CustomTabsClient.getPackageName(activity, null)
                }.getOrNull()
                val customTabsIntent = CustomTabsIntent.Builder()
                    .setShowTitle(true)
                    .setShareState(CustomTabsIntent.SHARE_STATE_OFF)
                    .setInstantAppsEnabled(false)
                    .build()
                if (!customTabPkg.isNullOrBlank()) {
                    customTabsIntent.intent.`package` = customTabPkg
                }
                try {
                    customTabsIntent.launchUrl(activity, uri)
                } catch (_: Throwable) {
                    val fallback = Intent(Intent.ACTION_VIEW, uri).apply {
                        addCategory(Intent.CATEGORY_BROWSABLE)
                    }
                    activity.startActivity(fallback)
                }
                invoke.resolve(JSObject())
            } catch (t: Throwable) {
                invoke.reject(t.message ?: AccountSessionLanguage.text( "Unable to open auth tab",  "Tidak dapat membuka tab otorisasi"))
            }
        }
    }

    // v0.6.7-ID: browser ringan di dalam aplikasi — WebView sendiri
    // (BrowserActivity), bukan Chrome Custom Tabs yang membuka UI Chrome.
    @Command
    fun openBrowserWebView(invoke: Invoke) {
        val args = invoke.parseArgs(OpenExternalUrlArgs::class.java)
        activity.runOnUiThread {
            try {
                val uri = Uri.parse(args.url)
                val scheme = uri.scheme?.lowercase() ?: ""
                if (scheme != "http" && scheme != "https") {
                    invoke.reject(AccountSessionLanguage.text( "Only http/https URLs are allowed",  "Hanya tautan http/https yang boleh dibuka"))
                    return@runOnUiThread
                }
                val intent = Intent(activity, BrowserActivity::class.java).apply {
                    putExtra(BrowserActivity.EXTRA_URL, args.url)
                }
                activity.startActivity(intent)
                invoke.resolve(JSObject())
            } catch (t: Throwable) {
                invoke.reject(t.message ?: AccountSessionLanguage.text( "Unable to open browser",  "Tidak dapat membuka browser"))
            }
        }
    }

    @Command
    fun fetchText(invoke: Invoke) {
        val args = invoke.parseArgs(FetchTextArgs::class.java)
        thread(name = "dlakunmanager-update-fetch") {
            var conn: HttpURLConnection? = null
            try {
                conn = openHttpConnection(args.url, args.userAgent, args.accept, 20_000)
                val status = conn.responseCode
                val stream = if (status in 200..299) conn.inputStream else conn.errorStream
                val body = if (stream != null) {
                    stream.use { input ->
                        val out = ByteArrayOutputStream()
                        val buf = ByteArray(8192)
                        var totalRead = 0
                        while (true) {
                            val n = input.read(buf)
                            if (n <= 0) break
                            totalRead += n
                            if (totalRead > 2 * 1024 * 1024) {
                                throw IllegalStateException(AccountSessionLanguage.text( "Response body too large",  "Konten respons terlalu besar"))
                            }
                            out.write(buf, 0, n)
                        }
                        out.toString(Charsets.UTF_8.name())
                    }
                } else {
                    ""
                }
                val ret = JSObject().apply {
                    put("status", status)
                    put("body", body)
                }
                invoke.resolve(ret)
            } catch (t: Throwable) {
                invoke.reject(t.message ?: AccountSessionLanguage.text( "Network request failed",  "Permintaan jaringan gagal"))
            } finally {
                conn?.disconnect()
            }
        }
    }

    @Command
    fun httpRequest(invoke: Invoke) {
        val args = invoke.parseArgs(HttpRequestArgs::class.java)
        thread(name = "dlakunmanager-relay-http") {
            var conn: HttpURLConnection? = null
            try {
                val method = args.method.uppercase()
                if (method !in setOf("GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS")) {
                    throw IllegalArgumentException(AccountSessionLanguage.text( "Unsupported HTTP method",  "Metode HTTP tidak didukung"))
                }
                val parsed = URL(args.url)
                val allowLocalHttp =
                    parsed.protocol.equals("http", ignoreCase = true) && isPrivateOrLocalHost(parsed.host ?: "")
                if (!parsed.protocol.equals("https", ignoreCase = true) && !allowLocalHttp) {
                    throw IllegalArgumentException(AccountSessionLanguage.text( "Only HTTPS or private LAN HTTP URLs are allowed",  "Hanya URL HTTPS atau HTTP LAN privat (WebDAV) yang diizinkan"))
                }
                conn = (parsed.openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects = false
                    connectTimeout = 15_000
                    readTimeout = 30_000
                    requestMethod = method
                    useCaches = false
                    args.headers?.forEach { (k, v) ->
                        setRequestProperty(k, v)
                    }
                    if (args.body != null && (method == "POST" || method == "PUT" || method == "PATCH")) {
                        doOutput = true
                        val bytes = args.body!!.toByteArray(Charsets.UTF_8)
                        setFixedLengthStreamingMode(bytes.size)
                        outputStream.use { it.write(bytes) }
                    }
                }
                val status = conn.responseCode
                val stream = if (status in 200..299) conn.inputStream else conn.errorStream
                val body = if (stream != null) {
                    stream.use { input ->
                        val out = ByteArrayOutputStream()
                        val buf = ByteArray(8192)
                        var totalRead = 0
                        while (true) {
                            val n = input.read(buf)
                            if (n <= 0) break
                            totalRead += n
                            if (totalRead > 16 * 1024 * 1024) {
                                throw IllegalStateException(AccountSessionLanguage.text( "Response body too large",  "Konten respons terlalu besar"))
                            }
                            out.write(buf, 0, n)
                        }
                        out.toString(Charsets.UTF_8.name())
                    }
                } else {
                    ""
                }
                val ret = JSObject().apply {
                    put("status", status)
                    put("body", body)
                }
                invoke.resolve(ret)
            } catch (t: Throwable) {
                invoke.reject(t.message ?: AccountSessionLanguage.text( "Network request failed",  "Permintaan jaringan gagal"))
            } finally {
                conn?.disconnect()
            }
        }
    }

    private fun isPrivateOrLocalHost(host: String): Boolean {
        val lower = host.trim().lowercase()
        if (lower == "localhost" || lower.endsWith(".local") || lower == "127.0.0.1" || lower == "::1" || lower == "[::1]") {
            return true
        }
        val parts = lower.split(".").mapNotNull { it.toIntOrNull() }
        if (parts.size != 4 || parts.any { it !in 0..255 }) {
            return false
        }
        if (parts[0] == 10 || parts[0] == 127) return true
        if (parts[0] == 192 && parts[1] == 168) return true
        if (parts[0] == 172 && parts[1] in 16..31) return true
        if (parts[0] == 169 && parts[1] == 254) return true
        return false
    }

    @Command
    fun downloadAndInstallApk(invoke: Invoke) {
        val args = invoke.parseArgs(DownloadApkArgs::class.java)
        thread(name = "dlakunmanager-update-apk") {
            var conn: HttpURLConnection? = null
            val rawName = args.filename.substringAfterLast('/').substringAfterLast('\\').trim()
            val safeName = rawName
                .replace(Regex("""[^A-Za-z0-9._-]"""), "_")
                .trimStart('.')
                .ifEmpty { "update.apk" }
                .let { if (it.endsWith(".apk", ignoreCase = true)) it else "$it.apk" }
            val updatesDir = File(activity.cacheDir, "updates").apply { mkdirs() }
            val targetFile = File(updatesDir, safeName)
            val partFile = File(updatesDir, "$safeName.part")
            val expectedSha = args.sha256?.trim()?.lowercase()?.takeIf { it.isNotEmpty() }

            try {
                val canReuse = targetFile.exists() && targetFile.length() > 0L && (
                    (expectedSha != null && computeSha256Hex(targetFile) == expectedSha) ||
                        (expectedSha == null && lastDownloadedUrl == args.url && lastDownloadedPath == targetFile.absolutePath)
                )

                if (!canReuse) {
                    AccountSessionCoordinator.emitUpdateProgress(
                        stage = "downloading",
                        downloaded = 0L,
                        total = null,
                        percent = 0,
                        message = AccountSessionLanguage.text( "Connecting to download server…",  "Menghubungkan ke server unduhan…"),
                    )
                    conn = openHttpConnection(args.url, args.userAgent, null, 60_000)
                    val status = conn.responseCode
                    if (status !in 200..299) {
                        throw IllegalStateException(AccountSessionLanguage.text( "Failed to download update (HTTP $status)",  "Gagal mengunduh paket pembaruan (HTTP $status)"))
                    }
                    val totalBytes = conn.contentLengthLong.takeIf { it > 0L }
                    val digest = MessageDigest.getInstance("SHA-256")
                    var downloaded = 0L
                    var lastEmitTime = 0L
                    var lastEmitPercent = -1

                    if (partFile.exists()) {
                        partFile.delete()
                    }
                    conn.inputStream.use { input ->
                        FileOutputStream(partFile).use { output ->
                            val buf = ByteArray(16 * 1024)
                            while (true) {
                                val n = input.read(buf)
                                if (n <= 0) break
                                output.write(buf, 0, n)
                                digest.update(buf, 0, n)
                                downloaded += n
                                val pct = totalBytes?.let { ((downloaded * 100L) / it).toInt().coerceIn(0, 100) }
                                val now = System.currentTimeMillis()
                                if (now - lastEmitTime >= 150L || (pct != null && pct != lastEmitPercent)) {
                                    lastEmitTime = now
                                    if (pct != null) lastEmitPercent = pct
                                    AccountSessionCoordinator.emitUpdateProgress(
                                        stage = "downloading",
                                        downloaded = downloaded,
                                        total = totalBytes,
                                        percent = pct,
                                        message = AccountSessionLanguage.text( "Downloading installer…",  "Mengunduh paket instalasi…"),
                                    )
                                }
                            }
                            output.fd.sync()
                        }
                    }

                    AccountSessionCoordinator.emitUpdateProgress(
                        stage = "verifying",
                        downloaded = downloaded,
                        total = totalBytes,
                        percent = 100,
                        message = AccountSessionLanguage.text( "Verifying installer integrity…",  "Memverifikasi integritas paket instalasi…"),
                    )
                    val actualSha = digest.digest().joinToString("") { "%02x".format(it) }
                    if (expectedSha != null && actualSha != expectedSha) {
                        partFile.delete()
                        throw IllegalStateException(AccountSessionLanguage.text( "Installer SHA-256 verification failed. Please retry.",  "Verifikasi SHA-256 paket instalasi gagal. Coba lagi."))
                    }

                    if (targetFile.exists()) {
                        targetFile.delete()
                    }
                    if (!partFile.renameTo(targetFile)) {
                        FileInputStream(partFile).use { input ->
                            FileOutputStream(targetFile).use { output ->
                                input.copyTo(output)
                                output.fd.sync()
                            }
                        }
                        partFile.delete()
                    }

                    updatesDir.listFiles()?.forEach { f ->
                        if (f.name != targetFile.name) {
                            f.delete()
                        }
                    }
                    lastDownloadedUrl = args.url
                    lastDownloadedPath = targetFile.absolutePath
                }

                activity.runOnUiThread {
                    try {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.packageManager.canRequestPackageInstalls()) {
                            val permIntent = Intent(
                                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:${activity.packageName}"),
                            ).apply {
                                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            }
                            activity.startActivity(permIntent)
                            val msg = AccountSessionLanguage.text("Enable \"Install unknown apps\" in settings, then return and tap Install again.", "Aktifkan “Izinkan instal aplikasi dari sumber tak dikenal” di pengaturan, lalu kembali dan ketuk Instal lagi.")
                            AccountSessionCoordinator.emitUpdateProgress(
                                stage = "needs_permission",
                                downloaded = targetFile.length(),
                                total = targetFile.length(),
                                percent = 100,
                                message = msg,
                            )
                            val ret = JSObject().apply {
                                put("status", "needs_permission")
                                put("message", msg)
                            }
                            invoke.resolve(ret)
                            return@runOnUiThread
                        }

                        val apkUri = FileProvider.getUriForFile(
                            activity,
                            "${activity.packageName}.fileprovider",
                            targetFile,
                        )
                        val installIntent = Intent(Intent.ACTION_VIEW).apply {
                            setDataAndType(apkUri, "application/vnd.android.package-archive")
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        activity.startActivity(installIntent)
                        val msg = AccountSessionLanguage.text("System installer opened. Follow prompts to update.", "Penginstal sistem telah dibuka. Ikuti petunjuk untuk menyelesaikan pembaruan.")
                        AccountSessionCoordinator.emitUpdateProgress(
                            stage = "ready",
                            downloaded = targetFile.length(),
                            total = targetFile.length(),
                            percent = 100,
                            message = msg,
                        )
                        val ret = JSObject().apply {
                            put("status", "installer_launched")
                            put("message", msg)
                        }
                        invoke.resolve(ret)
                    } catch (t: Throwable) {
                        val err = t.message ?: AccountSessionLanguage.text( "Failed to open system installer",  "Gagal membuka penginstal sistem")
                        AccountSessionCoordinator.emitUpdateProgress("error", 0L, null, null, err)
                        invoke.reject(err)
                    }
                }
            } catch (t: Throwable) {
                if (partFile.exists()) {
                    partFile.delete()
                }
                val err = t.message ?: AccountSessionLanguage.text( "Failed to download update",  "Gagal mengunduh paket pembaruan")
                AccountSessionCoordinator.emitUpdateProgress("error", 0L, null, null, err)
                invoke.reject(err)
            } finally {
                conn?.disconnect()
            }
        }
    }

    private fun openHttpConnection(
        rawUrl: String,
        userAgent: String,
        accept: String?,
        readTimeoutMs: Int,
    ): HttpURLConnection {
        var currentUrl = URL(rawUrl)
        if (!currentUrl.protocol.equals("https", ignoreCase = true)) {
            throw IllegalArgumentException(AccountSessionLanguage.text( "Only HTTPS update URLs are allowed",  "Hanya URL pembaruan HTTPS yang diizinkan"))
        }
        for (hop in 0 until 10) {
            val conn = (currentUrl.openConnection() as HttpURLConnection).apply {
                connectTimeout = 15_000
                readTimeout = readTimeoutMs
                instanceFollowRedirects = false
                if (userAgent.isNotEmpty()) {
                    setRequestProperty("User-Agent", userAgent)
                }
                if (!accept.isNullOrEmpty()) {
                    setRequestProperty("Accept", accept)
                }
            }
            val code = conn.responseCode
            if (code == HttpURLConnection.HTTP_MOVED_PERM ||
                code == HttpURLConnection.HTTP_MOVED_TEMP ||
                code == HttpURLConnection.HTTP_SEE_OTHER ||
                code == 307 ||
                code == 308
            ) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrEmpty()) {
                    throw IllegalStateException(AccountSessionLanguage.text( "Redirect missing Location header",  "Pengalihan tidak memiliki header Location"))
                }
                val nextUrl = URL(currentUrl, location)
                if (!nextUrl.protocol.equals("https", ignoreCase = true)) {
                    throw IllegalStateException(AccountSessionLanguage.text( "Redirect to non-HTTPS URL rejected",  "Pengalihan ke URL non-HTTPS ditolak"))
                }
                currentUrl = nextUrl
                continue
            }
            return conn
        }
        throw IllegalStateException(AccountSessionLanguage.text( "Too many network redirects",  "Terlalu banyak pengalihan jaringan"))
    }

    @Command
    fun saveToDownloads(invoke: Invoke) {
        val args = invoke.parseArgs(SaveToDownloadsArgs::class.java)
        thread(name = "dlakunmanager-save-downloads") {
            try {
                val rawName = args.fileName.substringAfterLast('/').substringAfterLast('\\').trim()
                val safeName = rawName
                    .replace(Regex("""[^A-Za-z0-9._-]"""), "_")
                    .trimStart('.')
                    .ifEmpty { "file" }
                val src = File(args.sourcePath)
                if (!src.exists()) {
                    throw IllegalStateException(AccountSessionLanguage.text("Source file not found", "File sumber tidak ditemukan"))
                }
                // MediaStore adalah satu-satunya cara resmi menyimpan ke folder
                // Unduhan publik di Android 11+ (scoped storage memblokir
                // tulis langsung ke jalur /storage/emulated/0/Download).
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                    put(MediaStore.Downloads.MIME_TYPE, args.mimeType.ifEmpty { "application/octet-stream" })
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                }
                val resolver = activity.contentResolver
                val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: throw IllegalStateException(AccountSessionLanguage.text("Failed to create download entry", "Gagal membuat entri unduhan"))
                try {
                    resolver.openOutputStream(uri)?.use { out ->
                        FileInputStream(src).use { input -> input.copyTo(out) }
                    } ?: throw IllegalStateException(AccountSessionLanguage.text("Failed to write download file", "Gagal menulis file unduhan"))
                } catch (t: Throwable) {
                    // Hapus entri setengah jadi agar tidak meninggalkan file rusak di Unduhan.
                    try { resolver.delete(uri, null, null) } catch (_: Throwable) {}
                    throw t
                }
                // Baca kembali nama tampilan sebenarnya — MediaStore menambah
                // angka bila nama sudah ada (mis. "nama (1).png").
                var displayName = safeName
                try {
                    resolver.query(uri, arrayOf(MediaStore.Downloads.DISPLAY_NAME), null, null, null)?.use { cursor ->
                        if (cursor.moveToFirst()) {
                            val idx = cursor.getColumnIndex(MediaStore.Downloads.DISPLAY_NAME)
                            if (idx >= 0) displayName = cursor.getString(idx) ?: safeName
                        }
                    }
                } catch (_: Throwable) {}
                val ret = JSObject().apply {
                    put("path", "/storage/emulated/0/Download/$displayName")
                }
                invoke.resolve(ret)
            } catch (t: Throwable) {
                invoke.reject(t.message ?: AccountSessionLanguage.text("Failed to save to Downloads", "Gagal menyimpan ke Unduhan"))
            }
        }
    }

    @Command
    fun scanQrCode(invoke: Invoke) {
        activity.runOnUiThread {
            try {
                QrScannerBridge.setCallback { content, cancelled, error ->
                    if (error != null) {
                        invoke.reject(error)
                    } else {
                        val ret = JSObject().apply {
                            put("content", content ?: "")
                            put("cancelled", cancelled)
                        }
                        invoke.resolve(ret)
                    }
                }
                val intent = Intent(activity, QrScannerActivity::class.java)
                activity.startActivity(intent)
            } catch (t: Throwable) {
                invoke.reject(t.message ?: AccountSessionLanguage.text( "Could not open the QR scanner",  "Tidak dapat membuka pemindai QR"))
            }
        }
    }

    private fun computeSha256Hex(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        FileInputStream(file).use { input ->
            val buf = ByteArray(16 * 1024)
            while (true) {
                val n = input.read(buf)
                if (n <= 0) break
                digest.update(buf, 0, n)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }
}
