"""重試規則：連線中斷會多等一下再試，4xx 不重試，總等待時間有上限。不連網。"""
import io
import unittest
import urllib.error
from unittest import mock

from crawler import http


class Resp(io.BytesIO):
    headers = {}

    def geturl(self):
        return "https://example.com/"


class RetryTest(unittest.TestCase):
    def setUp(self):
        self.sleeps = []
        for p in (mock.patch.object(http, "_waited", 0), mock.patch.object(http, "_wait", lambda: None),
                  mock.patch.object(http.time, "sleep", self.sleeps.append)):
            p.start()
            self.addCleanup(p.stop)

    def run_with(self, *results):
        with mock.patch.object(http.urllib.request, "urlopen", side_effect=list(results)) as m:
            try:
                return http.request("https://example.com/"), m.call_count
            except http.FetchError:
                return None, m.call_count

    def test_connection_reset_recovers(self):
        reset = urllib.error.URLError(ConnectionResetError(104, "Connection reset by peer"))
        self.assertEqual(self.run_with(reset, reset, reset, Resp(b"ok")), (b"ok", 4))
        self.assertEqual(self.sleeps, [5, 20, 45])

    def test_gives_up_without_last_sleep(self):
        self.assertEqual(self.run_with(*[TimeoutError()] * 4), (None, 4))
        self.assertEqual(self.sleeps, [5, 20, 45])

    def test_404_not_retried(self):
        self.assertEqual(self.run_with(urllib.error.HTTPError("u", 404, "x", {}, None)), (None, 1))
        self.assertEqual(self.sleeps, [])

    def test_budget(self):
        http._waited = http.DELAY_BUDGET
        self.assertEqual(self.run_with(*[TimeoutError()] * 2), (None, 2))
        self.assertEqual(self.sleeps, [5])


if __name__ == "__main__":
    unittest.main()
