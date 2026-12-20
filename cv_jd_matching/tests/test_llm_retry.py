"""Unit tests — llm_client: gọi lại khi nhà cung cấp lỗi nhất thời hoặc model trả JSON hỏng; HTTP giả lập."""
import sys
import unittest
from pathlib import Path
from unittest import mock

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import llm_client  # noqa: E402
import semantic_matcher  # noqa: E402

GOOD = '{"matched": [{"requirement": "React"}], "missing": [], "match_score": 80}'


def reply(status, content=""):
    body = {"choices": [{"message": {"content": content}}]}
    return httpx.Response(status, json=body, request=httpx.Request("POST", "http://llm.test"))


class TestLlmRetry(unittest.TestCase):
    def run_match(self, outcomes):
        with mock.patch.dict("os.environ", {"LLM_API_KEY": "k", "LLM_BASE_URL": "http://llm.test"}), \
                mock.patch.object(llm_client.time, "sleep"), \
                mock.patch.object(llm_client.httpx, "post", side_effect=outcomes) as post:
            try:
                return semantic_matcher.semantic_match("cv", "jd"), post.call_count
            except RuntimeError as e:
                return e, post.call_count

    def test_bad_json_once_then_ok(self):
        for bad in ("", '{"matched": [', "[]"):
            out, calls = self.run_match([reply(200, bad), reply(200, GOOD)])
            self.assertEqual((out["match_score"], calls), (80.0, 2), bad)

    def test_bad_json_twice_raises(self):
        out, calls = self.run_match([reply(200, ""), reply(200, "")])
        self.assertIsInstance(out, RuntimeError)
        self.assertEqual(calls, 2)

    def test_transient_errors_retry(self):
        for bad in (reply(500), reply(502), reply(504), httpx.RemoteProtocolError("ngắt giữa chừng")):
            out, calls = self.run_match([bad, reply(200, GOOD)])
            self.assertEqual((out["match_score"], calls), (80.0, 2))

    def test_bad_key_does_not_retry(self):
        out, calls = self.run_match([reply(401)])
        self.assertIsInstance(out, RuntimeError)
        self.assertEqual(calls, 1)


if __name__ == "__main__":
    unittest.main()
