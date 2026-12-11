import WidgetKit
import SwiftUI
#if canImport(UIKit)
import UIKit
#endif
#if canImport(ActivityKit)
import ActivityKit
#endif
#if canImport(AppIntents)
import AppIntents
#endif

// MARK: - Helper: Companion Avatar Loader & Trilingual Widget Strings

#if canImport(UIKit)
private func lzhLoadCompanionUIImage(characterId: String, isAngry: Bool) -> UIImage? {
    let cid = characterId.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    let mood = isAngry ? "angry" : "happy"
    let isCustomSlot = cid == "custom" || cid.hasPrefix("priv_")

    if isCustomSlot {
        if let data = LzhSharedEcosystemStore.loadCompanionAvatarData(),
           let img = UIImage(data: data) {
            return img
        }
        return UIImage(named: isAngry ? "sakura_angry" : "sakura_happy")
            ?? UIImage(named: "kohaku_happy")
    }

    let safeId = cid.isEmpty ? "kohaku" : cid
    if let bundled = UIImage(named: "\(safeId)_\(mood)") {
        return bundled
    }
    if let bundledHappy = UIImage(named: "\(safeId)_happy") {
        return bundledHappy
    }
    if let data = LzhSharedEcosystemStore.loadCompanionAvatarData(),
       let img = UIImage(data: data) {
        return img
    }
    return UIImage(named: isAngry ? "kohaku_angry" : "kohaku_happy")
        ?? UIImage(named: "kohaku_happy")
}
#endif

private struct LzhCompanionAvatarView: View {
    let characterId: String
    let isAngry: Bool
    let isGoalDone: Bool
    let size: CGFloat
    var avatarVersion: Int = 0

    var body: some View {
        let ringColor: Color = isAngry ? .pink : (isGoalDone ? .yellow : .mint)
        ZStack {
            Circle()
                .fill(ringColor.opacity(0.22))
                .frame(width: size + 6, height: size + 6)
            #if canImport(UIKit)
            if let img = lzhLoadCompanionUIImage(characterId: characterId, isAngry: isAngry) {
                Image(uiImage: img)
                    .resizable()
                    .scaledToFill()
                    .frame(width: size, height: size)
                    .clipShape(Circle())
                    .overlay(Circle().stroke(ringColor, lineWidth: 2))
            } else {
                fallbackEmblem(ringColor: ringColor)
            }
            #else
            fallbackEmblem(ringColor: ringColor)
            #endif
        }
        .id("\(characterId)_\(isAngry)_\(avatarVersion)")
    }

    private func fallbackEmblem(ringColor: Color) -> some View {
        ZStack {
            Circle()
                .fill(
                    LinearGradient(
                        colors: isAngry ? [.pink, .orange] : [.blue, .mint],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    )
                )
            Image(systemName: isAngry ? "flame.fill" : "sparkles")
                .font(.system(size: size * 0.42, weight: .bold))
                .foregroundColor(.white)
        }
        .frame(width: size, height: size)
        .overlay(Circle().stroke(ringColor, lineWidth: 2))
    }
}

private struct LzhWidgetText {
    let lang: String
    var isEn: Bool { lang.lowercased().hasPrefix("en") }
    var isJa: Bool { lang.lowercased().hasPrefix("ja") }

    var todayGoal: String { isEn ? "Today" : (isJa ? "今日" : "今日目標") }
    var dueLabel: String { isEn ? "Due" : (isJa ? "復習" : "待複習") }
    var patBtn: String { isEn ? "Pat" : (isJa ? "なでる" : "摸頭") }
    var reviewBtn: String { isEn ? "Review" : (isJa ? "復習" : "開始複習") }
    var chatBtn: String { isEn ? "Chat" : (isJa ? "会話" : "情境對話") }
    var angryBadge: String { isEn ? "Pouting" : (isJa ? "ぷんぷん" : "生氣中") }
    var doneBadge: String { isEn ? "Done!" : (isJa ? "達成!" : "已達標") }
    var companionModeLabel: String { isEn ? "Companion" : (isJa ? "パートナー" : "專屬夥伴") }
    var pokeBurstLabel: String { isEn ? "💕 +2 Bond!" : (isJa ? "💕 好感+2!" : "💕 好感 +2！") }
}

// MARK: - Live Activity 1: Realtime Bilingual Subtitle + Dynamic Island

#if canImport(ActivityKit)
@available(iOS 16.1, *)
struct LzhTranslateLiveActivityWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: LzhTranslateActivityAttributes.self) { context in
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 6) {
                    Circle()
                        .fill(context.state.isPaused ? Color.orange : (context.state.isActive ? Color.green : Color.gray))
                        .frame(width: 8, height: 8)
                    Text(context.attributes.sessionTitle)
                        .font(.caption2.weight(.bold))
                        .foregroundColor(.white.opacity(0.85))
                    Spacer()
                    Text(context.state.isPaused ? "⏸ 已暫停" : context.state.statusLabel)
                        .font(.caption2.weight(.semibold))
                        .foregroundColor(context.state.isPaused ? .orange : .green.opacity(0.9))
                }

                if !context.state.sourceText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                    Text(context.state.sourceText)
                        .font(.caption)
                        .foregroundColor(.white.opacity(0.72))
                        .lineLimit(2)
                }

                Text(context.state.translatedText.isEmpty ? "等待偵測畫面字幕..." : context.state.translatedText)
                    .font(.subheadline.weight(.bold))
                    .foregroundColor(.white)
                    .lineLimit(3)

                #if canImport(AppIntents)
                if #available(iOS 17.0, *) {
                    HStack(spacing: 8) {
                        Button(intent: ToggleSubtitlePauseIntent()) {
                            Label(
                                context.state.isPaused ? "繼續" : "暫停",
                                systemImage: context.state.isPaused ? "play.fill" : "pause.fill"
                            )
                            .font(.caption2.weight(.bold))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 5)
                            .background(Color.white.opacity(0.14), in: Capsule())
                            .foregroundColor(context.state.isPaused ? .mint : .orange)
                        }
                        .buttonStyle(.plain)

                        Button(intent: SaveCurrentSubtitleCardIntent()) {
                            Label("存單字卡", systemImage: "bookmark.fill")
                                .font(.caption2.weight(.bold))
                                .padding(.horizontal, 10)
                                .padding(.vertical, 5)
                                .background(Color.mint.opacity(0.22), in: Capsule())
                                .foregroundColor(.mint)
                        }
                        .buttonStyle(.plain)

                        Spacer()
                    }
                    .padding(.top, 2)
                }
                #endif
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .activityBackgroundTint(Color(red: 0.06, green: 0.09, blue: 0.16).opacity(0.92))
            .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    HStack(spacing: 4) {
                        Circle()
                            .fill(context.state.isPaused ? Color.orange : (context.state.isActive ? Color.green : Color.gray))
                            .frame(width: 7, height: 7)
                        Text(context.state.isPaused ? "暫停" : "字幕")
                            .font(.caption2.weight(.bold))
                            .foregroundColor(.white)
                    }
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text(context.state.sourceLang.uppercased())
                        .font(.caption2.weight(.bold))
                        .foregroundColor(.mint)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(context.state.isPaused ? "⏸ 已暫停" : context.state.statusLabel)
                        .font(.caption2.weight(.semibold))
                        .foregroundColor(context.state.isPaused ? .orange : .white.opacity(0.85))
                        .lineLimit(1)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 6) {
                        if !context.state.sourceText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                            Text(context.state.sourceText)
                                .font(.caption2)
                                .foregroundColor(.white.opacity(0.68))
                                .lineLimit(2)
                        }
                        Text(context.state.translatedText.isEmpty ? "LZHCard 即時雙語翻譯待命中" : context.state.translatedText)
                            .font(.callout.weight(.bold))
                            .foregroundColor(.white)
                            .lineLimit(3)

                        #if canImport(AppIntents)
                        if #available(iOS 17.0, *) {
                            HStack(spacing: 8) {
                                Button(intent: ToggleSubtitlePauseIntent()) {
                                    Label(
                                        context.state.isPaused ? "繼續" : "暫停",
                                        systemImage: context.state.isPaused ? "play.fill" : "pause.fill"
                                    )
                                    .font(.caption2.weight(.bold))
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 5)
                                    .background(Color.white.opacity(0.14), in: Capsule())
                                    .foregroundColor(context.state.isPaused ? .mint : .orange)
                                }
                                .buttonStyle(.plain)

                                Button(intent: SaveCurrentSubtitleCardIntent()) {
                                    Label("存單字", systemImage: "bookmark.fill")
                                        .font(.caption2.weight(.bold))
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 5)
                                        .background(Color.mint.opacity(0.22), in: Capsule())
                                        .foregroundColor(.mint)
                                }
                                .buttonStyle(.plain)

                                Spacer()
                            }
                            .padding(.top, 2)
                        }
                        #endif
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            } compactLeading: {
                Image(systemName: context.state.isPaused ? "pause.circle.fill" : (context.state.isActive ? "captions.bubble.fill" : "captions.bubble"))
                    .font(.caption2)
                    .foregroundColor(context.state.isPaused ? .orange : (context.state.isActive ? .mint : .secondary))
            } compactTrailing: {
                Text(context.state.isPaused ? "已暫停" : (context.state.translatedText.isEmpty ? "譯" : String(context.state.translatedText.prefix(8))))
                    .font(.caption2.weight(.semibold))
                    .foregroundColor(context.state.isPaused ? .orange : .white)
                    .lineLimit(1)
            } minimal: {
                Image(systemName: context.state.isPaused ? "pause.fill" : (context.state.isActive ? "captions.bubble.fill" : "captions.bubble"))
                    .font(.caption2)
                    .foregroundColor(context.state.isPaused ? .orange : .mint)
            }
            .keylineTint(context.state.isPaused ? .orange : .mint)
        }
    }
}

// MARK: - Live Activity 2: Companion Daily Goal + Dynamic Island (v15.3)

@available(iOS 16.1, *)
struct LzhCompanionLiveActivityWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: LzhCompanionActivityAttributes.self) { context in
            let txt = LzhWidgetText(lang: context.state.lang)
            let target = max(1, context.state.targetReviews)
            let progress = min(1.0, Double(context.state.todayReviews) / Double(target))
            let goalDone = context.state.todayReviews >= target
            let stateCharId = context.state.characterId.trimmingCharacters(in: .whitespacesAndNewlines)
            let storedCharId = LzhSharedEcosystemStore.loadCompanionSnapshot().characterId.trimmingCharacters(in: .whitespacesAndNewlines)
            let activeCharId = !stateCharId.isEmpty ? stateCharId : (!storedCharId.isEmpty ? storedCharId : context.attributes.characterId)

            HStack(spacing: 12) {
                LzhCompanionAvatarView(characterId: activeCharId, isAngry: context.state.isAngry, isGoalDone: goalDone, size: 46, avatarVersion: context.state.avatarVersion)

                VStack(alignment: .leading, spacing: 5) {
                    HStack(spacing: 6) {
                        Text(context.state.companionName)
                            .font(.subheadline.weight(.black))
                            .foregroundColor(.white)
                        Text(context.state.isAngry ? "💢 \(txt.angryBadge)" : "❤️ Lv.\(context.state.affectionLevel)")
                            .font(.caption2.weight(.bold))
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background((context.state.isAngry ? Color.pink : Color.mint).opacity(0.24), in: Capsule())
                            .foregroundColor(context.state.isAngry ? .pink : .mint)
                        Spacer()
                        Text("\(context.state.todayReviews)/\(target)")
                            .font(.caption.weight(.black))
                            .foregroundColor(goalDone ? .yellow : .mint)
                    }

                    ProgressView(value: progress)
                        .tint(context.state.isAngry ? .pink : (goalDone ? .yellow : .mint))

                    Text(context.state.greeting)
                        .font(.caption)
                        .foregroundColor(.white.opacity(0.84))
                        .lineLimit(2)

                    #if canImport(AppIntents)
                    if #available(iOS 17.0, *) {
                        HStack(spacing: 8) {
                            Button(intent: PokeCompanionIntent()) {
                                Label(txt.patBtn, systemImage: "hand.wave.fill")
                                    .font(.caption2.weight(.bold))
                                    .padding(.horizontal, 9)
                                    .padding(.vertical, 4)
                                    .background(Color.pink.opacity(0.24), in: Capsule())
                                    .foregroundColor(.pink)
                            }
                            .buttonStyle(.plain)

                            Link(destination: URL(string: "lzhcard://review")!) {
                                Label(txt.reviewBtn, systemImage: "rectangle.stack.fill")
                                    .font(.caption2.weight(.bold))
                                    .padding(.horizontal, 9)
                                    .padding(.vertical, 4)
                                    .background(Color.mint, in: Capsule())
                                    .foregroundColor(.black)
                            }
                            Spacer()
                            Text("🔥 \(context.state.streakDays)d")
                                .font(.caption2.weight(.bold))
                                .foregroundColor(.orange)
                        }
                    }
                    #endif
                }
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .activityBackgroundTint(Color(red: 0.08, green: 0.09, blue: 0.14).opacity(0.95))
            .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { context in
            let txt = LzhWidgetText(lang: context.state.lang)
            let target = max(1, context.state.targetReviews)
            let progress = min(1.0, Double(context.state.todayReviews) / Double(target))
            let goalDone = context.state.todayReviews >= target
            let stateCharId = context.state.characterId.trimmingCharacters(in: .whitespacesAndNewlines)
            let storedCharId = LzhSharedEcosystemStore.loadCompanionSnapshot().characterId.trimmingCharacters(in: .whitespacesAndNewlines)
            let activeCharId = !stateCharId.isEmpty ? stateCharId : (!storedCharId.isEmpty ? storedCharId : context.attributes.characterId)

            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    HStack(spacing: 6) {
                        LzhCompanionAvatarView(characterId: activeCharId, isAngry: context.state.isAngry, isGoalDone: goalDone, size: 30, avatarVersion: context.state.avatarVersion)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(context.state.companionName)
                                .font(.caption.weight(.bold))
                                .foregroundColor(.white)
                            Text("❤️ Lv.\(context.state.affectionLevel)")
                                .font(.system(size: 10, weight: .bold))
                                .foregroundColor(.pink)
                        }
                    }
                }
                DynamicIslandExpandedRegion(.trailing) {
                    VStack(alignment: .trailing, spacing: 1) {
                        Text("\(context.state.todayReviews)/\(target)")
                            .font(.caption.weight(.black))
                            .foregroundColor(goalDone ? .yellow : .mint)
                        Text("🔥 \(context.state.streakDays)d")
                            .font(.system(size: 10, weight: .bold))
                            .foregroundColor(.orange)
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 6) {
                        ProgressView(value: progress)
                            .tint(context.state.isAngry ? .pink : (goalDone ? .yellow : .mint))
                        Text(context.state.greeting)
                            .font(.caption)
                            .foregroundColor(.white.opacity(0.88))
                            .lineLimit(2)

                        #if canImport(AppIntents)
                        if #available(iOS 17.0, *) {
                            HStack(spacing: 8) {
                                Button(intent: PokeCompanionIntent()) {
                                    Label(txt.patBtn, systemImage: "heart.fill")
                                        .font(.caption2.weight(.bold))
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 4)
                                        .background(Color.pink.opacity(0.24), in: Capsule())
                                        .foregroundColor(.pink)
                                }
                                .buttonStyle(.plain)

                                Link(destination: URL(string: "lzhcard://review")!) {
                                    Text(txt.reviewBtn)
                                        .font(.caption2.weight(.bold))
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 4)
                                        .background(Color.mint, in: Capsule())
                                        .foregroundColor(.black)
                                }

                                Link(destination: URL(string: "lzhcard://dialogue")!) {
                                    Text(txt.chatBtn)
                                        .font(.caption2.weight(.bold))
                                        .padding(.horizontal, 9)
                                        .padding(.vertical, 4)
                                        .background(Color.white.opacity(0.16), in: Capsule())
                                        .foregroundColor(.white)
                                }
                                Spacer()
                            }
                        }
                        #endif
                    }
                }
            } compactLeading: {
                Image(systemName: context.state.isAngry ? "flame.fill" : (goalDone ? "checkmark.seal.fill" : "heart.fill"))
                    .font(.caption2)
                    .foregroundColor(context.state.isAngry ? .pink : (goalDone ? .yellow : .mint))
            } compactTrailing: {
                Text("\(context.state.todayReviews)/\(target)")
                    .font(.caption2.weight(.bold))
                    .foregroundColor(goalDone ? .yellow : .white)
            } minimal: {
                Image(systemName: context.state.isAngry ? "flame.fill" : "heart.fill")
                    .font(.caption2)
                    .foregroundColor(context.state.isAngry ? .pink : .mint)
            }
            .keylineTint(context.state.isAngry ? .pink : .mint)
        }
    }
}
#endif

// MARK: - Home & Lock Screen Interactive Companion Widget (v15.3)

struct LzhCompanionEntry: TimelineEntry {
    let date: Date
    let snapshot: LzhSharedEcosystemStore.CompanionSnapshot
    let isRecentPoke: Bool

    init(date: Date, snapshot: LzhSharedEcosystemStore.CompanionSnapshot, isRecentPoke: Bool = false) {
        self.date = date
        self.snapshot = snapshot
        self.isRecentPoke = isRecentPoke
    }
}

struct LzhCompanionTimelineProvider: TimelineProvider {
    func placeholder(in context: Context) -> LzhCompanionEntry {
        LzhCompanionEntry(
            date: Date(),
            snapshot: LzhSharedEcosystemStore.CompanionSnapshot(
                characterId: "kohaku",
                companionName: "狐安",
                mode: "partner",
                affectionPoints: 180,
                affectionLevel: 2,
                isAngry: false,
                todayReviews: 12,
                targetReviews: 20,
                streakDays: 7,
                dueCount: 8,
                totalWords: 260,
                featuredWord: "resilient",
                featuredMeaning: "有韌性的",
                greeting: "今天再刷 8 張就能達標囉！加油～",
                lang: "zh-TW"
            ),
            isRecentPoke: false
        )
    }

    func getSnapshot(in context: Context, completion: @escaping (LzhCompanionEntry) -> Void) {
        let snap = LzhSharedEcosystemStore.loadCompanionSnapshot()
        let recent = snap.lastPokeAt > 0 && (Date().timeIntervalSince1970 - snap.lastPokeAt) < 7.5
        completion(LzhCompanionEntry(date: Date(), snapshot: snap, isRecentPoke: recent))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<LzhCompanionEntry>) -> Void) {
        let now = Date()
        let snap = LzhSharedEcosystemStore.loadCompanionSnapshot()
        let nextRefresh = Calendar.current.date(byAdding: .minute, value: 15, to: now) ?? now.addingTimeInterval(900)
        let elapsed = now.timeIntervalSince1970 - snap.lastPokeAt
        if snap.lastPokeAt > 0 && elapsed >= -1.0 && elapsed < 7.5 {
            let calmAt = Date(timeIntervalSince1970: snap.lastPokeAt + 7.5)
            let burstEntry = LzhCompanionEntry(date: now, snapshot: snap, isRecentPoke: true)
            let calmEntry = LzhCompanionEntry(date: calmAt > now ? calmAt : now.addingTimeInterval(6), snapshot: snap, isRecentPoke: false)
            completion(Timeline(entries: [burstEntry, calmEntry], policy: .after(nextRefresh)))
            return
        }
        let entry = LzhCompanionEntry(date: now, snapshot: snap, isRecentPoke: false)
        completion(Timeline(entries: [entry], policy: .after(nextRefresh)))
    }
}

private extension View {
    @ViewBuilder
    func lzhCompanionWidgetBackground(isAngry: Bool) -> some View {
        let bgGradient = LinearGradient(
            colors: isAngry
                ? [Color(red: 0.20, green: 0.07, blue: 0.13), Color(red: 0.11, green: 0.06, blue: 0.14)]
                : [Color(red: 0.08, green: 0.11, blue: 0.21), Color(red: 0.06, green: 0.08, blue: 0.15)],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
        if #available(iOS 17.0, *) {
            self.containerBackground(for: .widget) {
                bgGradient
            }
        } else {
            self.background(bgGradient)
        }
    }
}

@available(iOS 16.0, *)
struct LzhCompanionWidgetEntryView: View {
    @Environment(\.widgetFamily) private var family
    let entry: LzhCompanionEntry

    var body: some View {
        let s = entry.snapshot
        let txt = LzhWidgetText(lang: s.lang)
        let target = max(1, s.targetReviews)
        let progress = min(1.0, Double(s.todayReviews) / Double(target))
        let goalDone = s.todayReviews >= target

        switch family {
        case .accessoryCircular:
            ZStack {
                AccessoryWidgetBackground()
                VStack(spacing: 1) {
                    Image(systemName: s.isAngry ? "flame.fill" : "heart.fill")
                        .font(.system(size: 11, weight: .bold))
                    Text("\(s.todayReviews)/\(target)")
                        .font(.system(size: 11, weight: .black, design: .rounded))
                }
            }
            .widgetURL(URL(string: "lzhcard://companion"))

        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 4) {
                    Text(s.companionName)
                        .font(.caption.weight(.black))
                    Text("❤️Lv.\(s.affectionLevel)")
                        .font(.caption2.weight(.bold))
                    Spacer()
                    Text("\(s.todayReviews)/\(target)")
                        .font(.caption2.weight(.bold))
                }
                ProgressView(value: progress)
                Text(s.greeting)
                    .font(.caption2)
                    .lineLimit(1)
            }
            .widgetURL(URL(string: "lzhcard://companion"))

        case .systemLarge:
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 14) {
                    LzhCompanionAvatarView(characterId: s.characterId, isAngry: s.isAngry, isGoalDone: goalDone, size: 78, avatarVersion: Int(s.updatedAt))
                    VStack(alignment: .leading, spacing: 5) {
                        HStack(spacing: 6) {
                            Text(s.companionName)
                                .font(.title3.weight(.black))
                                .foregroundColor(.white)
                            Text(s.isAngry ? "💢 \(txt.angryBadge)" : (goalDone ? "✨ \(txt.doneBadge)" : "❤️ Lv.\(s.affectionLevel)"))
                                .font(.caption2.weight(.bold))
                                .padding(.horizontal, 8)
                                .padding(.vertical, 3)
                                .background((s.isAngry ? Color.pink : Color.mint).opacity(0.24), in: Capsule())
                                .foregroundColor(s.isAngry ? .pink : .mint)
                        }
                        Text("\(txt.todayGoal) \(s.todayReviews) / \(target)  ·  🔥 \(s.streakDays)d")
                            .font(.caption.weight(.bold))
                            .foregroundColor(.white.opacity(0.82))
                        ProgressView(value: progress)
                            .tint(s.isAngry ? .pink : (goalDone ? .yellow : .mint))
                        Text("\(txt.dueLabel) \(s.dueCount) · \(s.totalWords) 詞")
                            .font(.caption2)
                            .foregroundColor(.white.opacity(0.65))
                    }
                }

                VStack(alignment: .leading, spacing: 5) {
                    if entry.isRecentPoke {
                        Text(txt.pokeBurstLabel)
                            .font(.caption2.weight(.black))
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(Color.pink.opacity(0.32), in: Capsule())
                            .foregroundColor(.pink)
                    }
                    Text("「\(s.greeting)」")
                        .font(.subheadline.weight(.semibold))
                        .foregroundColor(.white.opacity(0.95))
                        .lineLimit(3)
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(
                    (entry.isRecentPoke ? Color.pink.opacity(0.20) : Color.white.opacity(0.09)),
                    in: RoundedRectangle(cornerRadius: 14)
                )
                .overlay(
                    RoundedRectangle(cornerRadius: 14)
                        .stroke(entry.isRecentPoke ? Color.pink.opacity(0.75) : Color.clear, lineWidth: 1.5)
                )

                if !s.featuredWord.isEmpty {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(s.featuredWord)
                                .font(.headline.weight(.black))
                                .foregroundColor(.mint)
                            if !s.featuredMeaning.isEmpty {
                                Text(s.featuredMeaning)
                                    .font(.caption)
                                    .foregroundColor(.white.opacity(0.76))
                                    .lineLimit(1)
                            }
                        }
                        Spacer()
                        Link(destination: URL(string: "lzhcard://review")!) {
                            Image(systemName: "arrow.right.circle.fill")
                                .font(.title3)
                                .foregroundColor(.mint)
                        }
                    }
                    .padding(10)
                    .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 12))
                }

                Spacer(minLength: 0)

                HStack(spacing: 8) {
                    #if canImport(AppIntents)
                    if #available(iOS 17.0, *) {
                        Button(intent: PokeCompanionIntent()) {
                            Label(txt.patBtn, systemImage: "heart.fill")
                                .font(.caption.weight(.bold))
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 8)
                                .background(Color.pink.opacity(0.24), in: Capsule())
                                .foregroundColor(.pink)
                        }
                        .buttonStyle(.plain)
                    }
                    #endif
                    Link(destination: URL(string: "lzhcard://review")!) {
                        Label(txt.reviewBtn, systemImage: "rectangle.stack.fill")
                            .font(.caption.weight(.bold))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 8)
                            .background(Color.mint, in: Capsule())
                            .foregroundColor(.black)
                    }
                    Link(destination: URL(string: "lzhcard://dialogue")!) {
                        Label(txt.chatBtn, systemImage: "bubble.left.and.bubble.right.fill")
                            .font(.caption.weight(.bold))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 8)
                            .background(Color.white.opacity(0.16), in: Capsule())
                            .foregroundColor(.white)
                    }
                }
            }
            .padding(14)
            .lzhCompanionWidgetBackground(isAngry: s.isAngry)
            .widgetURL(URL(string: "lzhcard://companion"))

        case .systemMedium:
            HStack(spacing: 12) {
                VStack(spacing: 6) {
                    LzhCompanionAvatarView(characterId: s.characterId, isAngry: s.isAngry, isGoalDone: goalDone, size: 64, avatarVersion: Int(s.updatedAt))
                    Text(s.companionName)
                        .font(.caption.weight(.black))
                        .foregroundColor(.white)
                        .lineLimit(1)
                    Text(s.isAngry ? "💢 \(txt.angryBadge)" : "❤️ Lv.\(s.affectionLevel)")
                        .font(.system(size: 10, weight: .bold))
                        .padding(.horizontal, 7)
                        .padding(.vertical, 2)
                        .background((s.isAngry ? Color.pink : Color.mint).opacity(0.22), in: Capsule())
                        .foregroundColor(s.isAngry ? .pink : .mint)
                }
                .frame(width: 86)

                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Text("\(txt.todayGoal) \(s.todayReviews)/\(target)")
                            .font(.caption.weight(.black))
                            .foregroundColor(goalDone ? .yellow : .mint)
                        Spacer()
                        Text("🔥 \(s.streakDays)d")
                            .font(.caption2.weight(.bold))
                            .foregroundColor(.orange)
                    }

                    ProgressView(value: progress)
                        .tint(s.isAngry ? .pink : (goalDone ? .yellow : .mint))

                    if entry.isRecentPoke {
                        HStack(spacing: 5) {
                            Text(txt.pokeBurstLabel)
                                .font(.system(size: 10, weight: .black))
                                .padding(.horizontal, 6)
                                .padding(.vertical, 2)
                                .background(Color.pink.opacity(0.32), in: Capsule())
                                .foregroundColor(.pink)
                            Text("「\(s.greeting)」")
                                .font(.caption.weight(.semibold))
                                .foregroundColor(.white)
                                .lineLimit(2)
                        }
                        .padding(.horizontal, 7)
                        .padding(.vertical, 4)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color.pink.opacity(0.18), in: RoundedRectangle(cornerRadius: 10))
                        .overlay(
                            RoundedRectangle(cornerRadius: 10)
                                .stroke(Color.pink.opacity(0.70), lineWidth: 1)
                        )
                    } else {
                        Text("「\(s.greeting)」")
                            .font(.caption)
                            .foregroundColor(.white.opacity(0.88))
                            .lineLimit(2)
                    }

                    Spacer(minLength: 0)

                    HStack(spacing: 6) {
                        #if canImport(AppIntents)
                        if #available(iOS 17.0, *) {
                            Button(intent: PokeCompanionIntent()) {
                                Label(txt.patBtn, systemImage: "heart.fill")
                                    .font(.caption2.weight(.bold))
                                    .padding(.horizontal, 9)
                                    .padding(.vertical, 5)
                                    .background(Color.pink.opacity(0.25), in: Capsule())
                                    .foregroundColor(.pink)
                            }
                            .buttonStyle(.plain)
                        }
                        #endif

                        Link(destination: URL(string: "lzhcard://review")!) {
                            Text(txt.reviewBtn)
                                .font(.caption2.weight(.bold))
                                .padding(.horizontal, 9)
                                .padding(.vertical, 5)
                                .background(Color.mint, in: Capsule())
                                .foregroundColor(.black)
                        }

                        Link(destination: URL(string: "lzhcard://dialogue")!) {
                            Text(txt.chatBtn)
                                .font(.caption2.weight(.bold))
                                .padding(.horizontal, 8)
                                .padding(.vertical, 5)
                                .background(Color.white.opacity(0.16), in: Capsule())
                                .foregroundColor(.white)
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(12)
            .lzhCompanionWidgetBackground(isAngry: s.isAngry)
            .widgetURL(URL(string: "lzhcard://companion"))

        default:
            // .systemSmall
            VStack(alignment: .leading, spacing: 5) {
                HStack(spacing: 7) {
                    LzhCompanionAvatarView(characterId: s.characterId, isAngry: s.isAngry, isGoalDone: goalDone, size: 38, avatarVersion: Int(s.updatedAt))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(s.companionName)
                            .font(.caption.weight(.black))
                            .foregroundColor(.white)
                            .lineLimit(1)
                        Text(entry.isRecentPoke ? txt.pokeBurstLabel : (s.isAngry ? "💢 \(txt.angryBadge)" : "❤️ Lv.\(s.affectionLevel)"))
                            .font(.system(size: 10, weight: .bold))
                            .foregroundColor(entry.isRecentPoke ? .pink : (s.isAngry ? .pink : .mint))
                            .lineLimit(1)
                    }
                }

                Text(s.greeting)
                    .font(.caption2.weight(entry.isRecentPoke ? .semibold : .regular))
                    .foregroundColor(entry.isRecentPoke ? .white : .white.opacity(0.84))
                    .padding(entry.isRecentPoke ? 5 : 0)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(entry.isRecentPoke ? Color.pink.opacity(0.22) : Color.clear, in: RoundedRectangle(cornerRadius: 8))
                    .lineLimit(2)

                Spacer(minLength: 0)

                HStack(spacing: 4) {
                    Text("\(s.todayReviews)/\(target)")
                        .font(.caption2.weight(.black))
                        .foregroundColor(goalDone ? .yellow : .mint)
                    Spacer()
                    #if canImport(AppIntents)
                    if #available(iOS 17.0, *) {
                        Button(intent: PokeCompanionIntent()) {
                            Label(txt.patBtn, systemImage: "heart.fill")
                                .font(.system(size: 10, weight: .bold))
                                .padding(.horizontal, 7)
                                .padding(.vertical, 3)
                                .background(Color.pink.opacity(0.28), in: Capsule())
                                .foregroundColor(.pink)
                        }
                        .buttonStyle(.plain)
                    } else {
                        Text("🔥 \(s.streakDays)d")
                            .font(.caption2.weight(.bold))
                            .foregroundColor(.orange)
                    }
                    #else
                    Text("🔥 \(s.streakDays)d")
                        .font(.caption2.weight(.bold))
                        .foregroundColor(.orange)
                    #endif
                }
                ProgressView(value: progress)
                    .tint(s.isAngry ? .pink : (goalDone ? .yellow : .mint))
            }
            .padding(11)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .lzhCompanionWidgetBackground(isAngry: s.isAngry)
            .widgetURL(URL(string: "lzhcard://companion"))
        }
    }
}

@available(iOS 16.0, *)
struct LzhCompanionWidget: Widget {
    let kind: String = "LzhCompanionWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: LzhCompanionTimelineProvider()) { entry in
            LzhCompanionWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("LZHCard 專屬夥伴小工具")
        .description("在主畫面與鎖定畫面養你的夥伴，即時查看今日目標、互動摸頭增加好感度。")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular, .accessoryRectangular])
    }
}

// MARK: - Home & Lock Screen Study Progress Widget

struct LzhStudyEntry: TimelineEntry {
    let date: Date
    let dueCount: Int
    let streakDays: Int
    let totalWords: Int
    let featuredWord: String
    let featuredMeaning: String
    let characterId: String
    let companionName: String
    let isAngry: Bool
    let todayReviews: Int
    let targetReviews: Int
}

struct LzhStudyTimelineProvider: TimelineProvider {
    func placeholder(in context: Context) -> LzhStudyEntry {
        LzhStudyEntry(
            date: Date(),
            dueCount: 12,
            streakDays: 7,
            totalWords: 320,
            featuredWord: "resilient",
            featuredMeaning: "有韌性的、能迅速恢復的",
            characterId: "kohaku",
            companionName: "狐安",
            isAngry: false,
            todayReviews: 12,
            targetReviews: 20
        )
    }

    func getSnapshot(in context: Context, completion: @escaping (LzhStudyEntry) -> Void) {
        completion(loadCurrentEntry())
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<LzhStudyEntry>) -> Void) {
        let entry = loadCurrentEntry()
        let nextRefresh = Calendar.current.date(byAdding: .minute, value: 15, to: Date()) ?? Date().addingTimeInterval(900)
        completion(Timeline(entries: [entry], policy: .after(nextRefresh)))
    }

    private func loadCurrentEntry() -> LzhStudyEntry {
        let snap = LzhSharedEcosystemStore.loadSnapshot()
        let comp = LzhSharedEcosystemStore.loadCompanionSnapshot()
        let useCompStudy = comp.updatedAt >= snap.updatedAt && (comp.totalWords > 0 || comp.dueCount > 0 || !comp.featuredWord.isEmpty)
        return LzhStudyEntry(
            date: Date(),
            dueCount: max(0, useCompStudy ? comp.dueCount : snap.dueCount),
            streakDays: max(0, max(snap.streakDays, comp.streakDays)),
            totalWords: max(0, useCompStudy ? comp.totalWords : snap.totalWords),
            featuredWord: (useCompStudy && !comp.featuredWord.isEmpty) ? comp.featuredWord : snap.featuredWord,
            featuredMeaning: (useCompStudy && !comp.featuredMeaning.isEmpty) ? comp.featuredMeaning : snap.featuredMeaning,
            characterId: comp.characterId.isEmpty ? "kohaku" : comp.characterId,
            companionName: comp.companionName.isEmpty ? "狐安" : comp.companionName,
            isAngry: comp.isAngry,
            todayReviews: max(0, comp.todayReviews),
            targetReviews: max(1, comp.targetReviews)
        )
    }
}

private extension View {
    @ViewBuilder
    func lzhStudyWidgetContainerBackground() -> some View {
        let bgGradient = LinearGradient(
            colors: [
                Color(red: 0.06, green: 0.10, blue: 0.20),
                Color(red: 0.09, green: 0.15, blue: 0.29)
            ],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
        if #available(iOS 17.0, *) {
            self.containerBackground(for: .widget) {
                bgGradient
            }
        } else {
            self.background(bgGradient)
        }
    }
}

@available(iOS 16.0, *)
struct LzhStudyProgressWidgetEntryView: View {
    @Environment(\.widgetFamily) private var family
    let entry: LzhStudyEntry

    var body: some View {
        let goalDone = entry.todayReviews >= max(1, entry.targetReviews)
        switch family {
        case .accessoryCircular:
            ZStack {
                AccessoryWidgetBackground()
                VStack(spacing: 1) {
                    Text("\(entry.dueCount)")
                        .font(.system(size: 16, weight: .black, design: .rounded))
                    Text("待複習")
                        .font(.system(size: 9, weight: .bold))
                        .opacity(0.85)
                }
            }
            .widgetURL(URL(string: "lzhcard://review"))

        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 4) {
                    Image(systemName: "rectangle.stack.fill")
                        .font(.caption2)
                    Text("LZHCard · 待複習 \(entry.dueCount)")
                        .font(.caption.weight(.bold))
                        .lineLimit(1)
                }
                Text("🔥 連勝 \(entry.streakDays) 天 · 共 \(entry.totalWords) 詞")
                    .font(.caption2)
                    .opacity(0.85)
                    .lineLimit(1)
                if !entry.featuredWord.isEmpty {
                    Text("\(entry.featuredWord) \(entry.featuredMeaning)")
                        .font(.caption2.weight(.semibold))
                        .lineLimit(1)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .widgetURL(URL(string: "lzhcard://review"))

        case .systemMedium:
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 6) {
                        LzhCompanionAvatarView(characterId: entry.characterId, isAngry: entry.isAngry, isGoalDone: goalDone, size: 28)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(entry.companionName)
                                .font(.caption2.weight(.black))
                                .foregroundColor(.white)
                                .lineLimit(1)
                            Text("LZHCard")
                                .font(.system(size: 9, weight: .bold))
                                .foregroundColor(.white.opacity(0.62))
                        }
                    }
                    Text("\(entry.dueCount)")
                        .font(.system(size: 30, weight: .black, design: .rounded))
                        .foregroundColor(.mint)
                        .lineLimit(1)
                    Text("今日待複習卡片")
                        .font(.caption2.weight(.bold))
                        .foregroundColor(.white.opacity(0.75))
                    Spacer(minLength: 2)
                    HStack(spacing: 6) {
                        Text("🔥 \(entry.streakDays) 天")
                            .font(.caption2.weight(.bold))
                            .padding(.horizontal, 7)
                            .padding(.vertical, 3)
                            .background(Color.orange.opacity(0.24), in: Capsule())
                            .foregroundColor(.orange)
                        Text("\(entry.totalWords) 詞")
                            .font(.caption2.weight(.bold))
                            .foregroundColor(.white.opacity(0.7))
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)

                VStack(alignment: .leading, spacing: 6) {
                    Text("精選記憶卡")
                        .font(.caption2.weight(.bold))
                        .foregroundColor(.cyan.opacity(0.9))
                    if !entry.featuredWord.isEmpty {
                        Text(entry.featuredWord)
                            .font(.subheadline.weight(.black))
                            .foregroundColor(.white)
                            .lineLimit(2)
                        Text(entry.featuredMeaning.isEmpty ? "點擊前往複習" : entry.featuredMeaning)
                            .font(.caption)
                            .foregroundColor(.white.opacity(0.75))
                            .lineLimit(2)
                    } else {
                        Text("開始今日學習")
                            .font(.subheadline.weight(.bold))
                            .foregroundColor(.white)
                        Text("點擊快速開啟單字卡或即時翻譯")
                            .font(.caption2)
                            .foregroundColor(.white.opacity(0.68))
                    }
                    Spacer(minLength: 2)
                    HStack(spacing: 6) {
                        Link(destination: URL(string: "lzhcard://review")!) {
                            Text("開始複習")
                                .font(.caption2.weight(.bold))
                                .padding(.horizontal, 9)
                                .padding(.vertical, 4)
                                .background(Color.mint, in: Capsule())
                                .foregroundColor(.black)
                        }
                        Link(destination: URL(string: "lzhcard://companion")!) {
                            Text(entry.companionName)
                                .font(.caption2.weight(.bold))
                                .padding(.horizontal, 8)
                                .padding(.vertical, 4)
                                .background(Color.white.opacity(0.16), in: Capsule())
                                .foregroundColor(.white)
                                .lineLimit(1)
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(10)
                .background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
            }
            .padding(12)
            .lzhStudyWidgetContainerBackground()
            .widgetURL(URL(string: "lzhcard://review"))

        default:
            VStack(alignment: .leading, spacing: 5) {
                HStack(spacing: 6) {
                    LzhCompanionAvatarView(characterId: entry.characterId, isAngry: entry.isAngry, isGoalDone: goalDone, size: 28)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(entry.companionName)
                            .font(.caption2.weight(.black))
                            .foregroundColor(.white)
                            .lineLimit(1)
                        Text("🔥 \(entry.streakDays)d")
                            .font(.system(size: 10, weight: .bold))
                            .foregroundColor(.orange)
                    }
                    Spacer(minLength: 0)
                }
                Spacer(minLength: 2)
                Text("\(entry.dueCount)")
                    .font(.system(size: 32, weight: .black, design: .rounded))
                    .foregroundColor(.mint)
                Text("今日待複習")
                    .font(.caption2.weight(.bold))
                    .foregroundColor(.white.opacity(0.75))
                if !entry.featuredWord.isEmpty {
                    Text(entry.featuredWord)
                        .font(.caption.weight(.bold))
                        .foregroundColor(.white)
                        .lineLimit(1)
                } else {
                    Text("字庫共 \(entry.totalWords) 詞")
                        .font(.caption2)
                        .foregroundColor(.white.opacity(0.65))
                }
            }
            .padding(12)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .lzhStudyWidgetContainerBackground()
            .widgetURL(URL(string: "lzhcard://review"))
        }
    }
}

@available(iOS 16.0, *)
struct LzhStudyProgressWidget: Widget {
    let kind: String = "LzhStudyProgressWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: LzhStudyTimelineProvider()) { entry in
            LzhStudyProgressWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("LZHCard 每日學習小工具")
        .description("快速查看今日待複習數、連續學習天數與精選單字卡。")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
    }
}

// MARK: - iOS 18+ Control Center Quick Controls (v15.3)

#if compiler(>=6.0) && canImport(AppIntents)
@available(iOS 18.0, *)
struct LzhQuickReviewControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "LzhQuickReviewControl") {
            ControlWidgetButton(action: StartReviewSessionIntent()) {
                Label("LZHCard 複習", systemImage: "rectangle.stack.fill")
            }
        }
        .displayName("LZHCard 開始複習")
        .description("從控制中心或動作按鈕一鍵進入單字複習。")
    }
}

@available(iOS 18.0, *)
struct LzhCompanionDialogueControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "LzhCompanionDialogueControl") {
            ControlWidgetButton(action: StartCompanionDialogueIntent()) {
                Label("夥伴對話", systemImage: "bubble.left.and.bubble.right.fill")
            }
        }
        .displayName("LZHCard 夥伴對話")
        .description("從控制中心一鍵開啟與夥伴的情境口說練習。")
    }
}
#endif

@main
struct LzhLiveActivityWidgetBundle: WidgetBundle {
    var body: some Widget {
        #if canImport(ActivityKit)
        LzhTranslateLiveActivityWidget()
        LzhCompanionLiveActivityWidget()
        #endif
        LzhCompanionWidget()
        LzhStudyProgressWidget()
        #if compiler(>=6.0) && canImport(AppIntents)
        if #available(iOS 18.0, *) {
            LzhQuickReviewControl()
        }
        if #available(iOS 18.0, *) {
            LzhCompanionDialogueControl()
        }
        #endif
    }
}
