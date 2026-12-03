import Foundation
#if canImport(UIKit)
import UIKit
#endif
#if canImport(ActivityKit)
import ActivityKit
#endif
#if canImport(WidgetKit)
import WidgetKit
#endif
#if canImport(UserNotifications)
import UserNotifications
#endif
#if canImport(Intents)
import Intents
#endif
#if canImport(AppIntents)
import AppIntents

/// Shared iOS Companion Notification Portrait Helper (v15.6)
/// Uses iOS 15+ Communication Notifications (INSendMessageIntent + INImage) AND UNNotificationAttachment
/// so every companion / poke notification displays the selected companion character's portrait!
#if canImport(UserNotifications)
public enum LzhCompanionNotificationHelper {
    public static func resolvePortraitData(characterId: String, isAngry: Bool) -> Data? {
        let cid = characterId.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let mood = isAngry ? "angry" : "happy"
        let isCustomSlot = cid == "custom" || cid.hasPrefix("priv_")

        if isCustomSlot {
            if let data = LzhSharedEcosystemStore.loadCompanionAvatarData(), !data.isEmpty {
                return data
            }
        }
        #if canImport(UIKit)
        let safeId = cid.isEmpty ? "kohaku" : cid
        if let img = UIImage(named: "\(safeId)_\(mood)") ?? UIImage(named: "\(safeId)_happy"),
           let png = img.pngData(), !png.isEmpty {
            return png
        }
        #endif
        if let data = LzhSharedEcosystemStore.loadCompanionAvatarData(), !data.isEmpty {
            return data
        }
        #if canImport(UIKit)
        if let fallback = UIImage(named: "kohaku_happy"), let png = fallback.pngData(), !png.isEmpty {
            return png
        }
        #endif
        return nil
    }

    public static func buildCompanionContent(
        base: UNMutableNotificationContent,
        snapshot: LzhSharedEcosystemStore.CompanionSnapshot
    ) -> UNNotificationContent {
        guard let imgData = resolvePortraitData(characterId: snapshot.characterId, isAngry: snapshot.isAngry) else {
            return base
        }

        // 1. Attach companion portrait thumbnail for all iOS versions
        let ext = (imgData.count >= 4 && imgData[0] == 0x89 && imgData[1] == 0x50) ? "png" : "jpg"
        let fileName = "lzh_notif_\(snapshot.characterId.replacingOccurrences(of: "/", with: "_"))_\(Int(Date().timeIntervalSince1970 * 1000)).\(ext)"
        let tmpUrl = FileManager.default.temporaryDirectory.appendingPathComponent(fileName)
        if (try? imgData.write(to: tmpUrl, options: .atomic)) != nil,
           let attachment = try? UNNotificationAttachment(identifier: "lzh_companion_avatar", url: tmpUrl, options: nil) {
            base.attachments = [attachment]
        }

        // 2. iOS 15+ Communication Notification: replaces the notification's left icon with companion's circular avatar
        #if canImport(Intents)
        if #available(iOS 15.0, *) {
            let handle = INPersonHandle(value: "lzhcard_companion_\(snapshot.characterId)", type: .unknown)
            let avatar = INImage(imageData: imgData)
            let sender = INPerson(
                personHandle: handle,
                nameComponents: nil,
                displayName: snapshot.companionName.isEmpty ? "LZHCard" : snapshot.companionName,
                image: avatar,
                contactIdentifier: nil,
                customIdentifier: "lzh_comp_\(snapshot.characterId)",
                isMe: false,
                suggestionType: .none
            )
            let intent = INSendMessageIntent(
                recipients: nil,
                outgoingMessageType: .outgoingMessageText,
                content: base.body,
                speakableGroupName: nil,
                conversationIdentifier: "lzh_companion_\(snapshot.characterId)",
                serviceName: "LZHCard",
                sender: sender,
                attachments: nil
            )
            intent.setImage(avatar, forParameterNamed: \.sender)
            let interaction = INInteraction(intent: intent, response: nil)
            interaction.direction = .incoming
            interaction.donate(completion: nil)
            if let updated = try? base.updating(from: intent) {
                return updated
            }
        }
        #endif
        return base
    }
}
#endif

@available(iOS 17.0, *)
public struct ToggleSubtitlePauseIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "暫停／繼續字幕翻譯"
    public static var description = IntentDescription("從動態島或捷徑立即暫停／繼續即時雙語字幕識別。")

    public init() {}

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        let nowPaused = LzhSharedEcosystemStore.toggleSubtitlePaused()
        #if canImport(ActivityKit)
        for act in Activity<LzhTranslateActivityAttributes>.activities {
            let cur = act.content.state
            let nextState = LzhTranslateActivityAttributes.ContentState(
                sourceText: cur.sourceText,
                translatedText: cur.translatedText,
                statusLabel: nowPaused ? "⏸ 已暫停" : "即時字幕識別中",
                isActive: cur.isActive,
                isPaused: nowPaused,
                sourceLang: cur.sourceLang,
                updatedAt: Date().timeIntervalSince1970
            )
            await act.update(using: nextState)
        }
        #endif
        return .result(dialog: nowPaused ? "已暫停即時字幕識別。" : "已繼續即時字幕識別。")
    }
}

@available(iOS 17.0, *)
public struct SaveCurrentSubtitleCardIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "收藏目前字幕為單字卡"
    public static var description = IntentDescription("將動態島顯示的最新雙語字幕加入 LZHCard 待複習單字庫。")

    public init() {}

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        let latest = LzhSharedEcosystemStore.getLatestSubtitle()
        let src = latest.source.trimmingCharacters(in: .whitespacesAndNewlines)
        let tr = latest.translated.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !src.isEmpty || !tr.isEmpty else {
            return .result(dialog: "目前尚無可收藏的字幕內容。")
        }
        LzhSharedEcosystemStore.enqueuePendingSaveCard(sourceText: src, translatedText: tr)
        let preview = src.isEmpty ? tr : src
        return .result(dialog: "已將「\(preview)」加入 LZHCard 字幕收藏清單。")
    }
}

/// Interactive Widget & Dynamic Island Companion Pat/Poke Intent (iOS 17+)
@available(iOS 17.0, *)
public struct PokeCompanionIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "摸摸 LZHCard 伴侶頭"
    public static var description = IntentDescription("直接在主畫面小工具或動態島與伴侶互動並增加好感度。")
    public static var openAppWhenRun: Bool = false

    public init() {}

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        let updated = LzhSharedEcosystemStore.recordWidgetCompanionPoke()
        let langLower = updated.lang.lowercased()
        let isEn = langLower.hasPrefix("en")
        let isJa = langLower.hasPrefix("ja")
        let alertTitle = isEn
            ? "💕 \(updated.companionName) · Bond +\(updated.lastPokeDelta) (Lv.\(updated.affectionLevel))"
            : (isJa
                ? "💕 \(updated.companionName)・好感度 +\(updated.lastPokeDelta) (Lv.\(updated.affectionLevel))"
                : "💕 \(updated.companionName) · 好感 +\(updated.lastPokeDelta)（Lv.\(updated.affectionLevel)）")

        // 1. 立即刷新主畫面伴侶小工具顯示發光互動氣泡與「💕 +2」標記
        #if canImport(WidgetKit)
        WidgetCenter.shared.reloadTimelines(ofKind: "LzhCompanionWidget")
        WidgetCenter.shared.reloadAllTimelines()
        #endif

        // 2. 若動態島（Live Activity）正在執行，直接以 AlertConfiguration 展開橫幅回饋
        var updatedDynamicIsland = false
        #if canImport(ActivityKit)
        let activeActivities = Activity<LzhCompanionActivityAttributes>.activities
        for act in activeActivities {
            let nextState = LzhCompanionActivityAttributes.ContentState(
                characterId: updated.characterId,
                companionName: updated.companionName,
                mode: updated.mode,
                isAngry: updated.isAngry,
                affectionLevel: updated.affectionLevel,
                todayReviews: updated.todayReviews,
                targetReviews: updated.targetReviews,
                streakDays: updated.streakDays,
                dueCount: updated.dueCount,
                greeting: updated.greeting,
                lang: updated.lang,
                avatarVersion: Int(updated.updatedAt),
                updatedAt: updated.updatedAt
            )
            let alertCfg = AlertConfiguration(
                title: LocalizedStringResource(stringLiteral: alertTitle),
                body: LocalizedStringResource(stringLiteral: updated.greeting),
                sound: .default
            )
            await act.update(ActivityContent(state: nextState, staleDate: nil), alertConfiguration: alertCfg)
            updatedDynamicIsland = true
        }
        #endif

        // 3. 若未開啟動態島，立即發送附帶對應伴侶角色頭像之輕量本機通知橫幅（固定 ID 覆蓋不洗版）
        #if canImport(UserNotifications)
        if !updatedDynamicIsland {
            let baseContent = UNMutableNotificationContent()
            baseContent.title = alertTitle
            baseContent.body = updated.greeting
            baseContent.sound = .default
            baseContent.userInfo = ["action": "open_companion", "characterId": updated.characterId]
            let finalContent = LzhCompanionNotificationHelper.buildCompanionContent(base: baseContent, snapshot: updated)
            let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 0.15, repeats: false)
            let req = UNNotificationRequest(identifier: "lzh_widget_poke_feedback", content: finalContent, trigger: trigger)
            try? await UNUserNotificationCenter.current().add(req)
        }
        #endif

        return .result(dialog: "\(updated.companionName)：\(updated.greeting)")
    }
}

@available(iOS 16.0, *)
public struct StartSubtitleRecognitionIntent: AppIntent {
    public static var title: LocalizedStringResource = "啟動 LZHCard 字幕識別"
    public static var description = IntentDescription("開啟 LZHCard 子母畫面（PiP）與螢幕即時雙語字幕識別。")
    public static var openAppWhenRun: Bool = true

    public init() {}

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        LzhSharedEcosystemStore.setSubtitlePaused(false)
        LzhSharedEcosystemStore.dispatchShortcutAction("start_subtitle_recognition")
        return .result(dialog: "正在啟動 LZHCard 即時字幕識別。")
    }
}

@available(iOS 16.0, *)
public struct StopSubtitleRecognitionIntent: AppIntent {
    public static var title: LocalizedStringResource = "停止 LZHCard 字幕識別"
    public static var description = IntentDescription("關閉目前的子母畫面即時字幕與動態島翻譯活動。")
    public static var openAppWhenRun: Bool = false

    public init() {}

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        LzhSharedEcosystemStore.setSubtitlePaused(false)
        LzhSharedEcosystemStore.dispatchShortcutAction("stop_subtitle_recognition")
        return .result(dialog: "已停止 LZHCard 字幕識別。")
    }
}

@available(iOS 16.0, *)
public struct ToggleFloatingTranslatorIntent: AppIntent {
    public static var title: LocalizedStringResource = "切換 LZHCard 懸浮球"
    public static var description = IntentDescription("顯示或切換 LZHCard App 內點詞翻譯懸浮球。")
    public static var openAppWhenRun: Bool = true

    public init() {}

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        LzhSharedEcosystemStore.dispatchShortcutAction("toggle_inapp_floating")
        return .result(dialog: "已切換 LZHCard 點詞翻譯懸浮球。")
    }
}

@available(iOS 16.0, *)
public struct StartReviewSessionIntent: AppIntent {
    public static var title: LocalizedStringResource = "開始今日複習"
    public static var description = IntentDescription("立即開啟 LZHCard 記憶卡片複習模式。")
    public static var openAppWhenRun: Bool = true

    public init() {}

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        LzhSharedEcosystemStore.dispatchShortcutAction("start_review_session")
        return .result(dialog: "正在開啟 LZHCard 今日單字複習。")
    }
}

@available(iOS 16.0, *)
public struct QuickTranslateWordIntent: AppIntent {
    public static var title: LocalizedStringResource = "快速拍照／懸浮查字"
    public static var description = IntentDescription("開啟 LZHCard 即時翻譯與查字面板。")
    public static var openAppWhenRun: Bool = true

    public init() {}

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        LzhSharedEcosystemStore.dispatchShortcutAction("open_quick_translate")
        return .result(dialog: "正在開啟 LZHCard 翻譯面板。")
    }
}

@available(iOS 16.0, *)
public struct CheckDailyStudyStatusIntent: AppIntent {
    public static var title: LocalizedStringResource = "查詢今日待複習單字"
    public static var description = IntentDescription("不用開啟 App 即可透過 Siri 播報目前待複習數與連續學習天數。")
    public static var openAppWhenRun: Bool = false

    public init() {}

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        let snap = LzhSharedEcosystemStore.loadSnapshot()
        if snap.totalWords == 0 {
            return .result(dialog: "你的 LZHCard 目前共 0 個單字，快新增或從字幕收藏單字吧！")
        }
        var msg = "LZHCard 目前有 \(snap.dueCount) 張單字卡待複習，總字庫 \(snap.totalWords) 個單字，已連續學習 \(snap.streakDays) 天。"
        if !snap.featuredWord.isEmpty {
            let mPart = snap.featuredMeaning.isEmpty ? "" : "，意思是「\(snap.featuredMeaning)」"
            msg += " 今日精選複習單字是 \(snap.featuredWord)\(mPart)。"
        }
        return .result(dialog: "\(msg)")
    }
}

@available(iOS 16.0, *)
public struct SaveLatestSubtitleShortcutIntent: AppIntent {
    public static var title: LocalizedStringResource = "收藏最新字幕單字"
    public static var description = IntentDescription("把剛剛翻譯的最新一句螢幕字幕存成 LZHCard 單字卡。")
    public static var openAppWhenRun: Bool = false

    public init() {}

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        let latest = LzhSharedEcosystemStore.getLatestSubtitle()
        let src = latest.source.trimmingCharacters(in: .whitespacesAndNewlines)
        let tr = latest.translated.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !src.isEmpty || !tr.isEmpty else {
            return .result(dialog: "目前沒有暫存的即時字幕可供收藏。")
        }
        LzhSharedEcosystemStore.enqueuePendingSaveCard(sourceText: src, translatedText: tr)
        let preview = src.isEmpty ? tr : src
        return .result(dialog: "已收藏字幕「\(preview)」至 LZHCard。")
    }
}

@available(iOS 16.0, *)
public struct CheckCompanionGoalIntent: AppIntent {
    public static var title: LocalizedStringResource = "詢問伴侶今日目標進度"
    public static var description = IntentDescription("由你的 LZHCard 伴侶回報今日剩餘複習數、好感度、連勝與情緒狀態。")
    public static var openAppWhenRun: Bool = false

    public init() {}

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        let snap = LzhSharedEcosystemStore.loadCompanionSnapshot()
        let remain = max(0, snap.targetReviews - snap.todayReviews)
        if snap.isAngry {
            return .result(dialog: "\(snap.companionName)氣鼓鼓地說：昨天偷懶囉！今天還差 \(remain) 張達標，快回來補進度吧！")
        }
        if remain == 0 {
            return .result(dialog: "\(snap.companionName)開心地說：今日目標 \(snap.todayReviews)/\(snap.targetReviews) 張全部完成啦！連續 \(snap.streakDays) 天、好感 Lv.\(snap.affectionLevel) 超棒的！")
        }
        return .result(dialog: "\(snap.companionName)提醒你：今天已完成 \(snap.todayReviews)/\(snap.targetReviews) 張，只差 \(remain) 張就能達標囉！")
    }
}

@available(iOS 16.0, *)
public struct StartCompanionDialogueIntent: AppIntent {
    public static var title: LocalizedStringResource = "與 LZHCard 伴侶情境對話"
    public static var description = IntentDescription("立即開啟 LZHCard 情境對話模式，與伴侶用英文或日文聊天練口說。")
    public static var openAppWhenRun: Bool = true

    public init() {}

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        LzhSharedEcosystemStore.dispatchShortcutAction("open_companion_dialogue")
        return .result(dialog: "正在開啟 LZHCard 情境對話模式。")
    }
}

@available(iOS 16.0, *)
public struct OpenCompanionHubIntent: AppIntent {
    public static var title: LocalizedStringResource = "開啟 LZHCard 伴侶面板"
    public static var description = IntentDescription("立即打開伴侶與桌寵互動介面。")
    public static var openAppWhenRun: Bool = true

    public init() {}

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        LzhSharedEcosystemStore.dispatchShortcutAction("open_companion_hub")
        return .result(dialog: "正在喚醒你的 LZHCard 專屬伴侶。")
    }
}

@available(iOS 16.0, *)
public struct ToggleCompanionLiveActivityIntent: AppIntent {
    public static var title: LocalizedStringResource = "切換伴侶動態島進度條"
    public static var description = IntentDescription("開啟或關閉動態島上的伴侶每日單字目標常駐進度條。")
    public static var openAppWhenRun: Bool = true

    public init() {}

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        LzhSharedEcosystemStore.dispatchShortcutAction("toggle_companion_live_activity")
        return .result(dialog: "正在切換伴侶動態島常駐顯示。")
    }
}

@available(iOS 16.0, *)
public struct LzhShortcutsProvider: AppShortcutsProvider {
    public static var appShortcuts: [AppShortcut] {
        // Apple iOS limit: maximum 10 AppShortcuts per AppShortcutsProvider
        AppShortcut(
            intent: StartSubtitleRecognitionIntent(),
            phrases: [
                "啟動 \(.applicationName) 字幕識別",
                "開啟 \(.applicationName) 螢幕翻譯"
            ],
            shortTitle: "啟動字幕識別",
            systemImageName: "captions.bubble.fill"
        )
        AppShortcut(
            intent: StopSubtitleRecognitionIntent(),
            phrases: [
                "停止 \(.applicationName) 字幕識別",
                "關閉 \(.applicationName) 螢幕翻譯"
            ],
            shortTitle: "停止字幕識別",
            systemImageName: "stop.circle"
        )
        AppShortcut(
            intent: ToggleFloatingTranslatorIntent(),
            phrases: [
                "切換 \(.applicationName) 懸浮球",
                "切換 \(.applicationName) 懸浮翻譯"
            ],
            shortTitle: "切換懸浮球",
            systemImageName: "circle.dashed"
        )
        AppShortcut(
            intent: StartReviewSessionIntent(),
            phrases: [
                "開始 \(.applicationName) 複習",
                "用 \(.applicationName) 複習單字"
            ],
            shortTitle: "今日複習",
            systemImageName: "rectangle.stack.fill"
        )
        AppShortcut(
            intent: QuickTranslateWordIntent(),
            phrases: [
                "用 \(.applicationName) 查單字",
                "開啟 \(.applicationName) 拍照翻譯"
            ],
            shortTitle: "快速翻譯",
            systemImageName: "camera.viewfinder"
        )
        AppShortcut(
            intent: CheckDailyStudyStatusIntent(),
            phrases: [
                "查詢 \(.applicationName) 待複習",
                "\(.applicationName) 今天要複習幾個單字"
            ],
            shortTitle: "待複習進度",
            systemImageName: "chart.bar.fill"
        )
        AppShortcut(
            intent: SaveLatestSubtitleShortcutIntent(),
            phrases: [
                "收藏 \(.applicationName) 字幕",
                "用 \(.applicationName) 記下這句字幕"
            ],
            shortTitle: "收藏字幕",
            systemImageName: "bookmark.fill"
        )
        AppShortcut(
            intent: CheckCompanionGoalIntent(),
            phrases: [
                "問問 \(.applicationName) 伴侶今天目標",
                "\(.applicationName) 小狐今天還差幾張"
            ],
            shortTitle: "伴侶進度",
            systemImageName: "heart.text.square.fill"
        )
        AppShortcut(
            intent: StartCompanionDialogueIntent(),
            phrases: [
                "用 \(.applicationName) 情境對話",
                "跟 \(.applicationName) 伴侶聊英文"
            ],
            shortTitle: "伴侶對話",
            systemImageName: "bubble.left.and.bubble.right.fill"
        )
        AppShortcut(
            intent: OpenCompanionHubIntent(),
            phrases: [
                "打開 \(.applicationName) 伴侶",
                "看看我的 \(.applicationName) 伴侶"
            ],
            shortTitle: "呼叫伴侶",
            systemImageName: "sparkles"
        )
    }
}
#endif
