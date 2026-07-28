# -*- coding: utf-8 -*-
"""売上管理表の物件名から業態名の一覧を作り、brands.js を書き出す。

物件名は「業態名 店舗名」の形で入っていることが多い（1,106件中86%が空白入り）。
そこで空白区切りの前方部分のうち、2件以上の物件で共通して現れるものを業態名とみなす。

  使い方:  python tools/gen_brands.py "<売上管理表.xlsm のパス>"
          （パスを省くと tools/master_path.txt を読む）
  NASに接続できる社内で実行する。出力先は repo直下の brands.js。

※ このリポジトリは公開なので、社内のパスやIPはここに書かない
  （tools/master_path.txt は .gitignore 済み）。
※ brands.js には業態名しか書き出さない。店舗名は公開リポジトリに入れない。
"""
import sys, re, json, collections, datetime, pathlib

sys.stdout.reconfigure(encoding="utf-8")
import openpyxl

PATH_FILE = pathlib.Path(__file__).resolve().parent / "master_path.txt"
COL_NAME = 5
HEADER_ROW = 3
OUT = pathlib.Path(__file__).resolve().parent.parent / "brands.js"

# トリドールの業態（この一覧に載るものだけ全角スペース区切りにする）。
# 晩杯屋はトリドール物件として扱わないため入れない。
TORIDOLL = [
    "丸亀製麺", "丸亀製麵", "コナズ珈琲", "KONA'S", "KNOWS COFFEE",
    "肉のヤマ牛", "肉のヤマキ商店", "長田本庄軒", "とりどーる", "丸醤屋",
    "ラー麺ずんどう屋", "ずんどう屋", "豚屋とん一", "とんかつとん一",
    "天ぷらまきの", "まきの", "ふたば製麺", "いぶきうどん", "伊吹うどん",
    "焼きたてコッペ製パン", "焼き立てコッペ製パン", "ソラノイロ",
]

# 業態名として扱わないもの（住所・記号・数字だけ、など）
NG = re.compile(r"^[\d\W_]+$")

# 自動判定では残ってしまうが業態名ではないもの（手で除外）。
# ・地名やジャンル名：管理表では偶然すべて空白付きだが、一覧に無い店で誤って区切ってしまう
# ・英字ブランドの切れ端：正しくは「Girl's Bar LASTY」「modern korean NOURU」で、
#   1件ずつしか無いため業態名として抽出できない
MANUAL_NG = {"府中", "銀座", "焼鳥", "新宿", "Girl's", "modern"}


def master_path():
    if len(sys.argv) > 1:
        return sys.argv[1]
    if PATH_FILE.exists():
        return PATH_FILE.read_text(encoding="utf-8").strip()
    sys.exit(f"売上管理表のパスを引数で渡すか、{PATH_FILE} に書いてください。")


def load_names():
    ws = openpyxl.load_workbook(master_path(), data_only=True, read_only=True)["売上管理表"]
    names = set()
    for row in ws.iter_rows(min_row=HEADER_ROW + 1, max_col=COL_NAME, values_only=True):
        n = row[COL_NAME - 1]
        if n and str(n).strip():
            names.add(str(n).strip())
    return sorted(names)


def token_prefixes(name):
    """「A B C」→ 「A」「A B」を返す（名前そのものは業態名にしない）"""
    parts = [p for p in re.split(r"[ \u3000]+", name) if p]
    for k in range(1, len(parts)):
        yield " ".join(parts[:k])


def build(names):
    cnt = collections.Counter()
    for n in names:
        for p in token_prefixes(n):
            cnt[p] += 1

    cand = {p: c for p, c in cnt.items()
            if c >= 2 and len(p) >= 2 and not NG.match(p) and p not in MANUAL_NG}

    # 「LA」が常に「LA COCORICO」の一部でしかない場合は「LA」を捨てる
    # （件数が同じ＝より長い業態名としてしか現れていない）
    drop = set()
    for p, c in cand.items():
        for q, cq in cand.items():
            if q != p and q.startswith(p + " ") and cq == c:
                drop.add(p)
                break

    # 売上管理表自身が「そこで区切らない」と言っている候補は捨てる。
    # 例)「らーめん」は「らーめん大 蒲田店」があるので業態名ではない。
    #    「焼肉」も「焼肉がんちゃん」「焼肉赤牛」があるので捨てる。
    #    ジャンル名や地名がここで落ちる。
    for p in list(cand):
        if p in drop:
            continue
        key = re.sub(r"[ 　]+", "", p)
        for n in names:
            flat = re.sub(r"[ 　]+", "", n)
            if flat.startswith(key) and len(flat) > len(key):
                # 元の名前で key の直後が空白になっているか
                head, sep, _ = partition_at(n, len(key))
                if head is not None and not sep:
                    drop.add(p)
                    break

    return sorted(p for p in cand if p not in drop)


def partition_at(name, key_len):
    """空白を除いた先頭 key_len 文字ぶんを name から切り出し、
    その直後が空白かどうかを返す → (切り出した部分, 空白か, 残り)"""
    seen = 0
    for i, ch in enumerate(name):
        if seen == key_len:
            return name[:i], ch in " 　", name[i:]
        if ch not in " 　":
            seen += 1
    return (name, False, "") if seen == key_len else (None, False, "")


def main():
    names = load_names()
    brands = build(names)
    tori_keys = {t.replace(" ", "") for t in TORIDOLL}
    others = [b for b in brands if b.replace(" ", "") not in tori_keys]

    body = (
        "// 自動生成: tools/gen_brands.py（売上管理表の物件名から作成）\n"
        f"// 生成日 {datetime.date.today():%Y-%m-%d} / 物件名 {len(names)}件から抽出\n"
        "// 業態名だけを載せる。店舗名は公開リポジトリに入れない。\n\n"
        "// トリドールの業態 → 業態名と店舗名の間は全角スペース\n"
        "const TORIDOLL_BRANDS = "
        + json.dumps(TORIDOLL, ensure_ascii=False, indent=2)
        + ";\n\n"
        "// それ以外の業態 → 半角スペース\n"
        "const OTHER_BRANDS = "
        + json.dumps(others, ensure_ascii=False, indent=2)
        + ";\n"
    )
    OUT.write_text(body, encoding="utf-8")
    print(f"物件名 {len(names)}件 → 業態名 トリドール{len(TORIDOLL)}種 / その他{len(others)}種")
    print(f"書き出し: {OUT}")
    print("\n--- その他の業態名 ---")
    for b in others:
        print("  ", b)


if __name__ == "__main__":
    main()
