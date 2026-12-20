import UIKit
import Capacitor
import UserNotifications
import AVFoundation
import WebKit

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate, WKScriptMessageHandler {

    var window: UIWindow?
    private var bridgeAttached = false
    private weak var attachedWebView: WKWebView?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        configureAudioSession()
        return true
    }

    private func configureAudioSession() {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
            try session.setActive(true)
        } catch {
            // Audio session activation may retry on foreground user gesture
        }
    }

    private func attachIosBridgeIfReady() {
        guard let capVC = window?.rootViewController as? CAPBridgeViewController,
              let webView = capVC.webView else {
            return
        }
        if bridgeAttached && attachedWebView === webView {
            syncPermissionStateToWeb(webView)
            return
        }
        webView.configuration.userContentController.removeScriptMessageHandler(forName: "cadenceIos")
        webView.configuration.userContentController.add(self, name: "cadenceIos")
        attachedWebView = webView
        bridgeAttached = true
        syncPermissionStateToWeb(webView)
    }

    private func syncPermissionStateToWeb(_ webView: WKWebView?) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let granted = settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional
            DispatchQueue.main.async {
                webView?.evaluateJavaScript("window.__onCadenceIosPerms && window.__onCadenceIosPerms(\(granted ? "true" : "false"))", completionHandler: nil)
            }
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "cadenceIos",
              let body = message.body as? [String: Any],
              let action = body["action"] as? String else {
            return
        }

        if action == "requestPermissions" {
            UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
                DispatchQueue.main.async {
                    self.attachedWebView?.evaluateJavaScript("window.__onCadenceIosPerms && window.__onCadenceIosPerms(\(granted ? "true" : "false"))", completionHandler: nil)
                }
            }
            return
        }

        if action == "checkPermissions" {
            syncPermissionStateToWeb(attachedWebView)
            return
        }

        if action == "replaceSchedule", let alarms = body["alarms"] as? [[String: Any]] {
            let center = UNUserNotificationCenter.current()
            center.getPendingNotificationRequests { requests in
                let cadenceIds = requests.map(\.identifier).filter { $0.hasPrefix("cadence_") }
                if !cadenceIds.isEmpty {
                    center.removePendingNotificationRequests(withIdentifiers: cadenceIds)
                }
                let nowMs = Date().timeIntervalSince1970 * 1000.0
                for item in alarms.prefix(32) {
                    guard let rawId = item["id"] as? String,
                          let title = item["title"] as? String,
                          let triggerAtMs = item["triggerAtMs"] as? Double,
                          triggerAtMs > nowMs else {
                        continue
                    }
                    let isHard = (item["isHard"] as? Bool) ?? false
                    let minutesBefore = (item["minutesBefore"] as? Int) ?? 0

                    let content = UNMutableNotificationContent()
                    content.title = isHard
                        ? (minutesBefore > 0 ? "HARD ALARM (\(minutesBefore)m left)" : "HARD MATH ALARM")
                        : "Cadence Reminder"
                    content.body = isHard
                        ? "\(title) — Open Cadence to solve & silence"
                        : title
                    content.sound = .default
                    if #available(iOS 15.0, *) {
                        content.interruptionLevel = isHard ? .timeSensitive : .active
                    }

                    let fireDate = Date(timeIntervalSince1970: triggerAtMs / 1000.0)
                    let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: fireDate)
                    let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)
                    let safeId = "cadence_" + String(rawId.hashValue)
                    let req = UNNotificationRequest(identifier: safeId, content: content, trigger: trigger)
                    center.add(req, withCompletionHandler: nil)
                }
            }
        }
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        if #available(iOS 14.0, *) {
            completionHandler([.banner, .list, .sound])
        } else {
            completionHandler([.alert, .sound])
        }
    }

    func applicationWillResignActive(_ application: UIApplication) {
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        configureAudioSession()
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        configureAudioSession()
        attachIosBridgeIfReady()
    }

    func applicationWillTerminate(_ application: UIApplication) {
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }
}
