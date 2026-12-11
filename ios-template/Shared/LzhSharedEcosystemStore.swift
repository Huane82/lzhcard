import Foundation
import Darwin

/// Foundation-only cross-target shared store for App, LiveActivityWidget, and BroadcastUpload.
/// IMPORTANT: Keep this file strictly Foundation-only (do NOT import WidgetKit, AppIntents, UIKit, or ActivityKit).
public enum LzhSharedEcosystemStore {
    public static let darwinSubtitleUpdated = "com.lzhcard.app.pip.subtitle.updated" as CFString
    public static let darwinShortcutCommand = "com.lzhcard.app.shortcut.command" as CFString
    public static let darwinPauseToggled = "com.lzhcard.app.subtitle.pause.toggled" as CFString
    public static let darwinSaveSubtitleRequested = "com.lzhcard.app.subtitle.save.requested" as CFString
    public static let darwinCompanionUpdated = "com.lzhcard.app.companion.updated" as CFString
    public static let darwinCompanionPoked = "com.lzhcard.app.companion.poked" as CFString

    private static let kPendingActionKey = "lzh_pending_shortcut_action"
    private static let kPendingActionTsKey = "lzh_pending_shortcut_ts"
    private static let kSubtitlePausedKey = "lzh_subtitle_paused"
    private static let kLatestSourceKey = "lzh_latest_subtitle_source_shared"
    private static let kLatestTranslatedKey = "lzh_latest_subtitle_translated_shared"
    private static let kSnapshotDueCountKey = "lzh_eco_due_count"
    private static let kSnapshotStreakDaysKey = "lzh_eco_streak_days"
    private static let kSnapshotTotalWordsKey = "lzh_eco_total_words"
    private static let kSnapshotFeaturedWordKey = "lzh_eco_featured_word"
    private static let kSnapshotFeaturedMeaningKey = "lzh_eco_featured_meaning"
    private static let kSnapshotUpdatedAtKey = "lzh_eco_updated_at"
    private static let kPendingSaveCardsKey = "lzh_pending_save_subtitle_cards_v1"
    private static let kCompanionSnapshotKey = "lzh_v15_companion_snapshot_json"
    private static let kCompanionAvatarDataKey = "lzh_v15_companion_avatar_data"
    private static let kPendingCompanionPokesKey = "lzh_v15_pending_companion_pokes"

    public struct StudySnapshot: Codable, Equatable {
        public var dueCount: Int
        public var streakDays: Int
        public var totalWords: Int
        public var featuredWord: String
        public var featuredMeaning: String
        public var updatedAt: TimeInterval

        public init(
            dueCount: Int = 0,
            streakDays: Int = 0,
            totalWords: Int = 0,
            featuredWord: String = "",
            featuredMeaning: String = "",
            updatedAt: TimeInterval = Date().timeIntervalSince1970
        ) {
            self.dueCount = dueCount
            self.streakDays = streakDays
            self.totalWords = totalWords
            self.featuredWord = featuredWord
            self.featuredMeaning = featuredMeaning
            self.updatedAt = updatedAt
        }
    }

    public struct PendingSaveCard: Codable, Equatable {
        public var sourceText: String
        public var translatedText: String
        public var createdAt: TimeInterval

        public init(sourceText: String, translatedText: String, createdAt: TimeInterval = Date().timeIntervalSince1970) {
            self.sourceText = sourceText
            self.translatedText = translatedText
            self.createdAt = createdAt
        }
    }

    public struct CompanionSnapshot: Codable, Equatable {
        public var characterId: String
        public var companionName: String
        public var mode: String
        public var affectionPoints: Int
        public var affectionLevel: Int
        public var isAngry: Bool
        public var todayReviews: Int
        public var targetReviews: Int
        public var streakDays: Int
        public var dueCount: Int
        public var totalWords: Int
        public var featuredWord: String
        public var featuredMeaning: String
        public var greeting: String
        public var lang: String
        public var hasAvatar: Bool
        public var updatedAt: TimeInterval
        public var pokeSeq: Int
        public var lastPokeAt: TimeInterval
        public var lastPokeDelta: Int

        public init(
            characterId: String = "kohaku",
            companionName: String = "悸火",
            mode: String = "partner",
            affectionPoints: Int = 0,
            affectionLevel: Int = 1,
            isAngry: Bool = false,
            todayReviews: Int = 0,
            targetReviews: Int = 20,
            streakDays: Int = 1,
            dueCount: Int = 0,
            totalWords: Int = 0,
            featuredWord: String = "",
            featuredMeaning: String = "",
            greeting: String = "準備好一起背單字了嗎？",
            lang: String = "zh-TW",
            hasAvatar: Bool = false,
            updatedAt: TimeInterval = Date().timeIntervalSince1970,
            pokeSeq: Int = 0,
            lastPokeAt: TimeInterval = 0,
            lastPokeDelta: Int = 0
        ) {
            self.characterId = characterId
            self.companionName = companionName
            self.mode = mode
            self.affectionPoints = affectionPoints
            self.affectionLevel = affectionLevel
            self.isAngry = isAngry
            self.todayReviews = todayReviews
            self.targetReviews = targetReviews
            self.streakDays = streakDays
            self.dueCount = dueCount
            self.totalWords = totalWords
            self.featuredWord = featuredWord
            self.featuredMeaning = featuredMeaning
            self.greeting = greeting
            self.lang = lang
            self.hasAvatar = hasAvatar
            self.updatedAt = updatedAt
            self.pokeSeq = pokeSeq
            self.lastPokeAt = lastPokeAt
            self.lastPokeDelta = lastPokeDelta
        }

        enum CodingKeys: String, CodingKey {
            case characterId, companionName, mode, affectionPoints, affectionLevel
            case isAngry, todayReviews, targetReviews, streakDays, dueCount
            case totalWords, featuredWord, featuredMeaning, greeting, lang
            case hasAvatar, updatedAt, pokeSeq, lastPokeAt, lastPokeDelta
        }

        public init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            self.characterId = try c.decodeIfPresent(String.self, forKey: .characterId) ?? "kohaku"
            self.companionName = try c.decodeIfPresent(String.self, forKey: .companionName) ?? "悸火"
            self.mode = try c.decodeIfPresent(String.self, forKey: .mode) ?? "partner"
            let decodedPoints = try c.decodeIfPresent(Int.self, forKey: .affectionPoints) ?? 0
            self.affectionPoints = decodedPoints
            self.affectionLevel = try c.decodeIfPresent(Int.self, forKey: .affectionLevel) ?? max(1, (decodedPoints / 100) + 1)
            self.isAngry = try c.decodeIfPresent(Bool.self, forKey: .isAngry) ?? false
            self.todayReviews = try c.decodeIfPresent(Int.self, forKey: .todayReviews) ?? 0
            self.targetReviews = try c.decodeIfPresent(Int.self, forKey: .targetReviews) ?? 20
            self.streakDays = try c.decodeIfPresent(Int.self, forKey: .streakDays) ?? 1
            self.dueCount = try c.decodeIfPresent(Int.self, forKey: .dueCount) ?? 0
            self.totalWords = try c.decodeIfPresent(Int.self, forKey: .totalWords) ?? 0
            self.featuredWord = try c.decodeIfPresent(String.self, forKey: .featuredWord) ?? ""
            self.featuredMeaning = try c.decodeIfPresent(String.self, forKey: .featuredMeaning) ?? ""
            self.greeting = try c.decodeIfPresent(String.self, forKey: .greeting) ?? "準備好一起背單字了嗎？"
            self.lang = try c.decodeIfPresent(String.self, forKey: .lang) ?? "zh-TW"
            self.hasAvatar = try c.decodeIfPresent(Bool.self, forKey: .hasAvatar) ?? false
            self.updatedAt = try c.decodeIfPresent(TimeInterval.self, forKey: .updatedAt) ?? Date().timeIntervalSince1970
            self.pokeSeq = try c.decodeIfPresent(Int.self, forKey: .pokeSeq) ?? 0
            self.lastPokeAt = try c.decodeIfPresent(TimeInterval.self, forKey: .lastPokeAt) ?? 0
            self.lastPokeDelta = try c.decodeIfPresent(Int.self, forKey: .lastPokeDelta) ?? 0
        }
    }

    public static func candidateAppGroupIds() -> [String] {
        var candidates: [String] = []
        if let infoGroup = Bundle.main.object(forInfoDictionaryKey: "LZHAppGroupIdentifier") as? String {
            let trimmed = infoGroup.trimmingCharacters(in: .whitespacesAndNewlines)
            if !trimmed.isEmpty {
                candidates.append(trimmed)
            }
        }
        let rawBundleId = (Bundle.main.bundleIdentifier ?? "com.lzhcard.app").trimmingCharacters(in: .whitespacesAndNewlines)
        if rawBundleId.hasSuffix(".BroadcastUpload") {
            let mainId = String(rawBundleId.dropLast(".BroadcastUpload".count))
            if !mainId.isEmpty { candidates.append("group.\(mainId)") }
        } else if rawBundleId.hasSuffix(".LiveActivityWidget") {
            let mainId = String(rawBundleId.dropLast(".LiveActivityWidget".count))
            if !mainId.isEmpty { candidates.append("group.\(mainId)") }
        } else if !rawBundleId.isEmpty {
            candidates.append("group.\(rawBundleId)")
        }
        candidates.append("group.com.lzhcard.app")

        var seen = Set<String>()
        return candidates.filter { !$0.isEmpty && seen.insert($0).inserted }
    }

    public static func resolveSharedContainerCachesDirectory() -> URL? {
        for gid in candidateAppGroupIds() {
            if let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: gid) {
                let caches = container.appendingPathComponent("Library/Caches", isDirectory: true)
                try? FileManager.default.createDirectory(at: caches, withIntermediateDirectories: true)
                if FileManager.default.isWritableFile(atPath: caches.path) {
                    return caches
                }
            }
        }
        return nil
    }

    public static func resolveUserDefaultsTargets() -> [UserDefaults] {
        var list: [UserDefaults] = []
        for gid in candidateAppGroupIds() {
            if let suite = UserDefaults(suiteName: gid) {
                list.append(suite)
            }
        }
        list.append(UserDefaults.standard)
        return list
    }

    public static func primaryUserDefaults() -> UserDefaults {
        for gid in candidateAppGroupIds() {
            if FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: gid) != nil,
               let suite = UserDefaults(suiteName: gid) {
                return suite
            }
        }
        return UserDefaults.standard
    }

    public static func postDarwinNotification(_ name: CFString) {
        let center = CFNotificationCenterGetDarwinNotifyCenter()
        CFNotificationCenterPostNotification(center, CFNotificationName(name), nil, nil, true)
    }

    private static func ecosystemSnapshotFileUrl() -> URL? {
        guard let dir = resolveSharedContainerCachesDirectory() else { return nil }
        return dir.appendingPathComponent("lzh_ecosystem_snapshot.json")
    }

    private static func companionSnapshotFileUrl() -> URL? {
        guard let dir = resolveSharedContainerCachesDirectory() else { return nil }
        return dir.appendingPathComponent("lzh_companion_snapshot.json")
    }

    public static func companionAvatarFileUrl() -> URL? {
        guard let dir = resolveSharedContainerCachesDirectory() else { return nil }
        return dir.appendingPathComponent("lzh_companion_avatar.png")
    }

    @discardableResult
    public static func saveCompanionAvatarData(_ data: Data) -> Bool {
        guard !data.isEmpty else { return false }
        var saved = false
        if let url = companionAvatarFileUrl() {
            do {
                try data.write(to: url, options: .atomic)
                saved = true
            } catch {}
        }
        if data.count <= 262_144 {
            for ud in resolveUserDefaultsTargets() {
                ud.set(data, forKey: kCompanionAvatarDataKey)
            }
            saved = true
        }
        return saved
    }

    public static func clearCompanionAvatarData() {
        if let url = companionAvatarFileUrl() {
            try? FileManager.default.removeItem(at: url)
        }
        for ud in resolveUserDefaultsTargets() {
            ud.removeObject(forKey: kCompanionAvatarDataKey)
        }
    }

    public static func loadCompanionAvatarData() -> Data? {
        if let url = companionAvatarFileUrl(),
           let data = try? Data(contentsOf: url),
           !data.isEmpty {
            return data
        }
        for ud in resolveUserDefaultsTargets() {
            if let data = ud.data(forKey: kCompanionAvatarDataKey), !data.isEmpty {
                return data
            }
        }
        return nil
    }

    public static func saveSnapshot(_ snapshot: StudySnapshot) {
        for ud in resolveUserDefaultsTargets() {
            ud.set(snapshot.dueCount, forKey: kSnapshotDueCountKey)
            ud.set(snapshot.streakDays, forKey: kSnapshotStreakDaysKey)
            ud.set(snapshot.totalWords, forKey: kSnapshotTotalWordsKey)
            ud.set(snapshot.featuredWord, forKey: kSnapshotFeaturedWordKey)
            ud.set(snapshot.featuredMeaning, forKey: kSnapshotFeaturedMeaningKey)
            ud.set(snapshot.updatedAt, forKey: kSnapshotUpdatedAtKey)
            ud.synchronize()
        }
        if let fileUrl = ecosystemSnapshotFileUrl(),
           let data = try? JSONEncoder().encode(snapshot) {
            try? data.write(to: fileUrl, options: .atomic)
        }
    }

    public static func loadSnapshot() -> StudySnapshot {
        if let fileUrl = ecosystemSnapshotFileUrl(),
           let data = try? Data(contentsOf: fileUrl),
           let decoded = try? JSONDecoder().decode(StudySnapshot.self, from: data) {
            return decoded
        }
        for ud in resolveUserDefaultsTargets() {
            let ts = ud.double(forKey: kSnapshotUpdatedAtKey)
            let due = ud.integer(forKey: kSnapshotDueCountKey)
            let streak = ud.integer(forKey: kSnapshotStreakDaysKey)
            let total = ud.integer(forKey: kSnapshotTotalWordsKey)
            let word = ud.string(forKey: kSnapshotFeaturedWordKey) ?? ""
            let meaning = ud.string(forKey: kSnapshotFeaturedMeaningKey) ?? ""
            if ts > 0 || total > 0 || !word.isEmpty {
                return StudySnapshot(
                    dueCount: due,
                    streakDays: streak,
                    totalWords: total,
                    featuredWord: word,
                    featuredMeaning: meaning,
                    updatedAt: ts
                )
            }
        }
        return StudySnapshot()
    }

    public static func isSubtitlePaused() -> Bool {
        for ud in resolveUserDefaultsTargets() {
            if ud.object(forKey: kSubtitlePausedKey) != nil {
                return ud.bool(forKey: kSubtitlePausedKey)
            }
        }
        return false
    }

    public static func setSubtitlePaused(_ paused: Bool) {
        for ud in resolveUserDefaultsTargets() {
            ud.set(paused, forKey: kSubtitlePausedKey)
            ud.synchronize()
        }
        postDarwinNotification(darwinPauseToggled)
    }

    @discardableResult
    public static func toggleSubtitlePaused() -> Bool {
        let next = !isSubtitlePaused()
        setSubtitlePaused(next)
        return next
    }

    public static func saveLatestSubtitle(source: String, translated: String) {
        let cleanSrc = source.trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanTr = translated.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleanSrc.isEmpty || !cleanTr.isEmpty else { return }
        for ud in resolveUserDefaultsTargets() {
            if !cleanSrc.isEmpty { ud.set(cleanSrc, forKey: kLatestSourceKey) }
            if !cleanTr.isEmpty { ud.set(cleanTr, forKey: kLatestTranslatedKey) }
            ud.synchronize()
        }
    }

    public static func getLatestSubtitle() -> (source: String, translated: String) {
        var src = ""
        var tr = ""
        for ud in resolveUserDefaultsTargets() {
            if src.isEmpty, let s = ud.string(forKey: kLatestSourceKey), !s.isEmpty {
                src = s
            }
            if tr.isEmpty, let t = ud.string(forKey: kLatestTranslatedKey), !t.isEmpty {
                tr = t
            }
            if src.isEmpty, let legacyOcr = ud.string(forKey: "lzh_latest_ocr_text"), !legacyOcr.isEmpty {
                src = legacyOcr
            }
            if tr.isEmpty, let legacyPip = ud.string(forKey: "lzh_latest_pip_subtitle"), !legacyPip.isEmpty {
                tr = legacyPip
            }
        }
        return (src, tr)
    }

    public static func enqueuePendingSaveCard(sourceText: String, translatedText: String) {
        let cleanSrc = sourceText.trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanTr = translatedText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleanSrc.isEmpty || !cleanTr.isEmpty else { return }
        let entry = PendingSaveCard(sourceText: cleanSrc, translatedText: cleanTr)
        let ud = primaryUserDefaults()
        var current: [PendingSaveCard] = []
        if let data = ud.data(forKey: kPendingSaveCardsKey),
           let decoded = try? JSONDecoder().decode([PendingSaveCard].self, from: data) {
            current = decoded
        }
        current.append(entry)
        if current.count > 25 {
            current = Array(current.suffix(25))
        }
        if let encoded = try? JSONEncoder().encode(current) {
            for targetUd in resolveUserDefaultsTargets() {
                targetUd.set(encoded, forKey: kPendingSaveCardsKey)
                targetUd.synchronize()
            }
        }
        postDarwinNotification(darwinSaveSubtitleRequested)
    }

    public static func drainPendingSaveCards() -> [[String: Any]] {
        var collected: [PendingSaveCard] = []
        for ud in resolveUserDefaultsTargets() {
            if let data = ud.data(forKey: kPendingSaveCardsKey),
               let decoded = try? JSONDecoder().decode([PendingSaveCard].self, from: data),
               !decoded.isEmpty {
                collected.append(contentsOf: decoded)
                ud.removeObject(forKey: kPendingSaveCardsKey)
                ud.synchronize()
            }
        }
        var seen = Set<String>()
        var result: [[String: Any]] = []
        for item in collected {
            let sig = "\(item.sourceText.lowercased())|\(item.translatedText.lowercased())"
            if seen.insert(sig).inserted {
                result.append([
                    "sourceText": item.sourceText,
                    "translatedText": item.translatedText,
                    "createdAt": item.createdAt
                ])
            }
        }
        return result
    }

    public static func saveCompanionSnapshot(_ snapshot: CompanionSnapshot, forceGreeting: Bool = false) {
        var merged = snapshot
        let prev = loadCompanionSnapshot()
        if merged.pokeSeq == 0 && prev.pokeSeq > 0 {
            merged.pokeSeq = prev.pokeSeq
        }
        if merged.lastPokeAt <= 0 && prev.lastPokeAt > 0 {
            merged.lastPokeAt = prev.lastPokeAt
            merged.lastPokeDelta = prev.lastPokeDelta
        }
        // v16.2：若使用者在小工具點過摸頭／已顯示彈出通知台詞，背景同步學習數據時不可覆寫回「還剩 X 張單字」
        if !forceGreeting && prev.characterId == merged.characterId && prev.lastPokeAt > 0 && !prev.greeting.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            merged.greeting = prev.greeting
        }
        guard let data = try? JSONEncoder().encode(merged) else { return }
        if let fileUrl = companionSnapshotFileUrl() {
            try? data.write(to: fileUrl, options: .atomic)
        }
        for ud in resolveUserDefaultsTargets() {
            ud.set(data, forKey: kCompanionSnapshotKey)
        }
        postDarwinNotification(darwinCompanionUpdated)
    }

    public static func loadCompanionSnapshot() -> CompanionSnapshot {
        if let fileUrl = companionSnapshotFileUrl(),
           let data = try? Data(contentsOf: fileUrl),
           let decoded = try? JSONDecoder().decode(CompanionSnapshot.self, from: data) {
            return decoded
        }
        for ud in resolveUserDefaultsTargets() {
            if let data = ud.data(forKey: kCompanionSnapshotKey),
               let decoded = try? JSONDecoder().decode(CompanionSnapshot.self, from: data) {
                return decoded
            }
        }
        return CompanionSnapshot()
    }

    @discardableResult
    public static func recordWidgetCompanionPoke() -> CompanionSnapshot {
        var snap = loadCompanionSnapshot()
        let now = Date().timeIntervalSince1970
        snap.affectionPoints = min(9999, snap.affectionPoints + 2)
        snap.affectionLevel = max(1, (snap.affectionPoints / 100) + 1)
        snap.pokeSeq = snap.pokeSeq + 1
        snap.lastPokeAt = now
        snap.lastPokeDelta = 2
        snap.updatedAt = now

        let langLower = snap.lang.lowercased()
        let cid = snap.characterId.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let replies: [String]
        if langLower.hasPrefix("en") {
            switch cid {
            case "fox_pet":
                replies = [
                    "Yip~ Hu-an’s tail is wagging! Ready for 5 quick flashcards?",
                    "Purr~ Thanks for the head pat! Let’s keep your streak glowing!",
                    "Blue scarf ready! Hu-an saved a crisp card just for you!"
                ]
            case "sakura":
                replies = [
                    "Wh-whoa, so sudden… you’re making me blush! Study with me?",
                    "Staying right beside you feels so warm… let’s review a few cards.",
                    "Wait until we finish today’s goal—then stay and chat a little?"
                ]
            case "soma":
                replies = [
                    "Testing my patience again? …Fine, let’s knock out a quick set.",
                    "Good—you’re awake. Five flashcards with me, then coffee.",
                    "Keep tapping and I’ll quiz you on the hardest word first."
                ]
            default:
                replies = [
                    "Yo partner! Don’t just pat my ears—let’s smash 5 cards then grab sashimi!",
                    "Hehe~ Ear bell’s ringing! Put that energy into your deck!",
                    "Bond +2! Ready to light up today’s study streak together?"
                ]
            }
        } else if langLower.hasPrefix("ja") {
            switch cid {
            case "fox_pet":
                replies = [
                    "こんっ〜しっぽフリフリ！こあんと5枚だけ単語めくろう？",
                    "なでなでありがとう！連続記録も一緒に守ろうね！",
                    "青いマフラー準備OK！今日も元気に復習しよう！"
                ]
            case "sakura":
                replies = [
                    "えっ、急にそんなに優しくされたら照れちゃうよ…隣で復習しよ？",
                    "あなたと一緒にいられる時間が一番好き。少しだけカードやろ？",
                    "今日の目標が終わったら…もう少し私とおしゃべりしてくれる？"
                ]
            case "soma":
                replies = [
                    "おい、そんなにちょっかい出して俺を試してるのか？さあ単語だ。",
                    "よし、集中しろよ。5枚終わったら珈琲でも淹れてやる。",
                    "調子良さそうだな。難しい単語から片付けていくぞ。"
                ]
            default:
                replies = [
                    "よっ相棒！撫でるだけじゃなく5枚やってお刺身行こうぜ！",
                    "耳の鈴が鳴っちゃうって！その元気をカードにぶつけろ！",
                    "好感度アップ！今日も連続記録をキラキラにしよう！"
                ]
            }
        } else {
            switch cid {
            case "fox_pet":
                replies = [
                    "嗷嗚♪ 狐安尾巴搖起來囉！一起翻 5 張字卡吧！",
                    "呼嚕嚕～摸頭充能完畢，今天也要穩穩守住連勝喔！",
                    "藍圍巾綁好囉！狐安舉著字卡等你回來！"
                ]
            case "sakura":
                replies = [
                    "咦、突然這麼溫柔摸頭…臉都要紅了，快陪我看字卡啦！",
                    "只要能像這樣待在你身邊，背單字也覺得好幸福呢。",
                    "等今天進度完成後…可以多陪我說兩句話嗎？"
                ]
            case "soma":
                replies = [
                    "這樣一直碰我，是想測試我的耐性嗎？…先跟我刷 5 張字卡。",
                    "精神還不錯嘛。把這組複習完，我請你喝杯黑咖啡。",
                    "專心一點，完成這一輪就給你專屬小獎勵。"
                ]
            default:
                replies = [
                    "戰友別光戳我狐耳啦！刷完 5 張字卡再請我吃生魚片！",
                    "金鈴鐺都在叮噹響了，把這股衝勁拿去破連勝吧！",
                    "好感充能完畢！今天也要一起把單字進度衝起來！"
                ]
            }
        }
        let idx = abs(snap.pokeSeq) % replies.count
        snap.greeting = replies[idx]
        saveCompanionSnapshot(snap, forceGreeting: true)

        let prevPokes = primaryUserDefaults().integer(forKey: kPendingCompanionPokesKey)
        let nextPokes = min(99, prevPokes + 1)
        for ud in resolveUserDefaultsTargets() {
            ud.set(nextPokes, forKey: kPendingCompanionPokesKey)
            ud.synchronize()
        }
        postDarwinNotification(darwinCompanionPoked)
        return snap
    }

    public static func drainPendingCompanionPokes() -> Int {
        var total = 0
        for ud in resolveUserDefaultsTargets() {
            let n = ud.integer(forKey: kPendingCompanionPokesKey)
            if n > total {
                total = n
            }
            if n > 0 {
                ud.removeObject(forKey: kPendingCompanionPokesKey)
                ud.synchronize()
            }
        }
        return total
    }

    public static func dispatchShortcutAction(_ action: String) {
        let clean = action.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else { return }
        let now = Date().timeIntervalSince1970
        for ud in resolveUserDefaultsTargets() {
            ud.set(clean, forKey: kPendingActionKey)
            ud.set(now, forKey: kPendingActionTsKey)
            ud.synchronize()
        }
        postDarwinNotification(darwinShortcutCommand)
    }
}
