"""組合要發布的網站：複製 web/、精簡資料、產生資料版本表。

用法：python -m crawler.site --web web --data 資料目錄 --out _site

- 日本官網價格只留下台灣也有的商品（宜得利日本有兩萬多件，手機用不到，檔案會小很多）。
- data/index.json 記錄每個檔案的內容雜湊；手機只重新下載有變的檔案。
- sw.js 的 __BUILD__ 換成網頁檔案的雜湊：網頁有改才會通知「有新版本」。
"""
import argparse
import hashlib
import json
import os
import shutil
import sys

FILES = ["uq", "gu", "muji", "nitori", "gw", "niko", "montbell", "uq_jp", "gu_jp", "nitori_jp", "fx"]
JP = {"uq_jp": "uq", "gu_jp": "gu", "nitori_jp": "nitori"}
SKIP = ("tests", "data")


def _load(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def known_ids(products):
    """台灣商品所有可搜尋的編號。"""
    ids = set()
    for r in products.get("items") or []:
        ids.add(r["id"])
        ids.update(r.get("altIds") or [])
        for v in r.get("variants") or []:
            ids.update(v.get("ids") or [])
    return ids


def slim_jp(jp, products):
    """日本價格只留台灣也有的編號。"""
    ids = known_ids(products)
    items = {k: v for k, v in jp["items"].items() if k in ids}
    return dict(jp, items=items, count=len(items))


def build_data(src, out):
    os.makedirs(out, exist_ok=True)
    data = {k: d for k in FILES if (d := _load(os.path.join(src, f"{k}.json"))) is not None}
    index = {}
    for key, d in data.items():
        tw = data.get(JP.get(key))
        if tw:
            d = slim_jp(d, tw)
        raw = json.dumps(d, ensure_ascii=False, separators=(",", ":")).encode()
        with open(os.path.join(out, f"{key}.json"), "wb") as f:
            f.write(raw)
        index[key] = {"v": hashlib.sha256(raw).hexdigest()[:12], "size": len(raw)}
    with open(os.path.join(out, "index.json"), "w", encoding="utf-8") as f:
        json.dump({"files": index}, f)
    return index


def web_hash(web):
    h = hashlib.sha256()
    for root, dirs, names in os.walk(web):
        dirs[:] = sorted(d for d in dirs if d not in SKIP)
        for n in sorted(names):
            path = os.path.join(root, n)
            h.update(os.path.relpath(path, web).encode())
            with open(path, "rb") as f:
                h.update(f.read())
    return h.hexdigest()[:10]


def build(web, data, out):
    build_id = web_hash(web)
    shutil.copytree(web, out, ignore=lambda d, names: SKIP if os.path.samefile(d, web) else (), dirs_exist_ok=True)
    for name in ("sw.js", "version.js"):
        path = os.path.join(out, name)
        with open(path, encoding="utf-8") as f:
            text = f.read()
        if "__BUILD__" not in text:
            raise ValueError(f"{name} 裡找不到 __BUILD__")
        with open(path, "w", encoding="utf-8") as f:
            f.write(text.replace("__BUILD__", build_id))
    return build_id, build_data(data, os.path.join(out, "data"))


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--web", default="web")
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", default="_site")
    a = ap.parse_args(argv)
    build_id, index = build(a.web, a.data, a.out)
    print(f"版本 {build_id}")
    for k in FILES:
        print(f"  {k}: {index[k]['size'] // 1024} KB" if k in index else f"  {k}: 尚無資料")
    return 0 if index else 1


if __name__ == "__main__":
    sys.exit(main())
