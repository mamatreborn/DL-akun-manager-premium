import UIKit
import WebKit

// v0.6.7-ID: browser ringan yang tetap di dalam aplikasi — WKWebView milik
// aplikasi sendiri, bukan SFSafariViewController (yang membuka UI Safari).
// Tidak memakai sesi/profil akun: cookie browser ini terpisah dari cookie akun.
final class BrowserViewController: UIViewController, WKNavigationDelegate, UITextFieldDelegate {
  private let webView = WKWebView()
  private let urlField = UITextField()
  private let backButton = UIButton(type: .system)
  private let forwardButton = UIButton(type: .system)
  private let reloadButton = UIButton(type: .system)
  private let closeButton = UIButton(type: .system)

  init(url: URL) {
    super.init(nibName: nil, bundle: nil)
    webView.navigationDelegate = self
    webView.load(URLRequest(url: url))
  }

  required init?(coder: NSCoder) {
    fatalError("init(coder:) has not been implemented")
  }

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .systemBackground

    backButton.setTitle("‹", for: .normal)
    forwardButton.setTitle("›", for: .normal)
    reloadButton.setTitle("↻", for: .normal)
    closeButton.setTitle("✕", for: .normal)
    backButton.addTarget(self, action: #selector(goBack), for: .touchUpInside)
    forwardButton.addTarget(self, action: #selector(goForward), for: .touchUpInside)
    reloadButton.addTarget(self, action: #selector(reloadPage), for: .touchUpInside)
    closeButton.addTarget(self, action: #selector(closeBrowser), for: .touchUpInside)

    urlField.borderStyle = .roundedRect
    urlField.placeholder = "Alamat web"
    urlField.keyboardType = .URL
    urlField.autocapitalizationType = .none
    urlField.autocorrectionType = .no
    urlField.returnKeyType = .go
    urlField.delegate = self
    urlField.setContentHuggingPriority(.defaultLow, for: .horizontal)

    let toolbar = UIStackView(arrangedSubviews: [backButton, forwardButton, reloadButton, urlField, closeButton])
    toolbar.axis = .horizontal
    toolbar.spacing = 8
    toolbar.alignment = .center
    toolbar.translatesAutoresizingMaskIntoConstraints = false
    webView.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(toolbar)
    view.addSubview(webView)
    NSLayoutConstraint.activate([
      toolbar.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 8),
      toolbar.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 8),
      toolbar.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -8),
      webView.topAnchor.constraint(equalTo: toolbar.bottomAnchor, constant: 8),
      webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
      webView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
    ])
    refreshNavButtons()
  }

  @objc private func goBack() {
    if webView.canGoBack { webView.goBack() }
  }

  @objc private func goForward() {
    if webView.canGoForward { webView.goForward() }
  }

  @objc private func reloadPage() {
    webView.reload()
  }

  @objc private func closeBrowser() {
    dismiss(animated: true)
  }

  private func refreshNavButtons() {
    backButton.isEnabled = webView.canGoBack
    forwardButton.isEnabled = webView.canGoForward
  }

  func textFieldShouldReturn(_ textField: UITextField) -> Bool {
    if let raw = textField.text, let url = BrowserViewController.normalizedURL(raw) {
      webView.load(URLRequest(url: url))
    }
    textField.resignFirstResponder()
    return true
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    urlField.text = webView.url?.absoluteString
    refreshNavButtons()
  }

  func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    guard let url = navigationAction.request.url,
          let scheme = url.scheme?.lowercased() else {
      decisionHandler(.cancel)
      return
    }
    if scheme == "http" || scheme == "https" {
      decisionHandler(.allow)
    } else {
      UIApplication.shared.open(url, options: [:], completionHandler: nil)
      decisionHandler(.cancel)
    }
  }

  static func normalizedURL(_ raw: String) -> URL? {
    let t = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !t.isEmpty else { return nil }
    let lower = t.lowercased()
    if lower.hasPrefix("http://") || lower.hasPrefix("https://") {
      return URL(string: t)
    }
    if t.contains(" ") || !t.contains(".") {
      let query = t.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""
      return URL(string: "https://www.google.com/search?q=" + query)
    }
    return URL(string: "https://" + t)
  }
}
