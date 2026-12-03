// SPDX-License-Identifier: GPL-3.0-only
import Testing
import UIKit
@testable import murmur

/// The keyboard's letters in their states at the largest text they take
/// (ios/prd.json conventions.design, IOS-034): the bar's pieces stay in the
/// bar, none over another, every key is a tap target at least 44 points
/// tall, and with MURMUR_SHOTS set, each saves a picture to read.
@MainActor @Suite struct KeyboardRenderTests {
    let shots = FirstRunRenderTests()

    @Test(arguments: LettersPreview.Moment.allCases, [UIContentSizeCategory.large, .accessibilityExtraExtraExtraLarge])
    func theLettersFitTheirHeightAtTheLargestText(_ moment: LettersPreview.Moment, _ size: UIContentSizeCategory) async throws {
        let scene = try #require(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        window.traitOverrides.preferredContentSizeCategory = size
        let letters = LettersView(frame: CGRect(x: 0, y: 0, width: 375, height: LettersPreview.height))
        window.addSubview(letters)
        window.isHidden = false
        defer { window.isHidden = true }
        LettersPreview.stage(letters, moment)
        try await Task.sleep(for: .seconds(0.2))
        letters.layoutIfNeeded()
        letters.keys.layoutIfNeeded()
        let bar = CGRect(x: 0, y: 0, width: letters.bounds.width, height: LettersView.barHeight)
        let shown = [letters.pill, letters.status, letters.insertLast, letters.openNote, letters.fullAccess].filter { !$0.isHidden }
        #expect(!shown.isEmpty)
        let frames = shown.map { $0.convert($0.bounds, to: letters) }
        for (view, frame) in zip(shown, frames) {
            #expect(bar.insetBy(dx: -0.5, dy: -0.5).contains(frame), "\(type(of: view)) at \(frame) is outside the bar")
        }
        for (index, frame) in frames.enumerated() {
            for other in frames.dropFirst(index + 1) {
                #expect(!frame.intersects(other), "\(frame) overlaps \(other)")
            }
        }
        // The pill sits in the middle of the bar, where a thumb reaches it,
        // and its line always ends on its left.
        if !letters.pill.isHidden {
            #expect(abs(letters.pill.frame.midX - letters.bounds.midX) < 0.5, "the pill's middle is at \(letters.pill.frame.midX)")
            #expect(letters.status.isHidden || letters.status.convert(letters.status.bounds, to: letters).maxX <= letters.pill.frame.minX)
        }
        let padPlaced = letters.keys.placed.contains { $0.key == .pad }
        if moment == .noFullAccess {
            #expect(letters.pill.isHidden && letters.padKey.isHidden && !padPlaced && !letters.fullAccess.isHidden)
        } else {
            #expect(padPlaced && !letters.padKey.isHidden)
            #expect(letters.padKey.bounds.height >= 44 && letters.padKey.bounds.width >= 44)
        }
        if moment == .insertLast || moment == .noted {
            // The line keeps its say on the pill's left, and the offer sits
            // on its right, nearer a right thumb (LB's pick A, 2026-12-03).
            let offer = moment == .insertLast ? letters.insertLast : letters.openNote
            let pill = letters.pill.convert(letters.pill.bounds, to: letters)
            #expect(offer.bounds.height >= 44 && !offer.isHidden && !letters.status.isHidden)
            #expect(letters.status.bounds.width >= 80, "the line is \(letters.status.bounds.width) wide")
            #expect(offer.convert(offer.bounds, to: letters).minX >= pill.maxX)
        }
        // A key on no page here is hidden, so VoiceOver never finds it.
        for button in [letters.keys.shift, letters.keys.rowPage] where !letters.keys.placed.contains(where: { $0.button === button }) {
            #expect(button.isHidden)
        }
        for (key, button) in letters.keys.placed {
            let frame = button.convert(button.bounds, to: letters)
            #expect(!button.isHidden, "\(key) is hidden")
            #expect(frame.height >= 44, "\(key) is \(frame.height) tall")
            #expect(frame.minY >= LettersView.barHeight - 0.5 && frame.maxY <= letters.bounds.maxY + 0.5, "\(key) at \(frame)")
        }
        let image = UIGraphicsImageRenderer(bounds: letters.bounds).image { letters.layer.render(in: $0.cgContext) }
        try shots.save(image, "letters-\(moment)-\(size == .large ? "default" : "largest")")
        #expect(try shots.inked(image) > 0.02)
    }

    /// iOS lays a keyboard out before it has its width; every key's frame
    /// stays a number then, and the keys land in place once the width comes
    /// (LB, 2026-12-02: the keyboard would not open on build 639).
    @Test func theKeysLayOutBeforeTheKeyboardHasAWidth() throws {
        let scene = try #require(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        let letters = LettersView(frame: .zero)
        window.addSubview(letters)
        window.isHidden = false
        defer { window.isHidden = true }
        for size in [CGSize.zero, CGSize(width: 0, height: LettersView.height), CGSize(width: 375, height: LettersView.height)] {
            letters.frame = CGRect(origin: .zero, size: size)
            letters.layoutIfNeeded()
            letters.keys.layoutIfNeeded()
            for (key, button) in letters.keys.placed {
                let frame = button.frame
                let finite = [frame.minX, frame.minY, frame.width, frame.height].allSatisfy { $0.isFinite }
                #expect(finite, "\(key) at \(frame) with \(size)")
                let insets = button.configuration?.background.backgroundInsets
                let insetsFinite = [insets?.leading, insets?.trailing].allSatisfy { $0?.isFinite == true }
                #expect(insetsFinite, "\(key) insets \(String(describing: insets))")
            }
        }
        let landed = letters.keys.placed.allSatisfy { $0.button.bounds.width > 0 }
        #expect(landed)
    }
}
