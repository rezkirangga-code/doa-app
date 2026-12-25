import XCTest

/// Uses the real app in the iPhone simulator, like a person would. Started by scripts/ios-check.sh, which installs
/// the app fresh before each test and sets the network, the place and the sizes of the phone's safe areas.
final class AppUITests: XCTestCase {

    let app = XCUIApplication()
    let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    let env = ProcessInfo.processInfo.environment
    var safeTop: CGFloat { CGFloat(Double(env["SAFE_TOP"] ?? "0") ?? 0) }
    var safeBottom: CGFloat { CGFloat(Double(env["SAFE_BOTTOM"] ?? "0") ?? 0) }
    var web: XCUIElement { app.webViews.firstMatch }
    lazy var size: CGSize = app.windows.firstMatch.frame.size // upright; measured once, because every question to the screen is slow
    var typing = false // the keyboard is only looked for after something was typed

    override func setUp() {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
    }

    override func tearDown() {
        if (testRun?.totalFailureCount ?? 0) > 0 { shot("gagal-\(name.filter { $0.isLetter })") }
        XCUIDevice.shared.orientation = .portrait
    }

    // MARK: small helpers

    func shot(_ name: String, settle: TimeInterval = 0.6) {
        Thread.sleep(forTimeInterval: settle)
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }

    func control(_ label: String, exact: Bool = false, contains: Bool = false) -> XCUIElement {
        let how = exact ? "==" : contains ? "CONTAINS" : "BEGINSWITH"
        let types: [XCUIElement.ElementType] = [.button, .switch, .toggle, .link, .other]
        let p = NSPredicate(format: "label \(how) %@ AND elementType IN %@", label, types.map { $0.rawValue })
        return web.descendants(matching: .any).matching(p).firstMatch
    }

    func text(_ part: String) -> XCUIElement {
        web.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", part)).firstMatch
    }

    func see(_ part: String, _ wait: TimeInterval = 10, line: UInt = #line) {
        XCTAssertTrue(text(part).waitForExistence(timeout: wait), "not on screen: \(part)", line: line)
    }

    func gone(_ part: String, line: UInt = #line) {
        XCTAssertTrue(text(part).waitForNonExistence(timeout: 5), "still on screen: \(part)", line: line)
    }

    func drag(_ from: CGFloat, _ to: CGFloat) {
        let a = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: from))
        a.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: to)),
                withVelocity: 900, thenHoldForDuration: 0.15)
    }

    /// Where free space ends: above the home bar, or above the keyboard and its small toolbar.
    var bottom: CGFloat {
        guard typing else { return size.height - safeBottom }
        let k = app.keyboards.firstMatch
        return k.exists ? min(k.frame.minY - 50, size.height - safeBottom) : size.height - safeBottom
    }

    /// Beranda draws itself again within the first seconds of every minute. A button asked about in that moment is
    /// replaced under the question, and that stops the whole test, so wait until the new minute has been drawn.
    func waitForMinute() {
        let second = Calendar.current.component(.second, from: Date())
        guard second >= 48 || second < 10, text("Harimu, langkah demi langkah").exists else { return }
        Thread.sleep(forTimeInterval: Double((70 - second) % 60))
    }

    func isClear(_ c: XCUIElement) -> Bool {
        waitForMinute()
        guard c.exists else { return false }
        var f = c.frame
        // Asking a button that is being redrawn whether it can be touched stops the whole test: wait until it stands still.
        for _ in 0..<5 {
            Thread.sleep(forTimeInterval: 0.2)
            guard c.exists else { return false }
            let now = c.frame
            if now == f { break }
            f = now
        }
        return !f.isEmpty && f.minX >= 0 && f.minY >= safeTop && f.maxY <= bottom && c.isHittable
    }

    /// Scrolls until the control can be touched and is not under the clock, the camera or the home bar.
    @discardableResult
    func reach(_ label: String, exact: Bool = false, contains: Bool = false, line: UInt = #line) -> XCUIElement {
        let c = control(label, exact: exact, contains: contains)
        XCTAssertTrue(c.waitForExistence(timeout: 10), "no button: \(label)", line: line)
        for _ in 0..<25 where !isClear(c) {
            let typing = self.typing && app.keyboards.firstMatch.exists
            c.frame.midY < bottom / 2 ? drag(0.25, typing ? 0.4 : 0.6) : drag(typing ? 0.45 : 0.7, typing ? 0.25 : 0.35)
        }
        XCTAssertTrue(isClear(c), "cannot be touched, or outside the safe area: \(label) \(c.frame) of \(size)", line: line)
        return c
    }

    func tap(_ label: String, exact: Bool = false, contains: Bool = false, line: UInt = #line) {
        reach(label, exact: exact, contains: contains, line: line).tap()
    }

    /// The same without scrolling: for the way back and the main menu, which must be there at once.
    func clear(_ label: String, exact: Bool = false, line: UInt = #line) {
        let c = control(label, exact: exact)
        XCTAssertTrue(c.waitForExistence(timeout: 10), "no button: \(label)", line: line)
        Thread.sleep(forTimeInterval: 0.3)
        XCTAssertTrue(isClear(c), "not visible at once, or outside the safe area: \(label) \(c.frame) of \(size)", line: line)
    }

    func type(_ words: String, in field: XCUIElement, line: UInt = #line) {
        XCTAssertTrue(field.waitForExistence(timeout: 10), "no field for: \(words)", line: line)
        field.tap()
        field.typeText(words)
        typing = true
    }

    /// Finds a city by typing, the way a person would.
    func pick(_ city: String) {
        type(String(city.split(separator: " ").last!), in: web.searchFields.firstMatch)
        tap(city)
        see("Apa yang sedang kamu doakan?")
        typing = false
    }

    func swipeBack() {
        let a = app.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0.5)).withOffset(CGVector(dx: 3, dy: 0))
        a.press(forDuration: 0.05, thenDragTo: a.withOffset(CGVector(dx: 230, dy: 0)))
    }

    /// Answers the iPhone's own permission question.
    func answer(_ labels: [String], _ name: String? = nil, line: UInt = #line) {
        let alert = board.alerts.firstMatch
        XCTAssertTrue(alert.waitForExistence(timeout: 60), "no permission question", line: line) // slow on a busy Mac
        if let name { shot(name) }
        for l in labels where alert.buttons[l].exists { return alert.buttons[l].tap() }
        XCTFail("buttons: \(alert.buttons.allElementsBoundByIndex.map { $0.label })", line: line)
    }

    func start(city: String = "Kota Bandung") {
        app.launch()
        see("Doa yang tepat", 40)
        tap("Mulai", exact: true)
        tap("Lanjut", exact: true)
        see("Waktu shalat untuk tempatmu")
        pick(city)
        tap("Lewati")
        see("Harimu, langkah demi langkah")
    }

    // MARK: tests

    // Every screen opens, clears the safe areas, and has a way back. The script runs the next four tests without
    // internet, in parts, because GitHub gives up on a Mac that is offline for about ten minutes.

    /// Closed and opened again: still works without internet, and remembers.
    func reopen() {
        app.terminate(); app.launch()
        see("Harimu, langkah demi langkah", 30); see("Kota Bandung")
    }

    func testFirstUse() {
        app.launch()
        see("Doa yang tepat", 40)
        clear("Mulai", exact: true)
        shot("01-mulai")
        tap("Mulai", exact: true)
        see("Cara kamu membaca")
        clear("Kembali")
        shot("02-bacaan")
        reach("Lanjut", exact: true)
        tap("Kembali"); see("Doa yang tepat")
        tap("Mulai", exact: true); see("Cara kamu membaca")
        swipeBack(); see("Doa yang tepat")
        tap("Mulai", exact: true)
        tap("Lanjut", exact: true); see("Waktu shalat untuk tempatmu")
        clear("Kembali")
        shot("03-kota")
        tap("Kembali"); see("Cara kamu membaca")
        tap("Lanjut", exact: true)
        type("Bandung", in: web.searchFields.firstMatch)
        shot("04-kota-cari")
        XCTAssertTrue(app.keyboards.firstMatch.exists, "no keyboard on screen")
        XCTAssertLessThanOrEqual(web.searchFields.firstMatch.frame.maxY, bottom, "the keyboard covers the search box")
        XCTAssertTrue(isClear(control("Kota Bandung")), "the keyboard covers the first result")
        tap("Kota Bandung")
        see("Apa yang sedang kamu doakan?")
        typing = false
        clear("Kembali")
        shot("05-topik")
        reach("Selesai", exact: true)
        swipeBack(); see("Waktu shalat untuk tempatmu")
        pick("Kota Bandung"); tap("Selesai", exact: true)
        see("Harimu, langkah demi langkah")
        reopen()
    }

    func testScreens() {
        start()
        clear("Pengaturan"); clear("Harian", exact: true)
        shot("06-beranda")
        tap("Harian", exact: true); see("Sunnah harian"); clear("Beranda", exact: true)
        shot("07-harian")
        swipeBack(); see("Harimu, langkah demi langkah")
        tap("Doa", exact: true); see("Doa dengan bahasamu, terpandu"); clear("Beranda", exact: true)
        shot("08-doa")
        tap("Beranda", exact: true); see("Harimu, langkah demi langkah")

        tap("Pengaturan"); see("Coba waktu lain"); clear("Kembali")
        shot("09-pengaturan")
        tap("Lokasi"); see("Waktu shalat untuk tempatmu"); clear("Kembali"); tap("Kembali"); see("Coba waktu lain")
        tap("Topik doa"); see("Apa yang sedang kamu doakan?"); clear("Kembali"); tap("Kembali"); see("Coba waktu lain")
        for (label, part, name) in [("Kebijakan privasi", "Yang disimpan di ponselmu", "10-privasi"), ("Ketentuan penggunaan", "Dari mana bacaannya", "11-ketentuan")] {
            tap(label); see(part); clear("Tutup")
            shot(name)
            tap("Tutup"); gone(part)
            tap(label); see(part); drag(0.8, 0.3); swipeBack(); gone(part)
        }
        if env["OFFLINE"] == "1" {
            tap("Periksa pembaruan isi")
            see("Belum bisa memeriksa", 30)
            for _ in 0..<2 { drag(0.6, 0.4) }
            shot("12-tanpa-internet")
        }
        for _ in 0..<8 where !control("Kembali").isHittable { drag(0.3, 0.8) }
        tap("Kembali"); see("Harimu, langkah demi langkah")

        reopen()
    }

    /// One complete dzikir with every screen on the way.
    func testDzikir() {
        start()
        tap("Harian", exact: true); see("Sunnah harian")
        tap("Setelah shalat fardhu", contains: true); see("Yang akan kamu lalui"); clear("Kembali"); clear("Mulai", exact: true)
        shot("13-pilih")
        tap("Tampilan bacaan"); see("Ukuran tulisan Arab"); clear("Tutup"); reach("Selesai", exact: true); tap("Tutup")
        tap("Kembali"); see("Sunnah harian")
        tap("Setelah shalat fardhu", contains: true); tap("Ringkas", exact: true); tap("Mulai", exact: true)
        see("Langkah 1 dari"); clear("Berhenti"); clear("Sebelumnya"); clear("Lanjut")
        shot("14-langkah")
        tap("HR.", contains: true); see("Sumber dan derajat"); clear("Tutup")
        shot("15-sumber")
        swipeBack(); gone("Sumber dan derajat")
        swipeBack(); see("Berhenti di sini?")
        shot("16-berhenti")
        tap("Lanjutkan", exact: true); gone("Berhenti di sini?")
        see("bagian 1 dari 2")
        for n in 1...3 { tap("Ketuk untuk menghitung"); see("\(n) dari 3") }
        see("Sudah cukup")
        tap("Lanjut"); see("bagian 2 dari 2"); tap("Sebelumnya"); see("bagian 1 dari 2")
        var steps = 0
        while !text("Alhamdulillah").exists || control("Sebelumnya").exists {
            steps += 1
            XCTAssertLessThan(steps, 40, "the dzikir never ends")
            clear("Berhenti")
            let next = control("Lanjut"), end = control("Selesai", exact: true)
            (next.exists ? next : end).tap()
            Thread.sleep(forTimeInterval: 0.3)
        }
        XCTAssertGreaterThanOrEqual(steps, 9, "the dzikir skipped screens")
        see("Kembali ke Beranda"); reach("Kembali ke Beranda")
        shot("17-selesai")
        tap("Kenapa doa terasa belum dijawab?"); see("Bukan untuk menyalahkan diri"); clear("Kembali", exact: true)
        shot("18-panduan")
        tap("Kembali", exact: true); see("Kembali ke Beranda")
        tap("Kembali ke Beranda"); see("Harimu, langkah demi langkah")
        reopen()
    }

    /// Night colours, and the phone on its side.
    func testNight() {
        start()
        tap("Pengaturan"); tap("1/3 malam"); see("Harimu, langkah demi langkah")
        Thread.sleep(forTimeInterval: 3)
        shot("19-malam")
        XCUIDevice.shared.orientation = .landscapeLeft
        Thread.sleep(forTimeInterval: 1.5)
        XCTAssertTrue(control("Harian", exact: true).isHittable)
        shot("20-mendatar")
        XCUIDevice.shared.orientation = .portrait
        Thread.sleep(forTimeInterval: 1.5)

        reopen()
    }

    /// The reminder: permission, plan, arrival in another app, and a tap that opens dzikir pagi. Then again with the app closed.
    func testReminder() {
        start()
        tap("Pengaturan"); tap("Ingatkan dzikir pagi")
        answer(["Allow", "Izinkan"], "30-izin-notifikasi")
        see("Berikutnya")
        for _ in 0..<3 where !control("Coba, muncul 1 menit lagi").isHittable { drag(0.7, 0.4) }
        shot("31-pengingat")
        for closed in [false, true, true] {
            tap("Coba, muncul 1 menit lagi")
            see("Tutup aplikasi dan tunggu", 5)
            Thread.sleep(forTimeInterval: 1)
            if closed {
                app.terminate()
                XCTAssertTrue(app.wait(for: .notRunning, timeout: 20), "the app is not closed")
            } else { XCUIDevice.shared.press(.home) }
            let banner = board.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "Percobaan pengingat")).firstMatch
            XCTAssertTrue(banner.waitForExistence(timeout: 100), "the reminder did not appear (closed: \(closed))")
            shot(closed ? "33-pengingat-aplikasi-tertutup" : "32-pengingat-muncul", settle: 0) // it leaves by itself after a few seconds
            banner.tap()
            XCTAssertTrue(app.wait(for: .runningForeground, timeout: 60), "a tap on the reminder did not open the app (closed: \(closed))")
            see("Yang akan kamu lalui", 20); see("Dzikir pagi")
            tap("Kembali"); tap("Pengaturan")
            for _ in 0..<4 where !text("Percobaan ·").exists { Thread.sleep(forTimeInterval: 1) }
            see("Percobaan ·")
            let row = text("Percobaan ·").label
            XCTAssertTrue(row.contains("muncul") && !row.contains("tidak tercatat"), "arrival not recorded: \(row)")
            print("ARRIVAL closed=\(closed): \(row)")
        }
        for _ in 0..<6 where !control("Kirim catatan pengingat").isHittable { drag(0.7, 0.4) }
        shot("34-catatan-pengingat")
    }

    /// Both buttons open the iPhone's settings, closed before and still open; the script checks in iOS's log that the right
    /// page was asked for. The simulator has no such pages, so that the page itself appears must be tried on a real iPhone.
    func testPhoneSettings() {
        continueAfterFailure = true
        let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
        func opens(_ page: String, _ name: String) {
            XCTAssertTrue(settings.wait(for: .runningForeground, timeout: 30), "iPhone settings did not open: \(name)")
            let row = settings.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", page)).firstMatch
            let title = settings.descendants(matching: .any).matching(NSPredicate(format: "label == 'Jalur Langit' AND elementType IN %@", [XCUIElement.ElementType.navigationBar.rawValue, XCUIElement.ElementType.staticText.rawValue])).firstMatch
            let there = row.waitForExistence(timeout: 10) && title.exists
            shot(name)
            print("SETTINGS \(name): settings opened; the app's own page \(there ? "appeared" : "NOT TESTED, the simulator does not have it")")
            XCTAssertEqual(settings.state, .runningForeground, "iPhone settings closed again: \(name)")
        }
        start()
        tap("Pengaturan"); tap("Ingatkan dzikir pagi"); answer(["Allow", "Izinkan"]); see("Berikutnya")
        settings.terminate()
        tap("Buka pengaturan iPhone"); opens("Allow Notifications", "35-pengaturan-notifikasi")
        app.activate()
        tap("Buka pengaturan iPhone"); opens("Allow Notifications", "36-pengaturan-notifikasi-lagi")
        app.activate()
        tap("Lokasi"); see("Waktu shalat untuk tempatmu"); tap("Pakai lokasi saya")
        answer(["Don’t Allow", "Don't Allow", "Jangan Izinkan"]); see("Tidak apa-apa, pilih kotamu saja")
        settings.terminate()
        tap("Buka pengaturan iPhone"); opens("Location", "37-pengaturan-lokasi")
        app.activate()
        tap("Buka pengaturan iPhone"); opens("Location", "38-pengaturan-lokasi-lagi")
    }

    /// Location refused, then allowed. The script puts the phone in Surakarta.
    func testLocation() {
        start()
        tap("Pengaturan"); tap("Lokasi"); see("Waktu shalat untuk tempatmu")
        tap("Pakai lokasi saya")
        answer(["Don’t Allow", "Don't Allow", "Jangan Izinkan"], "40-izin-lokasi")
        see("Tidak apa-apa, pilih kotamu saja"); clear("Tutup")
        shot("41-lokasi-ditolak")
        tap("Tutup")
        app.terminate()
        app.resetAuthorizationStatus(for: .location)
        app.launch(); see("Harimu, langkah demi langkah", 30)
        tap("Pengaturan"); tap("Lokasi"); tap("Pakai lokasi saya")
        answer(["Allow While Using App", "Izinkan Saat Menggunakan App"])
        see("Kota terdekat", 30); see("Kota Surakarta"); clear("Tutup")
        shot("42-kota-terdekat")
        tap("Kota Surakarta"); see("Coba waktu lain"); see("Kota Surakarta")
    }

    /// Notes go to the iPhone's share sheet; closing it brings you back.
    func testShare() {
        start()
        tap("Pengaturan"); tap("Catatan uji"); see("Di mana kamu terhenti"); clear("Tutup")
        type("tes", in: web.textViews.firstMatch)
        shot("50-catatan-papan-ketik")
        tap("Simpan catatan"); see("Catatan tersimpan", 5); typing = false
        tap("Catatan uji"); tap("Kirim 1 catatan")
        let sheet = app.otherElements["ActivityListView"].firstMatch
        XCTAssertTrue(sheet.waitForExistence(timeout: 20), "no share sheet")
        Thread.sleep(forTimeInterval: 1.5)
        shot("51-berbagi")
        let close = app.buttons.matching(NSPredicate(format: "identifier == 'header.closeButton' OR label == 'Close'")).firstMatch
        if close.exists && close.isHittable { close.tap() } else { app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.08)).tap() }
        XCTAssertTrue(sheet.waitForNonExistence(timeout: 10), "the share sheet stays open")
        see("Kirim 1 catatan"); tap("Tutup"); see("Coba waktu lain")
    }

    /// The script makes the bundled texts look older, so the app has to download, check and use the published ones.
    func testContentUpdate() {
        start()
        tap("Pengaturan")
        let p = NSPredicate(format: "label BEGINSWITH 'Isi diperbarui ke versi' OR label CONTAINS 'siap, dipakai saat'")
        XCTAssertTrue(web.descendants(matching: .any).matching(p).firstMatch.waitForExistence(timeout: 40), "texts were not updated")
        tap("Periksa pembaruan isi"); see("Isi sudah yang terbaru", 30)
        shot("60-pembaruan-isi")
    }
}
