import AuthenticationServices
import Foundation
import Tauri
import UIKit
import WebKit

enum AccountSessionLanguage {
  private static let prefKey = "dl.akunmanager_ui_language"
  private static let previousPrefKey = "maam_ui_language"
  private static let legacyPrefKey = "maam_ui_english"
  static var language: String = {
    if let saved = UserDefaults.standard.string(forKey: prefKey), ["en", "id"].contains(saved) {
      return saved
    }
    if let saved = UserDefaults.standard.string(forKey: previousPrefKey), ["en", "id"].contains(saved) {
      return saved
    }
    if UserDefaults.standard.object(forKey: legacyPrefKey) != nil {
      return UserDefaults.standard.bool(forKey: legacyPrefKey) ? "en" : "id"
    }
    let code = Locale.preferredLanguages.first ?? "en"
    // Mandarin dihapus (v0.6.2-ID): hanya "en" dan "id", default "id".
    if code.hasPrefix("en") { return "en" }
    return "id"
  }()

  static func setLanguage(_ value: String) {
    self.language = value
    UserDefaults.standard.set(value, forKey: prefKey)
  }

  static func setEnglish(_ value: Bool) {
    setLanguage(value ? "en" : "id")
  }

  static func text(_ english: String, _ indonesian: String? = nil) -> String {
    switch language {
    case "id": return indonesian ?? english
    default: return english
    }
  }

  static func localizeTitle(_ raw: String) -> String {
    switch language {
    case "id":
      return raw
        .replacingOccurrences(of: "小豆 · 豆包", with: "Xiaodou · Doubao")
        .replacingOccurrences(of: "小豆", with: "Xiaodou")
        .replacingOccurrences(of: "已登录账号", with: "Akun yang sudah login")
    case "en":
      return raw
        .replacingOccurrences(of: "小豆 · 豆包", with: "Xiaodou · Doubao")
        .replacingOccurrences(of: "小豆", with: "Xiaodou")
        .replacingOccurrences(of: "已登录账号", with: "Signed-in account")
    default:
      return raw
    }
  }
}

private struct UiLanguageArgs: Decodable {
  let english: Bool?
  let language: String?
}

private struct SubscribeEventsArgs: Decodable {
  let channel: Channel
}

// v0.6.4-ID: tanpa `private` agar terlihat dari AccountWebViewController.swift.
struct SwitchableAccountArg: Decodable {
  let providerId: String
  let uuid: String
  let alias: String
}

private struct OpenSessionArgs: Decodable {
  let providerId: String
  let providerName: String
  let uuid: String
  let alias: String
  let autoAlias: Bool
  let entryUrl: String
  let allowedHosts: [String]
  let proxyUrl: String?
  let timezone: String?
  let timezoneInitScript: String?
  let switchSeq: UInt64
  let viewInstanceId: UInt64
  let isColdStart: Bool
  // v0.6.4-ID: daftar akun untuk dialog Ganti Akun di webview native.
  let switchableAccounts: [SwitchableAccountArg]?
}

private struct UpdateTitleArgs: Decodable {
  let switchSeq: UInt64
  let title: String
}

private struct CloseSessionArgs: Decodable {
  let switchSeq: UInt64
}

private struct DeleteProfileArgs: Decodable {
  let uuid: String
}

private struct CopyProfileCookieArgs: Decodable {
  let uuid: String
  let url: String
  let text: String?
}

private struct MobileCookieSpecArg: Decodable {
  let name: String
  let value: String
  let domain: String
  let path: String
  let secure: Bool
  let httpOnly: Bool
  let sameSite: String?
  let maxAgeSecs: Int64?
}

private struct ImportProfileCookiesArgs: Decodable {
  let uuid: String
  let url: String
  let cookies: [String]
  let cookieSpecs: [MobileCookieSpecArg]?
}

private struct ExportProfileCookiesArgs: Decodable {
  let uuid: String
  let allowedHosts: [String]
  let urls: [String]?
}

private struct ExportedCookieItem: Encodable {
  let name: String
  let value: String
  let domain: String
  let path: String
  let secure: Bool
  let httpOnly: Bool
  let sameSite: String?
  let maxAgeSecs: Int64?
}

private struct ExportProfileCookiesResult: Encodable {
  let cookies: [ExportedCookieItem]
}

private struct OpenExternalUrlArgs: Decodable {
  let url: String
}

private struct AuthenticateWebSessionArgs: Decodable {
  let url: String
  let callbackScheme: String
  let ephemeral: Bool?
}

private struct AuthenticateWebSessionResult: Encodable {
  let callbackUrl: String
}

private struct FetchTextArgs: Decodable {
  let url: String
  let userAgent: String
  let accept: String?
}

private struct HttpRequestArgs: Decodable {
  let method: String
  let url: String
  let headers: [String: String]?
  let body: String?
}

private struct CapabilitiesResult: Encodable {
  let multiProfileSupported: Bool
  let profileNames: [String]
}

private struct FetchTextResult: Encodable {
  let status: UInt16
  let body: String
}

private struct ScanQrCodeResult: Encodable {
  let content: String
  let cancelled: Bool
}

@_cdecl("init_plugin_account_session")
func initPlugin() -> Plugin {
  return AccountSessionPlugin()
}

public class AccountSessionPlugin: Plugin {
  private weak var hostWebView: WKWebView?
  private weak var hostWebViewSuperview: UIView?
  private var hostWebViewConstraints: [NSLayoutConstraint] = []
  private var orientationObserver: NSObjectProtocol?
  private var activeObserver: NSObjectProtocol?

  deinit {
    if let observer = orientationObserver {
      NotificationCenter.default.removeObserver(observer)
    }
    if let observer = activeObserver {
      NotificationCenter.default.removeObserver(observer)
    }
  }

  private static func shellBackgroundColor(themeOverride: String? = nil) -> UIColor {
    if themeOverride == "dark" {
      return UIColor(red: 17.0 / 255.0, green: 17.0 / 255.0, blue: 17.0 / 255.0, alpha: 1.0)
    }
    if themeOverride == "light" {
      return UIColor(red: 237.0 / 255.0, green: 237.0 / 255.0, blue: 237.0 / 255.0, alpha: 1.0)
    }
    return UIColor { traitCollection in
      if traitCollection.userInterfaceStyle == .dark {
        return UIColor(red: 17.0 / 255.0, green: 17.0 / 255.0, blue: 17.0 / 255.0, alpha: 1.0)
      }
      return UIColor(red: 237.0 / 255.0, green: 237.0 / 255.0, blue: 237.0 / 255.0, alpha: 1.0)
    }
  }

  private static func applyShellBackgroundColor(_ bgColor: UIColor, to wv: WKWebView) {
    wv.backgroundColor = bgColor
    wv.scrollView.backgroundColor = bgColor
    if #available(iOS 15.0, *) {
      wv.underPageBackgroundColor = bgColor
    }
    wv.superview?.backgroundColor = bgColor
  }

  private func applyHostWebViewLayout(_ webview: WKWebView, notifyResize: Bool = false) {
    let apply = { [weak self, weak webview] in
      guard let self = self, let wv = webview else { return }
      let bgColor = Self.shellBackgroundColor()
      wv.scrollView.contentInsetAdjustmentBehavior = .never
      if wv.scrollView.contentInset != .zero {
        wv.scrollView.contentInset = .zero
      }
      if wv.scrollView.scrollIndicatorInsets != .zero {
        wv.scrollView.scrollIndicatorInsets = .zero
      }
      wv.scrollView.bounces = false
      Self.applyShellBackgroundColor(bgColor, to: wv)

      if let superview = wv.superview {
        if let window = wv.window, superview.frame != window.bounds {
          superview.frame = window.bounds
        }
        if self.hostWebViewSuperview !== superview || self.hostWebViewConstraints.isEmpty {
          NSLayoutConstraint.deactivate(self.hostWebViewConstraints)
          wv.translatesAutoresizingMaskIntoConstraints = false
          let constraints = [
            wv.topAnchor.constraint(equalTo: superview.topAnchor),
            wv.bottomAnchor.constraint(equalTo: superview.bottomAnchor),
            wv.leadingAnchor.constraint(equalTo: superview.leadingAnchor),
            wv.trailingAnchor.constraint(equalTo: superview.trailingAnchor)
          ]
          NSLayoutConstraint.activate(constraints)
          self.hostWebViewConstraints = constraints
          self.hostWebViewSuperview = superview
        }
        superview.setNeedsLayout()
        superview.layoutIfNeeded()
        wv.setNeedsLayout()
        wv.layoutIfNeeded()
      }

      if wv.scrollView.contentOffset != .zero {
        wv.scrollView.setContentOffset(.zero, animated: false)
      }
      if notifyResize {
        wv.evaluateJavaScript("window.dispatchEvent(new Event('resize')); (document.documentElement.dataset.theme || '')") { [weak wv] result, _ in
          guard let wv = wv, let theme = result as? String, !theme.isEmpty else { return }
          let themedBg = Self.shellBackgroundColor(themeOverride: theme)
          Self.applyShellBackgroundColor(themedBg, to: wv)
        }
      }
    }

    if Thread.isMainThread {
      apply()
    } else {
      DispatchQueue.main.async(execute: apply)
    }
  }

  private func relayoutHostWebView(notifyResize: Bool = false) {
    let run = { [weak self] in
      guard let self = self, let wv = self.hostWebView else { return }
      self.applyHostWebViewLayout(wv, notifyResize: notifyResize)
    }
    if Thread.isMainThread {
      run()
    } else {
      DispatchQueue.main.async(execute: run)
    }
  }

  @objc public override func load(webview: WKWebView) {
    let setup = { [weak self, weak webview] in
      guard let self = self, let webview = webview else { return }
      self.hostWebView = webview
      self.applyHostWebViewLayout(webview, notifyResize: false)

      if self.orientationObserver == nil {
        self.orientationObserver = NotificationCenter.default.addObserver(
          forName: UIDevice.orientationDidChangeNotification,
          object: nil,
          queue: .main
        ) { [weak self] _ in
          self?.relayoutHostWebView(notifyResize: true)
          DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
            self?.relayoutHostWebView(notifyResize: true)
          }
          DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
            self?.relayoutHostWebView(notifyResize: true)
          }
        }
      }

      if self.activeObserver == nil {
        self.activeObserver = NotificationCenter.default.addObserver(
          forName: UIApplication.didBecomeActiveNotification,
          object: nil,
          queue: .main
        ) { [weak self] _ in
          self?.relayoutHostWebView(notifyResize: true)
        }
      }

      DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { [weak self] in
        self?.relayoutHostWebView(notifyResize: true)
      }
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { [weak self] in
        self?.relayoutHostWebView(notifyResize: true)
      }
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in
        self?.relayoutHostWebView(notifyResize: true)
      }
    }

    if Thread.isMainThread {
      setup()
    } else {
      DispatchQueue.main.async(execute: setup)
    }
  }

  @objc public func setUiLanguage(_ invoke: Invoke) {
    do {
      let args = try invoke.parseArgs(UiLanguageArgs.self)
      DispatchQueue.main.async {
        if let language = args.language, ["en", "id"].contains(language) {
          AccountSessionLanguage.setLanguage(language)
        } else {
          AccountSessionLanguage.setLanguage((args.english ?? false) ? "en" : "id")
        }
        invoke.resolve()
      }
    } catch {
      invoke.reject(error.localizedDescription)
    }
  }

  @objc public func subscribeEvents(_ invoke: Invoke) {
    do {
      let args = try invoke.parseArgs(SubscribeEventsArgs.self)
      AccountSessionCoordinator.shared.setEventChannel(args.channel)
      invoke.resolve()
    } catch {
      invoke.reject(AccountSessionLanguage.text(
        "Failed to subscribe to session events: \(error.localizedDescription)",  "Gagal berlangganan kanal event sesi: \(error.localizedDescription)"
      ))
    }
  }

  @objc public func checkCapabilities(_ invoke: Invoke) {
    DispatchQueue.main.async {
      if #available(iOS 17.0, *) {
        WKWebsiteDataStore.fetchAllDataStoreIdentifiers { uuids in
          let names = uuids.map { $0.uuidString.lowercased() }
          invoke.resolve(CapabilitiesResult(multiProfileSupported: true, profileNames: names))
        }
      } else {
        let names = LegacyCookieVault.shared.listProfileUuids()
        invoke.resolve(CapabilitiesResult(multiProfileSupported: true, profileNames: names))
      }
    }
  }

  @objc public func openAccountSession(_ invoke: Invoke) {
    do {
      let args = try invoke.parseArgs(OpenSessionArgs.self)
      let spec = MobileAccountSessionSpec(
        providerId: args.providerId,
        providerName: args.providerName,
        uuid: args.uuid.lowercased(),
        alias: args.alias,
        autoAlias: args.autoAlias,
        entryUrl: args.entryUrl,
        allowedHosts: args.allowedHosts,
        proxyUrl: args.proxyUrl,
        timezone: args.timezone,
        timezoneInitScript: args.timezoneInitScript,
        switchSeq: args.switchSeq,
        viewInstanceId: args.viewInstanceId,
        isColdStart: args.isColdStart,
        // v0.6.4-ID: daftar akun untuk dialog Ganti Akun.
        switchableAccounts: args.switchableAccounts ?? []
      )
      guard let parsedUuid = UUID(uuidString: spec.uuid) else {
        invoke.reject(AccountSessionLanguage.text( "Invalid account profile UUID",  "UUID profil akun tidak valid"))
        return
      }

      DispatchQueue.main.async {
        let proceedOpen = {
          let existing = AccountSessionCoordinator.shared.beginSession(spec)
          guard AccountSessionCoordinator.shared.isCurrent(spec.switchSeq, spec.viewInstanceId) else {
            invoke.reject(AccountSessionLanguage.text( "Switch request expired",  "Permintaan beralih telah kedaluwarsa"))
            return
          }
          if let vc = existing, vc.presentingViewController != nil || vc.view.window != nil {
            vc.bindSessionSpec(spec)
            invoke.resolve()
            return
          }
          guard let hostVC = self.resolvePresenterViewController() else {
            invoke.reject(AccountSessionLanguage.text( "Unable to find root view controller",  "Tidak dapat menemukan view controller root iOS"))
            return
          }
          let vc = AccountWebViewController(initialSpec: spec)
          vc.modalPresentationStyle = .fullScreen
          AccountSessionCoordinator.shared.attachController(vc)
          hostVC.present(vc, animated: true) {
            invoke.resolve()
          }
        }

        if spec.isColdStart {
          if #available(iOS 17.0, *) {
            WKWebsiteDataStore.fetchAllDataStoreIdentifiers { uuids in
              let found = uuids.contains { $0 == parsedUuid }
              if !found {
                invoke.reject(AccountSessionLanguage.text( "Account profile does not exist",  "Profil akun tidak ada"))
                return
              }
              proceedOpen()
            }
          } else {
            if !LegacyCookieVault.shared.hasProfile(uuid: spec.uuid) {
              invoke.reject(AccountSessionLanguage.text( "Account profile does not exist",  "Profil akun tidak ada"))
              return
            }
            proceedOpen()
          }
        } else {
          proceedOpen()
        }
      }
    } catch {
      invoke.reject(AccountSessionLanguage.text(
        "Invalid session arguments: \(error.localizedDescription)",  "Argumen sesi tidak valid: \(error.localizedDescription)"
      ))
    }
  }

  @objc public func updateAccountTitle(_ invoke: Invoke) {
    do {
      let args = try invoke.parseArgs(UpdateTitleArgs.self)
      DispatchQueue.main.async {
        AccountSessionCoordinator.shared.markCommittedAndReveal(args.switchSeq, title: args.title)
        invoke.resolve()
      }
    } catch {
      invoke.reject(AccountSessionLanguage.text( "Invalid title update arguments",  "Argumen pembaruan judul tidak valid"))
    }
  }

  @objc public func closeActiveSession(_ invoke: Invoke) {
    do {
      let args = try invoke.parseArgs(CloseSessionArgs.self)
      DispatchQueue.main.async {
        let controller = AccountSessionCoordinator.shared.invalidateAndClose(args.switchSeq)
        controller?.closeFromManager()
        invoke.resolve()
      }
    } catch {
      invoke.reject(AccountSessionLanguage.text( "Invalid close-session arguments",  "Argumen penutupan sesi tidak valid"))
    }
  }

  @objc public func deleteProfile(_ invoke: Invoke) {
    do {
      let args = try invoke.parseArgs(DeleteProfileArgs.self)
      let normUuid = args.uuid.lowercased()
      guard let parsedUuid = UUID(uuidString: normUuid) else {
        invoke.reject(AccountSessionLanguage.text( "Invalid account profile UUID",  "UUID profil akun tidak valid"))
        return
      }
      DispatchQueue.main.async {
        if AccountSessionCoordinator.shared.isUuidActive(normUuid) {
          invoke.reject(AccountSessionLanguage.text( "Target profile view is still active",  "Tampilan profil target masih aktif"))
          return
        }
        if #available(iOS 17.0, *) {
          WKWebsiteDataStore.fetchAllDataStoreIdentifiers { uuids in
            guard uuids.contains(parsedUuid) else {
              invoke.resolve()
              return
            }
            WKWebsiteDataStore.remove(forIdentifier: parsedUuid) { err in
              if let err = err {
                invoke.reject(AccountSessionLanguage.text(
                  "Failed to delete iOS profile: \(err.localizedDescription)",  "Gagal menghapus profil iOS: \(err.localizedDescription)"
                ))
              } else {
                invoke.resolve()
              }
            }
          }
        } else {
          LegacyCookieVault.shared.deleteProfile(uuid: normUuid)
          invoke.resolve()
        }
      }
    } catch {
      invoke.reject(AccountSessionLanguage.text( "Invalid delete-profile arguments",  "Argumen penghapusan profil tidak valid"))
    }
  }

  private static func buildCopyCookieHeader(from cookies: [HTTPCookie], entryHost: String) -> String? {
    let now = Date()
    var pairs: [String] = []
    for cookie in cookies {
      if let exp = cookie.expiresDate, exp <= now {
        continue
      }
      let domain = cookie.domain.trimmingCharacters(in: CharacterSet(charactersIn: ".")).lowercased()
      if domain.isEmpty || entryHost == domain || entryHost.hasSuffix("." + domain) {
        pairs.append("\(cookie.name)=\(cookie.value)")
      }
    }
    return pairs.isEmpty ? nil : pairs.joined(separator: "; ")
  }

  private static func buildExportCookieItems(from cookies: [HTTPCookie], allowed: [String]) -> [ExportedCookieItem] {
    let now = Date()
    var items: [ExportedCookieItem] = []
    for cookie in cookies {
      if let exp = cookie.expiresDate, exp <= now {
        continue
      }
      let rawDomain = cookie.domain.lowercased()
      let normDomain = rawDomain.trimmingCharacters(in: CharacterSet(charactersIn: "."))
      if normDomain.isEmpty { continue }
      let matched = allowed.isEmpty || allowed.contains { ah in
        normDomain == ah || normDomain.hasSuffix("." + ah) || ah.hasSuffix("." + normDomain)
      }
      if !matched { continue }
      var maxAge: Int64? = nil
      if let exp = cookie.expiresDate {
        let secs = Int64(exp.timeIntervalSince(now))
        if secs > 0 {
          maxAge = min(secs, 365 * 86400)
        }
      }
      var sameSite: String? = nil
      if let ss = cookie.sameSitePolicy?.rawValue.lowercased() {
        if ss == "lax" || ss == "strict" {
          sameSite = ss
        }
      }
      items.append(ExportedCookieItem(
        name: cookie.name,
        value: cookie.value,
        domain: rawDomain.hasPrefix(".") ? rawDomain : normDomain,
        path: cookie.path.isEmpty ? "/" : cookie.path,
        secure: cookie.isSecure,
        httpOnly: cookie.isHTTPOnly,
        sameSite: sameSite,
        maxAgeSecs: maxAge
      ))
    }
    return items
  }

  private static func parseIncomingCookies(
    args: ImportProfileCookiesArgs,
    defaultUrl: URL
  ) -> ([HTTPCookie], [(String, String)]) {
    var parsedCookies: [HTTPCookie] = []
    var replaceConflicts: [(String, String)] = []
    if let specs = args.cookieSpecs, !specs.isEmpty {
      for spec in specs {
        let name = spec.name.trimmingCharacters(in: .whitespacesAndNewlines)
        if name.isEmpty { continue }
        let path = spec.path.isEmpty ? "/" : spec.path
        let domain = spec.domain.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if domain.isEmpty { continue }
        if domain.hasPrefix(".") {
          replaceConflicts.append((name, String(domain.dropFirst())))
        } else {
          replaceConflicts.append((name, "." + domain))
        }
        let ttl = min(max(spec.maxAgeSecs ?? 604800, 60), 365 * 86400)
        var props: [HTTPCookiePropertyKey: Any] = [
          .name: name,
          .value: spec.value,
          .path: path,
          .domain: domain,
          .expires: Date(timeIntervalSinceNow: TimeInterval(ttl)),
        ]
        if spec.secure {
          props[.secure] = "TRUE"
        }
        if spec.httpOnly {
          props[HTTPCookiePropertyKey("HttpOnly")] = "TRUE"
        }
        if let ss = spec.sameSite?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() {
          if ss == "lax" {
            props[.sameSitePolicy] = HTTPCookieStringPolicy.sameSiteLax
          } else if ss == "strict" {
            props[.sameSitePolicy] = HTTPCookieStringPolicy.sameSiteStrict
          }
        }
        if let ck = HTTPCookie(properties: props) {
          parsedCookies.append(ck)
        }
      }
    } else {
      for header in args.cookies {
        let trimmed = header.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { continue }
        let targetUrl = Self.resolveTargetUrl(fromSetCookieHeader: trimmed, fallback: defaultUrl)
        let list = HTTPCookie.cookies(withResponseHeaderFields: ["Set-Cookie": trimmed], for: targetUrl)
        parsedCookies.append(contentsOf: list)
      }
    }
    return (parsedCookies, replaceConflicts)
  }

  private static func applyCookiesToStore(
    _ store: WKHTTPCookieStore,
    parsedCookies: [HTTPCookie],
    replaceConflicts: [(String, String)],
    completion: @escaping () -> Void
  ) {
    store.getAllCookies { existing in
      let deleteGroup = DispatchGroup()
      for old in existing {
        let oldName = old.name
        let oldDom = old.domain.lowercased()
        if replaceConflicts.contains(where: { $0.0 == oldName && $0.1 == oldDom }) {
          deleteGroup.enter()
          store.delete(old) {
            deleteGroup.leave()
          }
        }
      }
      deleteGroup.notify(queue: .main) {
        let setGroup = DispatchGroup()
        for cookie in parsedCookies {
          setGroup.enter()
          store.setCookie(cookie) {
            setGroup.leave()
          }
        }
        setGroup.notify(queue: .main) {
          store.getAllCookies { _ in
            completion()
          }
        }
      }
    }
  }

  @objc public func copyProfileCookie(_ invoke: Invoke) {
    do {
      let args = try invoke.parseArgs(CopyProfileCookieArgs.self)
      if let text = args.text, !text.isEmpty {
        DispatchQueue.main.async {
          UIPasteboard.general.setItems(
            [["public.utf8-plain-text": text]],
            options: [.localOnly: true]
          )
          invoke.resolve()
        }
        return
      }
      guard let parsedUuid = UUID(uuidString: args.uuid),
            let entryUrl = URL(string: args.url),
            let entryHost = entryUrl.host?.lowercased() else {
        invoke.reject(AccountSessionLanguage.text( "Invalid account ID or entry URL",  "ID akun atau URL masuk tidak valid"))
        return
      }
      let normUuid = args.uuid.lowercased()

      let finishCopy: ([HTTPCookie]) -> Void = { cookies in
        guard let header = Self.buildCopyCookieHeader(from: cookies, entryHost: entryHost) else {
          invoke.reject(AccountSessionLanguage.text( "No cookies to copy yet. Please sign in first.",  "Belum ada Cookie yang bisa disalin untuk akun ini. Masuk dulu."))
          return
        }
        UIPasteboard.general.setItems(
          [["public.utf8-plain-text": header]],
          options: [.localOnly: true]
        )
        invoke.resolve()
      }

      DispatchQueue.main.async {
        if #available(iOS 17.0, *) {
          let store = WKWebsiteDataStore(forIdentifier: parsedUuid)
          store.httpCookieStore.getAllCookies(finishCopy)
        } else if let activeWv = AccountSessionCoordinator.shared.activeWebViewIfMatching(uuid: normUuid) {
          activeWv.configuration.websiteDataStore.httpCookieStore.getAllCookies { cookies in
            LegacyCookieVault.shared.saveCookies(uuid: normUuid, cookies: cookies)
            finishCopy(cookies)
          }
        } else {
          finishCopy(LegacyCookieVault.shared.loadCookies(uuid: normUuid))
        }
      }
    } catch {
      invoke.reject(AccountSessionLanguage.text(
        "Failed to copy cookies: \(error.localizedDescription)",  "Gagal menyalin Cookie: \(error.localizedDescription)"
      ))
    }
  }

  @objc public func importProfileCookies(_ invoke: Invoke) {
    do {
      let args = try invoke.parseArgs(ImportProfileCookiesArgs.self)
      guard let parsedUuid = UUID(uuidString: args.uuid),
            let defaultUrl = URL(string: args.url) else {
        invoke.reject(AccountSessionLanguage.text( "Invalid account ID or service URL",  "ID akun atau URL layanan tidak valid"))
        return
      }
      let normUuid = args.uuid.lowercased()

      DispatchQueue.main.async {
        let (parsedCookies, replaceConflicts) = Self.parseIncomingCookies(args: args, defaultUrl: defaultUrl)
        if parsedCookies.isEmpty {
          invoke.reject(AccountSessionLanguage.text( "No valid cookies found for iOS profile. Check format.",  "Tidak ada Cookie valid untuk profil iOS. Periksa format."))
          return
        }

        if #available(iOS 17.0, *) {
          let store = WKWebsiteDataStore(forIdentifier: parsedUuid)
          Self.applyCookiesToStore(
            store.httpCookieStore,
            parsedCookies: parsedCookies,
            replaceConflicts: replaceConflicts
          ) {
            _ = store
            invoke.resolve()
          }
        } else {
          LegacyCookieVault.shared.mergeAndSaveCookies(
            uuid: normUuid,
            incoming: parsedCookies,
            replaceConflicts: replaceConflicts
          )
          if let activeWv = AccountSessionCoordinator.shared.activeWebViewIfMatching(uuid: normUuid) {
            Self.applyCookiesToStore(
              activeWv.configuration.websiteDataStore.httpCookieStore,
              parsedCookies: parsedCookies,
              replaceConflicts: replaceConflicts
            ) {
              invoke.resolve()
            }
          } else {
            invoke.resolve()
          }
        }
      }
    } catch {
      invoke.reject(AccountSessionLanguage.text(
        "Failed to import cookies: \(error.localizedDescription)",  "Gagal mengimpor Cookie: \(error.localizedDescription)"
      ))
    }
  }

  @objc public func exportProfileCookies(_ invoke: Invoke) {
    do {
      let args = try invoke.parseArgs(ExportProfileCookiesArgs.self)
      guard let parsedUuid = UUID(uuidString: args.uuid) else {
        invoke.reject(AccountSessionLanguage.text( "Invalid account profile ID",  "ID profil akun tidak valid"))
        return
      }
      let normUuid = args.uuid.lowercased()
      let allowed = args.allowedHosts
        .map { $0.trimmingCharacters(in: CharacterSet(charactersIn: ".")).lowercased() }
        .filter { !$0.isEmpty }
      DispatchQueue.main.async {
        if #available(iOS 17.0, *) {
          let store = WKWebsiteDataStore(forIdentifier: parsedUuid)
          store.httpCookieStore.getAllCookies { cookies in
            invoke.resolve(ExportProfileCookiesResult(
              cookies: Self.buildExportCookieItems(from: cookies, allowed: allowed)
            ))
          }
        } else if let activeWv = AccountSessionCoordinator.shared.activeWebViewIfMatching(uuid: normUuid) {
          activeWv.configuration.websiteDataStore.httpCookieStore.getAllCookies { cookies in
            LegacyCookieVault.shared.saveCookies(uuid: normUuid, cookies: cookies)
            invoke.resolve(ExportProfileCookiesResult(
              cookies: Self.buildExportCookieItems(from: cookies, allowed: allowed)
            ))
          }
        } else {
          let cookies = LegacyCookieVault.shared.loadCookies(uuid: normUuid)
          invoke.resolve(ExportProfileCookiesResult(
            cookies: Self.buildExportCookieItems(from: cookies, allowed: allowed)
          ))
        }
      }
    } catch {
      invoke.reject(AccountSessionLanguage.text(
        "Failed to export cookies: \(error.localizedDescription)",  "Gagal mengekspor Cookie: \(error.localizedDescription)"
      ))
    }
  }

  // v0.6.7-ID: browser ringan di dalam aplikasi — WKWebView sendiri
  // (BrowserViewController), bukan SFSafariViewController yang membuka UI Safari.
  @objc public func openBrowserWebView(_ invoke: Invoke) {
    do {
      let args = try invoke.parseArgs(OpenExternalUrlArgs.self)
      guard let url = URL(string: args.url),
            let scheme = url.scheme?.lowercased(),
            scheme == "http" || scheme == "https" else {
        invoke.reject(AccountSessionLanguage.text( "Only http/https URLs are allowed",  "Hanya tautan http/https yang boleh dibuka"))
        return
      }
      DispatchQueue.main.async {
        guard let presenter = self.resolvePresenterViewController() else {
          invoke.reject(AccountSessionLanguage.text( "Unable to find root view controller",  "Tidak dapat menemukan view controller root iOS"))
          return
        }
        let browser = BrowserViewController(url: url)
        browser.modalPresentationStyle = .fullScreen
        presenter.present(browser, animated: true) {
          invoke.resolve()
        }
      }
    } catch {
      invoke.reject(AccountSessionLanguage.text( "Invalid browser URL arguments",  "Argumen URL browser tidak valid"))
    }
  }

  @objc public func openExternalUrl(_ invoke: Invoke) {
    do {
      let args = try invoke.parseArgs(OpenExternalUrlArgs.self)
      guard let url = URL(string: args.url),
            let scheme = url.scheme?.lowercased(),
            scheme == "http" || scheme == "https" else {
        invoke.reject(AccountSessionLanguage.text( "Only http/https external URLs are allowed",  "Hanya tautan eksternal http/https yang boleh dibuka"))
        return
      }
      DispatchQueue.main.async {
        UIApplication.shared.open(url, options: [:]) { ok in
          if ok {
            invoke.resolve()
          } else {
            invoke.reject(AccountSessionLanguage.text( "Failed to open URL in Safari",  "Gagal membuka URL di Safari"))
          }
        }
      }
    } catch {
      invoke.reject(AccountSessionLanguage.text( "Invalid external URL arguments",  "Argumen tautan eksternal tidak valid"))
    }
  }

  private var activeAuthSession: ASWebAuthenticationSession?
  private var activeAuthAnchor: IosWebAuthPresentationAnchor?

  @objc public func authenticateWebSession(_ invoke: Invoke) {
    do {
      let args = try invoke.parseArgs(AuthenticateWebSessionArgs.self)
      guard let url = URL(string: args.url), url.scheme?.lowercased() == "https" else {
        invoke.reject(AccountSessionLanguage.text( "Invalid authorization URL",  "URL otorisasi tidak valid"))
        return
      }
      let scheme = args.callbackScheme.trimmingCharacters(in: .whitespacesAndNewlines)
      guard !scheme.isEmpty else {
        invoke.reject(AccountSessionLanguage.text( "Invalid callback scheme",  "Skema callback tidak valid"))
        return
      }
      DispatchQueue.main.async { [weak self] in
        guard let self = self else {
          invoke.reject(AccountSessionLanguage.text( "Plugin deallocated",  "Plugin telah dilepas"))
          return
        }
        let anchorWindow = UIApplication.shared.connectedScenes
          .compactMap { $0 as? UIWindowScene }
          .flatMap { $0.windows }
          .first { $0.isKeyWindow }
          ?? UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .flatMap { $0.windows }
            .first
        let anchor = IosWebAuthPresentationAnchor(window: anchorWindow)
        let session = ASWebAuthenticationSession(
          url: url,
          callbackURLScheme: scheme
        ) { [weak self] callbackURL, error in
          DispatchQueue.main.async {
            self?.activeAuthSession = nil
            self?.activeAuthAnchor = nil
          }
          if let callbackURL = callbackURL {
            invoke.resolve(AuthenticateWebSessionResult(callbackUrl: callbackURL.absoluteString))
            return
          }
          if let nsErr = error as NSError?,
             nsErr.domain == ASWebAuthenticationSessionErrorDomain,
             nsErr.code == ASWebAuthenticationSessionError.canceledLogin.rawValue {
            invoke.reject(AccountSessionLanguage.text( "System browser sign-in cancelled",  "Masuk lewat browser sistem dibatalkan"))
            return
          }
          invoke.reject(AccountSessionLanguage.text(
            "System browser sign-in failed: \(error?.localizedDescription ?? "Unknown error")",  "Masuk lewat browser sistem gagal: \(error?.localizedDescription ?? "Kesalahan tidak diketahui")"
          ))
        }
        session.presentationContextProvider = anchor
        session.prefersEphemeralWebBrowserSession = args.ephemeral ?? true
        self.activeAuthAnchor = anchor
        self.activeAuthSession = session
        if !session.start() {
          self.activeAuthSession = nil
          self.activeAuthAnchor = nil
          invoke.reject(AccountSessionLanguage.text( "Unable to start iOS sign-in session",  "Tidak dapat membuka jendela masuk sistem iOS"))
        }
      }
    } catch {
      invoke.reject(AccountSessionLanguage.text( "Invalid auth session arguments",  "Argumen sesi otorisasi sistem tidak valid"))
    }
  }

  @objc public func fetchText(_ invoke: Invoke) {
    do {
      let args = try invoke.parseArgs(FetchTextArgs.self)
      guard let url = URL(string: args.url),
            url.scheme?.lowercased() == "https" else {
        invoke.reject(AccountSessionLanguage.text( "Only HTTPS update URLs are allowed",  "Hanya URL pembaruan HTTPS yang diizinkan"))
        return
      }
      var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
      if !args.userAgent.isEmpty {
        req.setValue(args.userAgent, forHTTPHeaderField: "User-Agent")
      }
      if let accept = args.accept, !accept.isEmpty {
        req.setValue(accept, forHTTPHeaderField: "Accept")
      }

      let delegate = HttpsOnlyRedirectDelegate()
      let session = URLSession(configuration: .ephemeral, delegate: delegate, delegateQueue: nil)
      let task = session.dataTask(with: req) { data, response, err in
        session.finishTasksAndInvalidate()
        if let err = err {
          invoke.reject(AccountSessionLanguage.text(
            "Network request failed: \(err.localizedDescription)",  "Permintaan jaringan gagal: \(err.localizedDescription)"
          ))
          return
        }
        guard let httpResp = response as? HTTPURLResponse,
              httpResp.url?.scheme?.lowercased() == "https" else {
          invoke.reject(AccountSessionLanguage.text( "Redirect to non-HTTPS URL rejected",  "Pengalihan respons pembaruan ke URL non-HTTPS ditolak"))
          return
        }
        let payload = data ?? Data()
        if payload.count > 2 * 1024 * 1024 {
          invoke.reject(AccountSessionLanguage.text( "Response body too large",  "Konten respons terlalu besar"))
          return
        }
        let body = String(data: payload, encoding: .utf8) ?? ""
        invoke.resolve(FetchTextResult(status: UInt16(httpResp.statusCode), body: body))
      }
      task.resume()
    } catch {
      invoke.reject(AccountSessionLanguage.text( "Invalid network request arguments",  "Argumen permintaan jaringan tidak valid"))
    }
  }

  @objc public func httpRequest(_ invoke: Invoke) {
    do {
      let args = try invoke.parseArgs(HttpRequestArgs.self)
      let method = args.method.uppercased()
      let allowedMethods: Set<String> = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS", "MKCOL", "PROPFIND"]
      guard allowedMethods.contains(method) else {
        invoke.reject(AccountSessionLanguage.text( "Unsupported HTTP method",  "Metode HTTP tidak didukung"))
        return
      }
      guard let url = URL(string: args.url),
            let scheme = url.scheme?.lowercased() else {
        invoke.reject(AccountSessionLanguage.text( "Invalid request URL",  "URL permintaan tidak valid"))
        return
      }
      let allowLocalHttp = scheme == "http" && Self.isPrivateOrLocalHost(url.host ?? "")
      guard scheme == "https" || allowLocalHttp else {
        invoke.reject(AccountSessionLanguage.text( "Only HTTPS or private LAN HTTP URLs are allowed",  "Hanya URL HTTPS atau HTTP LAN privat (WebDAV) yang diizinkan"))
        return
      }
      var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30)
      req.httpMethod = method
      if let headers = args.headers {
        for (k, v) in headers {
          req.setValue(v, forHTTPHeaderField: k)
        }
      }
      if let body = args.body, method == "POST" || method == "PUT" || method == "PATCH" {
        req.httpBody = body.data(using: .utf8)
      }

      let delegate = NoRedirectDelegate()
      let session = URLSession(configuration: .ephemeral, delegate: delegate, delegateQueue: nil)
      let task = session.dataTask(with: req) { data, response, err in
        session.finishTasksAndInvalidate()
        if let err = err {
          invoke.reject(AccountSessionLanguage.text(
            "Network request failed: \(err.localizedDescription)",  "Permintaan jaringan gagal: \(err.localizedDescription)"
          ))
          return
        }
        guard let httpResp = response as? HTTPURLResponse else {
          invoke.reject(AccountSessionLanguage.text( "Invalid HTTP response",  "Respons HTTP tidak valid"))
          return
        }
        if !allowLocalHttp && httpResp.url?.scheme?.lowercased() != "https" {
          invoke.reject(AccountSessionLanguage.text( "Redirect to non-HTTPS URL rejected",  "Pengalihan respons ke URL non-HTTPS ditolak"))
          return
        }
        let payload = data ?? Data()
        if payload.count > 16 * 1024 * 1024 {
          invoke.reject(AccountSessionLanguage.text( "Response body too large",  "Konten respons terlalu besar"))
          return
        }
        let body = String(data: payload, encoding: .utf8) ?? ""
        invoke.resolve(FetchTextResult(status: UInt16(httpResp.statusCode), body: body))
      }
      task.resume()
    } catch {
      invoke.reject(AccountSessionLanguage.text( "Invalid network request arguments",  "Argumen permintaan jaringan tidak valid"))
    }
  }

  private static func isPrivateOrLocalHost(_ host: String) -> Bool {
    let lower = host.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    if lower == "localhost" || lower.hasSuffix(".local") || lower == "127.0.0.1" || lower == "::1" || lower == "[::1]" {
      return true
    }
    let parts = lower.split(separator: ".").compactMap { Int($0) }
    guard parts.count == 4, parts.allSatisfy({ (0...255).contains($0) }) else {
      return false
    }
    if parts[0] == 10 || parts[0] == 127 {
      return true
    }
    if parts[0] == 192 && parts[1] == 168 {
      return true
    }
    if parts[0] == 172 && (16...31).contains(parts[1]) {
      return true
    }
    if parts[0] == 169 && parts[1] == 254 {
      return true
    }
    return false
  }

  @objc public func scanQrCode(_ invoke: Invoke) {
    DispatchQueue.main.async { [weak self] in
      guard let self = self, let presenter = self.resolvePresenterViewController() else {
        invoke.reject(AccountSessionLanguage.text( "Could not open the QR scanner",  "Tidak dapat membuka pemindai QR"))
        return
      }
      let vc = QrScannerViewController { content, cancelled, error in
        if let error = error {
          invoke.reject(error)
        } else if cancelled {
          invoke.resolve(ScanQrCodeResult(content: "", cancelled: true))
        } else {
          invoke.resolve(ScanQrCodeResult(content: content ?? "", cancelled: false))
        }
      }
      presenter.present(vc, animated: true)
    }
  }

  private func resolvePresenterViewController() -> UIViewController? {
    var topVC: UIViewController? = manager.viewController
    if topVC == nil {
      let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
      topVC = scenes
        .flatMap { $0.windows }
        .first { $0.isKeyWindow }?
        .rootViewController
    }
    while let presented = topVC?.presentedViewController {
      topVC = presented
    }
    return topVC
  }

  private static func resolveTargetUrl(fromSetCookieHeader header: String, fallback: URL) -> URL {
    for part in header.split(separator: ";").dropFirst() {
      let kv = part.trimmingCharacters(in: .whitespacesAndNewlines)
      if kv.lowercased().hasPrefix("domain=") {
        let rawDomain = String(kv.dropFirst("domain=".count))
          .trimmingCharacters(in: CharacterSet(charactersIn: " .\""))
        if !rawDomain.isEmpty, let url = URL(string: "https://\(rawDomain)/") {
          return url
        }
      }
    }
    return fallback
  }
}

private final class NoRedirectDelegate: NSObject, URLSessionTaskDelegate {
  func urlSession(
    _ session: URLSession,
    task: URLSessionTask,
    willPerformHTTPRedirection response: HTTPURLResponse,
    newRequest request: URLRequest,
    completionHandler: @escaping (URLRequest?) -> Void
  ) {
    completionHandler(nil)
  }
}

private final class IosWebAuthPresentationAnchor: NSObject, ASWebAuthenticationPresentationContextProviding {
  private weak var window: UIWindow?

  init(window: UIWindow?) {
    self.window = window
  }

  func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
    if let window = window {
      return window
    }
    return UIWindow()
  }
}

private final class HttpsOnlyRedirectDelegate: NSObject, URLSessionTaskDelegate {
  func urlSession(
    _ session: URLSession,
    task: URLSessionTask,
    willPerformHTTPRedirection response: HTTPURLResponse,
    newRequest request: URLRequest,
    completionHandler: @escaping (URLRequest?) -> Void
  ) {
    if request.url?.scheme?.lowercased() == "https" {
      completionHandler(request)
    } else {
      completionHandler(nil)
    }
  }
}
