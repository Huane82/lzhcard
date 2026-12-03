import Foundation
#if canImport(ActivityKit)
import ActivityKit

@available(iOS 16.1, *)
public struct LzhTranslateActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        public var sourceText: String
        public var translatedText: String
        public var statusLabel: String
        public var isActive: Bool
        public var isPaused: Bool
        public var sourceLang: String
        public var updatedAt: TimeInterval

        public init(
            sourceText: String,
            translatedText: String,
            statusLabel: String,
            isActive: Bool,
            isPaused: Bool = false,
            sourceLang: String,
            updatedAt: TimeInterval
        ) {
            self.sourceText = sourceText
            self.translatedText = translatedText
            self.statusLabel = statusLabel
            self.isActive = isActive
            self.isPaused = isPaused
            self.sourceLang = sourceLang
            self.updatedAt = updatedAt
        }
    }

    public var sessionTitle: String

    public init(sessionTitle: String = "LZHCard 即時字幕") {
        self.sessionTitle = sessionTitle
    }
}

/// Companion Daily Goal Live Activity & Dynamic Island Attributes (v15.3 / v15.6)
@available(iOS 16.1, *)
public struct LzhCompanionActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        public var characterId: String
        public var companionName: String
        public var mode: String
        public var isAngry: Bool
        public var affectionLevel: Int
        public var todayReviews: Int
        public var targetReviews: Int
        public var streakDays: Int
        public var dueCount: Int
        public var greeting: String
        public var lang: String
        public var avatarVersion: Int
        public var updatedAt: TimeInterval

        public init(
            characterId: String = "kohaku",
            companionName: String = "小狐",
            mode: String = "partner",
            isAngry: Bool = false,
            affectionLevel: Int = 1,
            todayReviews: Int = 0,
            targetReviews: Int = 20,
            streakDays: Int = 1,
            dueCount: Int = 0,
            greeting: String = "準備好一起背單字了嗎？",
            lang: String = "zh-TW",
            avatarVersion: Int = 0,
            updatedAt: TimeInterval = Date().timeIntervalSince1970
        ) {
            self.characterId = characterId
            self.companionName = companionName
            self.mode = mode
            self.isAngry = isAngry
            self.affectionLevel = affectionLevel
            self.todayReviews = todayReviews
            self.targetReviews = targetReviews
            self.streakDays = streakDays
            self.dueCount = dueCount
            self.greeting = greeting
            self.lang = lang
            self.avatarVersion = avatarVersion
            self.updatedAt = updatedAt
        }
    }

    public var characterId: String

    public init(characterId: String = "kohaku") {
        self.characterId = characterId
    }
}
#endif
