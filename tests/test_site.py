import json
import os
import tempfile
import unittest

from crawler import site


class SiteTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = tmp.name
        self.web, self.data = (os.path.join(self.dir, d) for d in ("web", "data"))
        self.write("web/sw.js", "const BUILD = '__BUILD__';")
        self.write("web/version.js", "export const BUILD = '__BUILD__';")
        self.write("web/tests/a.mjs", "x")
        self.write("web/vendor/data/keep.js", "x")
        tw = {"brand": "NITORI", "items": [{"id": "1", "altIds": ["2"], "variants": [{"ids": ["3"]}]}]}
        jp = {"brand": "NITORI", "count": 4, "items": {k: {"name": k} for k in "1239"}}
        self.write("data/nitori.json", json.dumps(tw))
        self.write("data/nitori_jp.json", json.dumps(jp))

    def write(self, rel, text):
        path = os.path.join(self.dir, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)

    def read(self, rel):
        with open(os.path.join(self.dir, rel), encoding="utf-8") as f:
            return f.read()

    def test_build(self):
        out = os.path.join(self.dir, "out")
        build_id, index = site.build(self.web, self.data, out)
        self.assertIn(build_id, self.read("out/sw.js"))
        self.assertIn(build_id, self.read("out/version.js"))
        self.assertFalse(os.path.exists(os.path.join(out, "tests")))
        self.assertTrue(os.path.exists(os.path.join(out, "vendor/data/keep.js")))  # 只略過最上層的 data
        jp = json.loads(self.read("out/data/nitori_jp.json"))
        self.assertEqual((sorted(jp["items"]), jp["count"]), (["1", "2", "3"], 3))
        self.assertEqual(sorted(index), ["nitori", "nitori_jp"])  # 沒有的品牌略過
        self.assertEqual(json.loads(self.read("out/data/index.json"))["files"], index)

    def test_build_id_follows_web_files_only(self):
        a = site.web_hash(self.web)
        self.write("web/data/uq.json", "{}")
        self.assertEqual(site.web_hash(self.web), a)
        self.write("web/app.js", "1")
        self.assertNotEqual(site.web_hash(self.web), a)


if __name__ == "__main__":
    unittest.main()
