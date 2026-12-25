import Capacitor
import UIKit
import UserNotifications

/// Remembers when each reminder really appeared: when it is tapped, when it arrives while the app is open,
/// or when it is still in Notification Center the next time the app looks. The iPhone twin of ReminderLog.java.
final class ReminderLog: NSObject, UNUserNotificationCenterDelegate {

    static let shared = ReminderLog()

    private let key = "reminder_log"
    private let keepFor: TimeInterval = 14 * 24 * 60 * 60
    private var waiting: [(NotificationRouter) -> Void] = []

    /// Only a test build keeps this log: the privacy page of a release does not mention it. "release" comes from scripts/build.mjs.
    private let keeps: Bool = {
        guard let url = Bundle.main.url(forResource: "config", withExtension: "json", subdirectory: "public"),
              let data = try? Data(contentsOf: url),
              let config = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return false }
        return config["release"] as? Bool != true
    }()

    /// Capacitor's own handler. A reminder that opened the app can come before it exists, so that tap waits here.
    weak var router: NotificationRouter? {
        didSet {
            guard let router else { return }
            waiting.forEach { $0(router) }
            waiting = []
        }
    }

    /// Notification id -> arrival in milliseconds, at most 14 days back.
    private(set) var arrivals: [String: Double] {
        get {
            let oldest = (Date().timeIntervalSince1970 - keepFor) * 1000
            return (UserDefaults.standard.dictionary(forKey: key) as? [String: Double] ?? [:]).filter { $0.value > oldest }
        }
        set { UserDefaults.standard.set(newValue, forKey: key) }
    }

    private func record(_ shown: [UNNotification]) {
        guard keeps else { return }
        var log = arrivals
        for one in shown where log[one.request.identifier] == nil {
            log[one.request.identifier] = (one.date.timeIntervalSince1970 * 1000).rounded()
        }
        arrivals = log
    }

    func capture(_ done: @escaping ([String: Double]) -> Void) {
        UNUserNotificationCenter.current().getDeliveredNotifications { shown in
            DispatchQueue.main.async {
                self.record(shown)
                done(self.arrivals)
            }
        }
    }

    func forget(_ id: String?) {
        let center = UNUserNotificationCenter.current()
        if let id {
            center.removeDeliveredNotifications(withIdentifiers: [id])
            arrivals[id] = nil
        } else {
            center.removeAllDeliveredNotifications()
            arrivals = [:]
        }
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        DispatchQueue.main.async {
            self.record([notification])
            guard let router = self.router else { return done([.banner, .list, .sound]) }
            router.userNotificationCenter(center, willPresent: notification, withCompletionHandler: done)
        }
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler done: @escaping () -> Void) {
        DispatchQueue.main.async {
            self.record([response.notification])
            guard let router = self.router else {
                self.waiting.append { $0.userNotificationCenter(center, didReceive: response, withCompletionHandler: {}) }
                return done()
            }
            router.userNotificationCenter(center, didReceive: response, withCompletionHandler: done)
        }
    }
}

@objc(ReminderLogPlugin)
final class ReminderLogPlugin: CAPPlugin, CAPBridgedPlugin {

    let identifier = "ReminderLogPlugin"
    let jsName = "ReminderLog"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "arrivals", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "forget", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openAppInfo", returnType: CAPPluginReturnPromise)
    ]

    /// When each reminder appeared: { items: [{ id, at }] }, at in milliseconds.
    @objc func arrivals(_ call: CAPPluginCall) {
        ReminderLog.shared.capture { log in
            call.resolve(["items": log.map { ["id": $0.key, "at": $0.value] as JSObject }])
        }
    }

    /// Forget one reminder ({ id }) or all of them, and take it off the screen so it is not counted again.
    @objc func forget(_ call: CAPPluginCall) {
        let id = call.getInt("id").map(String.init)
        DispatchQueue.main.async {
            ReminderLog.shared.forget(id)
            call.resolve()
        }
    }

    /// The iPhone's own page for this app: notifications and location.
    /// { page: "notifikasi" } opens the notification switches of the app; anything else opens the page of the app.
    @objc func openAppInfo(_ call: CAPPluginCall) {
        let page = call.getString("page") == "notifikasi" ? UIApplication.openNotificationSettingsURLString : UIApplication.openSettingsURLString
        DispatchQueue.main.async {
            guard let url = URL(string: page) else { return call.reject("no settings page") }
            UIApplication.shared.open(url) { $0 ? call.resolve() : call.reject("settings did not open") }
        }
    }
}

/// Capacitor's screen, plus the app's own small plugin.
final class AppViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(ReminderLogPlugin())
        ReminderLog.shared.router = bridge?.notificationRouter
    }
}
