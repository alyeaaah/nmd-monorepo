#!/usr/bin/env python3
"""Isolated RSS route verification. Requires the synthetic Next production build.
See docs/rss-feed.md. Never points at live data.
"""
import json
import os
import subprocess
import threading
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs

API = "http://127.0.0.1:18821"
SITE = "http://127.0.0.1:15173"
SECRET = "synthetic-rss-integration-revalidation-32"
DATE = "2026-12-30T10:00:00.000Z"

def story(id, **changes):
    return dict(id=id, categoryId=None, category=None, title=f"Story {id}", author=None,
                excerpt=f"Summary {id}", slug=f"story-{id}", thumbnailUrl=None,
                metaDescription=None, publicationStatus="PUBLISHED", publishedAt=DATE,
                createdAt=DATE, updatedAt=DATE, deletedAt=None) | changes

state = {"rows": [], "mode": "normal"}

class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def do_GET(self):
        path = urlsplit(self.path)
        params = parse_qs(path.query)
        size = int(params.get("pageSize", ["20"])[0])
        page = int(params.get("page", ["1"])[0])
        status = 200
        if path.path == "/api/v1/public/news":
            rows = state["rows"]
            payload = {"data": rows[:size], "meta": {"page": page, "pageSize": size, "total": len(rows)}}
            if state["mode"] == "outage":
                status, payload = 503, {"message": "synthetic outage"}
            if state["mode"] == "partial":
                payload["meta"]["total"] = len(rows) + 1
        elif path.path == "/api/v1/public/catalog-settings":
            payload = {"data": {"showProducts": False}}
        elif path.path == "/api/v1/public/news/lead":
            payload = {"data": None}
        else:
            payload = {"data": [], "meta": {"page": page, "pageSize": size, "total": 0}}
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(payload).encode())

def request(path, body=None):
    headers = {}
    if body is not None:
        headers = {"Content-Type": "application/json", "x-revalidate-secret": SECRET}
    req = urllib.request.Request(SITE + path, data=json.dumps(body).encode() if body is not None else None, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            return res.status, res.headers, res.read()
    except urllib.error.HTTPError as res:
        return res.code, res.headers, res.read()

def invalidate():
    status, _, _ = request("/api/revalidate", {"tags": ["news"]})
    assert status == 200, status

def rss():
    status, headers, body = request("/feed.xml")
    assert status == 200, (status, body[:200])
    assert headers["Content-Type"].startswith("application/rss+xml")
    assert "no-store" in headers["Cache-Control"]
    return ET.fromstring(body)

def items(document):
    return document.findall("./channel/item")

def main():
    root = Path(__file__).resolve().parents[1]
    fixture = ThreadingHTTPServer(("127.0.0.1", 18821), Fixture)
    threading.Thread(target=fixture.serve_forever, daemon=True).start()
    env = os.environ | {
        "NEXT_PUBLIC_API_URL": API, "API_UPSTREAM_URL": API,
        "NEXT_PUBLIC_PUBLIC_URL": SITE, "NEXT_PUBLIC_DASHBOARD_URL": "http://127.0.0.1:5174",
        "NEXT_PUBLIC_GOOGLE_CLIENT_ID": "fixture-client.apps.googleusercontent.test",
        "NEXT_PUBLIC_CAPTCHA_ENABLED": "false", "NEXT_PUBLIC_CAPTCHA_SITE_KEY": "fixture-site-key",
        "REVALIDATE_SECRET": SECRET, "NEXT_TELEMETRY_DISABLED": "1",
    }
    proc = subprocess.Popen(["node", "node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "15173"], cwd=root, env=env)
    try:
        for _ in range(50):
            try:
                request("/feed.xml")
                break
            except (OSError, urllib.error.URLError):
                assert proc.poll() is None
                time.sleep(0.2)
        else:
            raise RuntimeError("Next server did not start")
        invalidate()
        assert rss().findtext("./channel/title") == "NMDC Feed"
        assert items(rss()) == []
        state["rows"] = [story("2", title="Approved & <story>", excerpt="A & B"), story("3", publishedAt="2026-12-31T10:00:00.000Z")]
        invalidate()
        live = items(rss())
        assert [a.findtext("guid") for a in live] == ["urn:nmdc-feed:news:3", "urn:nmdc-feed:news:2"]
        assert live[1].findtext("title") == "Approved & <story>"
        assert live[1].findtext("description") == "A & B"
        assert live[1].findtext("link") == SITE + "/news/story-2"
        assert live[0].findtext("pubDate") == "Thu, 31 Dec 2026 10:00:00 GMT"
        state["rows"] = [story("2", title="Correction", updatedAt="2027-01-01T12:00:00.000Z")]
        invalidate()
        corrected = items(rss())
        assert len(corrected) == 1 and corrected[0].findtext("guid") == live[1].findtext("guid")
        assert corrected[0].findtext("title") == "Correction"
        assert corrected[0].findtext("link") == live[1].findtext("link")
        # A private or deleted row indicates a broken public API contract. Fail closed.
        state["rows"] = [story("4", publicationStatus="DRAFT", title="PRIVATE DRAFT SENTINEL", publishedAt=None)]
        invalidate()
        status, _, body = request("/feed.xml")
        assert status == 503 and b"PRIVATE DRAFT" not in body
        state["rows"] = [story("2")]
        for mode in ["partial", "outage"]:
            state["mode"] = mode
            invalidate()
            status, _, body = request("/feed.xml")
            assert status == 503 and b"<rss" not in body, (mode, status)
        state["mode"] = "normal"
        invalidate()
        assert len(items(rss())) == 1
        status, _, html = request("/about")
        assert status == 200
        assert b'rel="alternate" type="application/rss+xml"' in html and b'href="/feed.xml"' in html
        print("PASS: empty, XML parsing, ordering, canonical URLs, correction GUID, withdrawal, draft guard, bad pagination, outage, recovery, tag revalidation and feed discovery")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.kill()
        fixture.shutdown()

if __name__ == "__main__":
    main()
