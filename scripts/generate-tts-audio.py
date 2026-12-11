#!/usr/bin/env python3
"""
LZHCard v15 — 免費開源本機統一音庫批次產生器 (Kokoro TTS / Piper TTS)
用途：
  1. 讀取 www/data/dict-en-*.json 與 dict-ja-jlpt.json，使用同一個固定美式女聲 (af_heart) 批次產生所有單字與例句音檔
  2. 讀取台詞本清單，為小狐嚮導產生 中 / 日 / 英 三種不同聲線的專屬語音檔
  3. 自動輸出 manifest JSON，供 App 內「離線資源管理」分包下載使用，完全零 API 費用！

安裝方式（免費開源，於本機執行）：
  pip install kokoro>=0.9.4 soundfile pydub
  # 若需輸出極輕量 opus / mp3，請確保系統 PATH 內有 ffmpeg

執行方式：
  python scripts/generate-tts-audio.py --target all
  python scripts/generate-tts-audio.py --target guide
  python scripts/generate-tts-audio.py --target words --limit 500
"""

import argparse
import hashlib
import json
import os
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "www" / "data"
AUDIO_DIR = ROOT / "www" / "audio"

# 統一聲線設定（Kokoro TTS）
VOICE_MAP = {
    "en_word": ("a", "af_heart"),   # 統一美式女聲（單字/例句/自訂角色）
    "guide_en": ("a", "af_bella"),  # 小狐嚮導 · 活潑英文聲線
    "guide_ja": ("j", "jf_alpha"),  # 小狐嚮導 · 元氣日文聲線
    "guide_zh": ("z", "zf_xiaoxiao"),  # 小狐嚮導 · 可愛中文聲線
}

GUIDE_LINES = [
    ("welcome_01", "嗨！我是你的專屬嚮導小狐！準備好一起把單字通通收進腦袋裡了嗎？", "やっほー！案内役の小狐だよ！今日も一緒に単語をバッチリ覚えよっ！", "Hey there! I'm Kohaku, your fox guide! Ready to crush some vocabulary today?"),
    ("streak_keep", "太神啦！連勝紀錄又推進一天，今天的你也閃閃發光喔！", "すごーい！連続記録更新だよ！今日のきみ、キラキラしてるね！", "Awesome! Your streak keeps growing—you are totally on fire today!"),
    ("goal_done", "恭喜完成今日目標！獎勵我先幫你收好了，快去領吧！", "今日の目標クリアおめでとう！ご褒美を用意したよ、受け取ってね！", "Daily goal smashed! I kept your rewards warm—go claim them now!"),
    ("angry_miss_01", "喂喂喂！昨天說好要背單字結果跑去哪裡摸魚了？再不補回來我真的要生氣囉！", "ちょっとちょっと！昨日さぼったでしょ？ちゃんと復習しないと怒るからね！", "Hey! Where did you sneak off to yesterday? Don't make me pout—let's catch up right now!"),
    ("angry_miss_02", "哼！連勝差點斷掉了知不知道！快打開字卡，現在補救還來得及！", "むぅっ！連続記録が危ないんだよ？今すぐカードを開いて取り戻そう！", "Hmph! Your streak is on thin ice! Open your flashcards before I lose my fluff!"),
    ("remind_evening", "太陽下山囉～只差幾張就達標了，花三分鐘搞定就能安心去玩啦！", "もう夕方だよ〜あと数枚で達成！3分だけ頑張ってスッキリ終わらせよ！", "Evening check-in! Just a few cards left—three minutes and you're totally free!"),
    ("combo_10", "十連擊！這速度太離譜了吧，單字全都被你秒殺了！", "10コンボ達成！速すぎっ！単語が次々ノックアウトされてるよ！", "Ten-hit combo! At this speed the words don't even stand a chance!"),
    ("battle_start", "前方發現單字史萊姆！答對單字就能發動攻擊，衝啊！", "前方に単語スライム発見！正解して攻撃を決めよう、いくよっ！", "Wild Vocab Slime ahead! Answer fast to land a critical hit—let's go!"),
    ("battle_win", "完美勝利！經驗值跟金幣通通到手，我們根本是無敵拍檔！", "完全勝利！経験値もコインもゲット、わたしたち最強コンビだね！", "Flawless victory! Coins and XP secured—we make an unstoppable team!"),
    ("dialogue_start", "歡迎來到情境對話！別怕講錯，說得卡卡的我也會溫柔幫你修正喔！", "シチュエーション会話へようこそ！間違えても大丈夫、やさしく直すからね！", "Welcome to Dialogue Practice! Don't worry about mistakes—I've got your back!"),
]


def slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9\u3040-\u30ff\u4e00-\u9faf]+", "_", text.strip().lower())
    return s.strip("_")[:64] or "word"


def fnv1a_hex(text: str) -> str:
    h = 2166136261
    for ch in text:
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return f"{h:08x}"


def synth_kokoro(pipeline, text: str, voice: str, out_mp3: Path):
    import soundfile as sf
    import numpy as np

    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    if out_mp3.exists() and out_mp3.stat().st_size > 200:
        return True

    chunks = []
    for _, _, audio in pipeline(text, voice=voice, speed=1.0):
        chunks.append(audio)
    if not chunks:
        return False

    wav_path = out_mp3.with_suffix(".wav")
    sf.write(str(wav_path), np.concatenate(chunks), 24000)

    # 轉檔成極輕量 32kbps mp3 節省手機離線空間
    try:
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav_path), "-codec:a", "libmp3lame", "-b:a", "32k", str(out_mp3)],
            check=True,
        )
        wav_path.unlink(missing_ok=True)
    except Exception:
        wav_path.rename(out_mp3.with_suffix(".wav"))
    return True


def main():
    parser = argparse.ArgumentParser(description="LZHCard 免費本機統一音庫產生器 (Kokoro TTS)")
    parser.add_argument("--target", choices=["all", "guide", "words", "sentences"], default="guide")
    parser.add_argument("--limit", type=int, default=0, help="限制產生筆數（0=全部）")
    args = parser.parse_args()

    try:
        from kokoro import KPipeline
    except ImportError:
        print("尚未安裝 kokoro。請執行：pip install kokoro soundfile numpy")
        print("（完全免費開源、本機執行，零 API 費用）")
        return

    pipelines = {}

    def get_pipe(lang_code):
        if lang_code not in pipelines:
            pipelines[lang_code] = KPipeline(lang_code=lang_code)
        return pipelines[lang_code]

    if args.target in ("all", "guide"):
        for lang_key, idx in [("zh", 1), ("ja", 2), ("en", 3)]:
            lcode, voice = VOICE_MAP[f"guide_{lang_key}"]
            pipe = get_pipe(lcode)
            manifest_files = []
            for row in GUIDE_LINES:
                cue_id = row[0]
                text = row[idx]
                out_file = AUDIO_DIR / "guide" / lang_key / f"{cue_id}.mp3"
                if synth_kokoro(pipe, text, voice, out_file):
                    manifest_files.append(f"audio/guide/{lang_key}/{cue_id}.mp3")
            man_path = AUDIO_DIR / "guide" / lang_key / "manifest.json"
            man_path.parent.mkdir(parents=True, exist_ok=True)
            man_path.write_text(json.dumps({"lang": lang_key, "voice": voice, "files": manifest_files}, ensure_ascii=False, indent=2), encoding="utf-8")
            print(f"[Guide {lang_key}] 完成 {len(manifest_files)} 句語音")

    if args.target in ("all", "words", "sentences"):
        en_files = ["dict-en-core.json", "dict-en-gsat-adv.json", "dict-en-exams.json"]
        entries = []
        for fn in en_files:
            p = DATA_DIR / fn
            if p.exists():
                entries.extend(json.loads(p.read_text(encoding="utf-8")).get("entries", []))
        if args.limit > 0:
            entries = entries[: args.limit]

        lcode, voice = VOICE_MAP["en_word"]
        pipe = get_pipe(lcode)
        word_manifest = []
        sent_manifest = []

        for e in entries:
            w = e.get("w", "").strip()
            s = e.get("s", "").strip()
            if w and args.target in ("all", "words"):
                slug = slugify(w)
                out_w = AUDIO_DIR / "en" / "words" / f"{slug}.mp3"
                if synth_kokoro(pipe, w, voice, out_w):
                    word_manifest.append(f"audio/en/words/{slug}.mp3")
            if s and args.target in ("all", "sentences"):
                h = fnv1a_hex(s.lower())
                out_s = AUDIO_DIR / "en" / "sentences" / f"{h}.mp3"
                if synth_kokoro(pipe, s, voice, out_s):
                    sent_manifest.append(f"audio/en/sentences/{h}.mp3")

        if word_manifest:
            (AUDIO_DIR / "manifest-words.json").write_text(json.dumps({"voice": voice, "files": word_manifest}, indent=2), encoding="utf-8")
            print(f"[Words] 完成 {len(word_manifest)} 個單字音檔")
        if sent_manifest:
            (AUDIO_DIR / "manifest-sentences.json").write_text(json.dumps({"voice": voice, "files": sent_manifest}, indent=2), encoding="utf-8")
            print(f"[Sentences] 完成 {len(sent_manifest)} 句例句音檔")


if __name__ == "__main__":
    main()
