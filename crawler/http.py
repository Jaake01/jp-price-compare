"""有禮貌的 HTTP 工具：固定 User-Agent、請求間隔、失敗重試。只用標準函式庫。"""
import http.client
import json
import time
import urllib.error
import urllib.parse
import urllib.request

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/130.0 Safari/537.36"
)
MIN_INTERVAL = 1.5  # 秒，SPEC 要求至少 1 秒
DELAYS = (5, 20, 45)  # 每次重試前等幾秒；官網常見的「連線被中斷」要隔久一點才會恢復
DELAY_BUDGET = 600  # 整次執行最多花 10 分鐘在等重試，超過後每個網址只快速重試一次

_last_request = 0.0
_waited = 0


class FetchError(Exception):
    pass


def _wait():
    global _last_request
    delay = MIN_INTERVAL - (time.monotonic() - _last_request)
    if delay > 0:
        time.sleep(delay)
    _last_request = time.monotonic()


def request(url, *, data=None, headers=None, params=None, timeout=60):
    """回傳 bytes。data 為 dict 時以 JSON POST。"""
    return request_full(url, data=data, headers=headers, params=params, timeout=timeout)[0]


def request_full(url, *, data=None, headers=None, params=None, timeout=60):
    """回傳 (bytes, 回應標頭, 最後的網址)。需要看回應標頭或是否被轉址時用。"""
    global _waited
    if params:
        url += ("&" if "?" in url else "?") + urllib.parse.urlencode(params)
    hdrs = {"User-Agent": USER_AGENT, "Accept-Language": "zh-TW"}
    hdrs.update(headers or {})
    body = None
    if data is not None:
        body = json.dumps(data).encode()
        hdrs.setdefault("Content-Type", "application/json; charset=utf-8")
    last_err = None
    for delay in (*(DELAYS if _waited < DELAY_BUDGET else DELAYS[:1]), None):
        _wait()
        req = urllib.request.Request(url, data=body, headers=hdrs)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read(), resp.headers, resp.geturl()
        except (urllib.error.URLError, TimeoutError, ConnectionError, http.client.HTTPException) as e:
            last_err = e
            # 4xx（除了 429）重試也沒用
            if delay is None or (isinstance(e, urllib.error.HTTPError) and e.code < 500 and e.code != 429):
                break
            _waited += delay
            time.sleep(delay)
    raise FetchError(f"{url[:120]}: {last_err}")


def get_json(url, **kw):
    raw = request(url, **kw)
    try:
        return json.loads(raw)
    except ValueError as e:
        raise FetchError(f"{url[:120]}: 回應不是 JSON（{raw[:80]!r}）") from e
