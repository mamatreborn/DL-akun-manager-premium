package com.dl.akunmanager

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.view.Gravity
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.webkit.URLUtil
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity

// v0.6.7-ID: browser ringan yang tetap di dalam aplikasi — WebView milik
// aplikasi sendiri, bukan Chrome Custom Tabs (yang membuka UI Chrome dan
// terasa pindah ke aplikasi lain). Tidak memakai sesi/profil akun: cookie
// browser ini terpisah dari cookie akun DL Akun Manager.
class BrowserActivity : AppCompatActivity() {
  companion object {
    const val EXTRA_URL = "com.dl.akunmanager.browser.URL"
  }

  private lateinit var webView: WebView
  private lateinit var urlBar: EditText
  private lateinit var backButton: TextView
  private lateinit var forwardButton: TextView
  private lateinit var progressBar: ProgressBar

  private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

  private fun normalizeBrowserUrl(raw: String): String {
    val t = raw.trim()
    if (t.isEmpty()) return ""
    if (t.startsWith("http://", ignoreCase = true) || t.startsWith("https://", ignoreCase = true)) {
      return t
    }
    if (t.contains(" ") || !t.contains(".")) {
      return "https://www.google.com/search?q=" + Uri.encode(t)
    }
    return "https://$t"
  }

  private fun loadBrowserUrl(raw: String) {
    val url = normalizeBrowserUrl(raw)
    if (url.isNotEmpty()) {
      webView.loadUrl(url)
    }
  }

  private fun refreshNavButtons() {
    backButton.isEnabled = webView.canGoBack()
    forwardButton.isEnabled = webView.canGoForward()
    // v0.6.7-ID-fix1: tombol yang tidak aktif dibuat redup supaya jelas.
    backButton.alpha = if (webView.canGoBack()) 1f else 0.35f
    forwardButton.alpha = if (webView.canGoForward()) 1f else 0.35f
  }

  // v0.6.7-ID-fix1: tombol bilah atas memakai TextView, bukan Button — Button
  // bawaan punya lebar minimum dan latar abu-abu sehingga bilah terlihat
  // berantakan dan bilah alamat jadi sempit. TextView mengukur selebar isi.
  private fun navButton(label: String): TextView {
    return TextView(this).apply {
      text = label
      textSize = 22f
      setTextColor(android.graphics.Color.BLACK)
      setPadding(dp(10), dp(2), dp(10), dp(2))
      gravity = Gravity.CENTER
      isClickable = true
      isFocusable = true
    }
  }

  @SuppressLint("SetJavaScriptEnabled")
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    backButton = navButton("‹").apply { setOnClickListener { if (webView.canGoBack()) webView.goBack() } }
    forwardButton = navButton("›").apply { setOnClickListener { if (webView.canGoForward()) webView.goForward() } }
    val reloadButton = navButton("↻").apply { setOnClickListener { webView.reload() } }
    val closeButton = navButton("✕").apply { setOnClickListener { finish() } }
    urlBar = EditText(this).apply {
      setSingleLine()
      imeOptions = EditorInfo.IME_ACTION_GO
      inputType = android.text.InputType.TYPE_TEXT_VARIATION_URI
      hint = "Alamat web"
      textSize = 14f
      // v0.6.7-ID-fix1: bilah alamat berbentuk kapsul abu-abu muda (seperti
      // browser biasa), bukan garis bawah default yang sempit dan terpotong.
      background = android.graphics.drawable.GradientDrawable().apply {
        setColor(0xFFF1F1F1.toInt())
        cornerRadius = dp(18).toFloat()
      }
      setPadding(dp(12), dp(8), dp(12), dp(8))
      // Ketuk bilah alamat: pilih semua teks supaya langsung bisa ketik URL baru.
      setOnFocusChangeListener { _, hasFocus ->
        if (hasFocus) {
          post { selectAll() }
        }
      }
      setOnEditorActionListener { _, actionId, _ ->
        if (actionId == EditorInfo.IME_ACTION_GO) {
          loadBrowserUrl(text.toString())
          true
        } else {
          false
        }
      }
    }

    // v0.6.7-ID-fix3: bilah atas menempel/menutupi status bar sistem HP — beri
    // jarak atas setinggi status bar supaya bilah alat duduk tepat di
    // bawahnya, tidak lagi bertumpuk dengan jam dan ikon sistem.
    val statusBarHeight = run {
      val id = resources.getIdentifier("status_bar_height", "dimen", "android")
      if (id > 0) resources.getDimensionPixelSize(id) else dp(24)
    }
    val toolbar = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      setPadding(dp(4), statusBarHeight + dp(4), dp(4), dp(4))
      addView(backButton)
      addView(forwardButton)
      addView(reloadButton)
      addView(
        urlBar,
        LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f),
      )
      addView(closeButton)
    }

    progressBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
      max = 100
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        dp(3),
      )
    }

    webView = WebView(this).apply {
      settings.apply {
        javaScriptEnabled = true
        domStorageEnabled = true
        databaseEnabled = true
        useWideViewPort = true
        loadWithOverviewMode = true
        mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        allowFileAccess = false
        allowContentAccess = false
        mediaPlaybackRequiresUserGesture = false
      }
      webViewClient = object : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
          val scheme = request.url.scheme?.lowercase() ?: ""
          return if (scheme == "http" || scheme == "https") {
            false // tetap di WebView ini
          } else {
            runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
            true
          }
        }

        override fun onPageFinished(view: WebView, url: String) {
          // v0.6.7-ID-fix1: jangan timpa teks saat pengguna sedang mengetik URL.
          if (!urlBar.hasFocus()) {
            urlBar.setText(url)
          }
          refreshNavButtons()
        }
      }
      webChromeClient = object : WebChromeClient() {
        override fun onProgressChanged(view: WebView, newProgress: Int) {
          progressBar.progress = newProgress
          progressBar.visibility = if (newProgress >= 100) ProgressBar.GONE else ProgressBar.VISIBLE
        }
      }
      setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
        runCatching {
          val fileName = URLUtil.guessFileName(url, contentDisposition, mimeType)
          val request = DownloadManager.Request(Uri.parse(url))
            .setMimeType(mimeType)
            .addRequestHeader("User-Agent", userAgent)
            .setTitle(fileName)
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
          (getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
        }
      }
    }

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      addView(toolbar)
      // v0.6.7-ID-fix1: garis pemisah tipis di bawah bilah atas.
      addView(
        android.view.View(this@BrowserActivity).apply {
          setBackgroundColor(0xFFE0E0E0.toInt())
          layoutParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            dp(1),
          )
        },
      )
      addView(progressBar)
      addView(
        webView,
        LinearLayout.LayoutParams(
          ViewGroup.LayoutParams.MATCH_PARENT,
          0,
          1f,
        ),
      )
    }
    setContentView(root)

    onBackPressedDispatcher.addCallback(
      this,
      object : OnBackPressedCallback(true) {
        override fun handleOnBackPressed() {
          if (webView.canGoBack()) {
            webView.goBack()
          } else {
            isEnabled = false
            onBackPressedDispatcher.onBackPressed()
          }
        }
      },
    )

    val initial = intent.getStringExtra(EXTRA_URL).orEmpty()
    if (initial.isNotBlank()) {
      loadBrowserUrl(initial)
    }
    refreshNavButtons()
  }

  override fun onDestroy() {
    if (::webView.isInitialized) {
      webView.destroy()
    }
    super.onDestroy()
  }
}
