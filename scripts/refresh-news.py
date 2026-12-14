"""Refresh the public site snapshot from the publishers' feeds."""
from datetime import datetime, timedelta, timezone
from html import unescape
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree
from zoneinfo import ZoneInfo
import json
import re

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "dist" / "daily-news.json"
FEEDS = {
    "apple_en": "https://www.apple.com/newsroom/rss-feed.rss",
    "apple_zh": "https://www.apple.com/tw/newsroom/rss-feed.rss",
    "9to5mac": "https://9to5mac.com/feed/",
}
TOPICS = re.compile(r"\biphone\b|\bios\s*\d+\b|apple intelligence|siri|financial results|quarter results|財務業績|財務報告|供應鏈", re.I)


def fetch_feed(url):
    request = Request(url, headers={"User-Agent": "G4-iPhone-News/1.0", "Accept": "application/atom+xml, application/rss+xml, application/xml"})
    with urlopen(request, timeout=18) as response:
        return ElementTree.fromstring(response.read(2_000_001))


def clean(text):
    return " ".join(unescape(re.sub(r"<[^>]+>", " ", text or "")).split())


def stories(source, feed, now):
    provider = "9to5Mac" if source == "9to5mac" else "Apple Newsroom"
    allowed_host = "9to5mac.com" if source == "9to5mac" else "www.apple.com"
    atom = feed.tag.endswith("}feed")
    for row in feed.findall("{*}entry" if atom else "./channel/item"):
        title = clean(row.findtext("{*}title"))
        link = row.find("{*}link")
        raw_url = (link.get("href", "") if atom else link.text or "") if link is not None else ""
        parts = urlsplit(raw_url.strip())
        if parts.scheme != "https" or parts.netloc != allowed_host or not title:
            continue
        date = (row.findtext("{*}published") or row.findtext("{*}updated")) if atom else row.findtext("pubDate")
        try:
            if atom:
                published = datetime.fromisoformat(date)
            else:
                from email.utils import parsedate_to_datetime
                published = parsedate_to_datetime(date)
            if published > now or (now - published).days > 90:
                continue
        except (TypeError, ValueError):
            continue
        summary = clean(row.findtext("{*}summary") if atom else row.findtext("description"))
        url = urlunsplit((parts.scheme, parts.netloc, parts.path, "", ""))
        key = "apple:" + parts.path.rstrip("/").split("/")[-1] if atom else url.rstrip("/")
        yield key, {
            "title": title[:210], "summary": summary, "url": url, "date": published.date().isoformat(),
            "published": published.isoformat(), "source": provider,
        }


def save_snapshot(payload, previous):
    """Record each run and keep the previous seven-day reports."""
    checked = datetime.fromisoformat(payload["checkedAt"])
    end = checked.date()
    start = end - timedelta(days=6)
    entries = [story for story in payload["stories"]
               if start.isoformat() <= story["date"] <= end.isoformat()]
    report = {"executedAt": payload["checkedAt"], "from": start.isoformat(),
              "to": end.isoformat(), "stories": entries[:8],
              "unavailable": payload["unavailable"]}
    earlier = [item for item in previous.get("reports", []) if item["executedAt"] != report["executedAt"]]
    payload["reports"] = [report, *earlier]
    temporary = TARGET.with_suffix(".tmp")
    temporary.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
    temporary.replace(TARGET)


def main():
    now = datetime.now(timezone.utc)
    today = now.astimezone(ZoneInfo("Asia/Taipei")).date().isoformat()
    last = json.loads(TARGET.read_text()) if TARGET.exists() else {"stories": []}
    if last.get("checkedAt", "")[:10] == today and not last.get("unavailable"):
        if not last.get("reports"):
            save_snapshot(last, last)
        print(f"Already checked on {today}")
        return
    found = {}
    unavailable = []
    for name, url in FEEDS.items():
        try:
            found[name] = dict(stories(name, fetch_feed(url), now))
        except (OSError, ValueError, ElementTree.ParseError) as error:
            print(f"{name}: {error}")
            unavailable.append(name)
    if not found.keys() & {"apple_en", "apple_zh", "9to5mac"}:
        raise SystemExit("No feed responded. Keeping the previous snapshot.")

    # Preserve prior entries across feed rotations and temporary outages.
    combined = {article["id"]: article for article in last["stories"]}
    for name, entries in found.items():
        for key, entry in entries.items():
            if not TOPICS.search(entry["title"]):
                continue
            existing = combined.get(key, {})
            article = {k: v for k, v in entry.items() if k not in ("title", "summary", "url")}
            article.update({k: v for k, v in existing.items() if k in ("en", "zh")})
            language = "zh" if name == "apple_zh" else "en"
            article[language] = {"title": entry["title"], "url": entry["url"]}
            article["id"] = key
            combined[key] = article
    ordered = sorted(combined.values(), key=lambda story: (story["date"], story["id"]), reverse=True)
    payload = {"checkedAt": now.astimezone(ZoneInfo("Asia/Taipei")).isoformat(timespec="seconds"),
               "unavailable": unavailable, "stories": ordered[:120]}
    save_snapshot(payload, last)
    print(f"{today}: {len(ordered[:120])} relevant headlines; {len(unavailable)} feeds unavailable.")


if __name__ == "__main__":
    main()
