// SPDX-License-Identifier: GPL-3.0-only
// The murmur keyboard's pad and letters in their states (ios/prd.json
// IOS-008, IOS-023, IOS-034),
// at the keyboard's own height, so its layout can be read here and in the
// render tests without a keyboard on screen.
#if DEBUG
import SwiftUI
import UIKit

#Preview("Pad, at rest") { PadPreview(.rest) }
#Preview("Pad, a note landed") { PadPreview(.noted) }
#Preview("Pad, Insert last") { PadPreview(.insertLast) }
#Preview("Pad, largest text") { PadPreview(.noted).dynamicTypeSize(.accessibility5) }
#Preview("Letters, at rest") { LettersPreview(.rest) }
#Preview("Letters, no Full Access") { LettersPreview(.noFullAccess) }
#Preview("Letters, Insert last") { LettersPreview(.insertLast) }
#Preview("Numbers") { LettersPreview(.numbers) }
#Preview("Letters, caps lock, long return") { LettersPreview(.capsLock) }

struct PadPreview: UIViewRepresentable {
    enum Moment: CaseIterable { case rest, noted, insertLast }

    static let height = PadView.height

    let moment: Moment

    init(_ moment: Moment) { self.moment = moment }

    func makeUIView(context: Context) -> PadView {
        let pad = PadView()
        Self.stage(pad, moment)
        return pad
    }

    func updateUIView(_ pad: PadView, context: Context) {}

    func sizeThatFits(_ proposal: ProposedViewSize, uiView: PadView, context: Context) -> CGSize? {
        CGSize(width: proposal.width ?? 390, height: Self.height)
    }

    static func stage(_ pad: PadView, _ moment: Moment) {
        switch moment {
        case .rest:
            pad.setStage(.idle)
            pad.status.text = Pad.idleHint
        case .noted:
            pad.setStage(.inserted)
            pad.status.text = Pad.noted("inbox")
            pad.offer(.openNote)
        case .insertLast:
            pad.setStage(.idle)
            pad.status.text = Pad.idleHint
            pad.offer(.insertLast)
        }
    }
}

struct LettersPreview: UIViewRepresentable {
    enum Moment: CaseIterable { case rest, noFullAccess, insertLast, noted, longLine, numbers, capsLock }

    static let height = LettersView.height

    let moment: Moment

    init(_ moment: Moment) { self.moment = moment }

    func makeUIView(context: Context) -> LettersView {
        let letters = LettersView()
        Self.stage(letters, moment)
        return letters
    }

    func updateUIView(_ letters: LettersView, context: Context) {}

    func sizeThatFits(_ proposal: ProposedViewSize, uiView: LettersView, context: Context) -> CGSize? {
        CGSize(width: proposal.width ?? 390, height: Self.height)
    }

    static func stage(_ letters: LettersView, _ moment: Moment) {
        letters.setStage(.idle)
        letters.status.text = Pad.idleHint
        switch moment {
        case .rest:
            letters.keys.show(page: .letters, shift: .once)
        case .noFullAccess:
            letters.setFullAccess(false)
        case .insertLast:
            // The longest line that sits beside Insert last.
            letters.status.text = Typing.barLine(Pad.selectionMoved)
            letters.offer(.insertLast)
        case .noted:
            letters.status.text = Pad.noted("inbox")
            letters.offer(.openNote)
        case .longLine:
            // The longest line the bar says, beside the pill alone.
            letters.status.text = Pad.copyFirst
        case .numbers:
            letters.keys.show(page: .numbers, shift: .off)
        case .capsLock:
            letters.keys.show(page: .letters, shift: .locked)
            letters.keys.returnTitle = Pad.returnTitle(.emergencyCall)
        }
    }
}
#endif
