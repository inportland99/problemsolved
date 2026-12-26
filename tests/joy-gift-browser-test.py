"""Verify the unlisted built page on loopback only, with no backend or credentials."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
import subprocess
import tempfile
import threading
import time
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
ASSETS = {
    "/assets/js/joy-gift/page.mjs", "/assets/js/joy-gift/counter.mjs",
    "/assets/js/joy-gift/model.mjs", "/assets/css/joy-gift.css",
    "/images/joy-gift/hero.jpg", "/images/joy-gift/joy-cabin.webp",
    "/images/joy-gift/joy-tropical.webp", "/images/joy-gift/joy-ocean.webp",
    "/images/joy-gift/joy-rain.webp",
}


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        route = urlparse(self.path).path
        if route == "/shefali/":
            page = (ROOT / "_site/shefali/index.html").read_text()
            page = re.sub(r'<script type="module" src="[^"]+"></script>',
                          '<script type="module" src="/browser-test.mjs"></script>', page)
            self.reply(page.encode(), "text/html")
        elif route == "/browser-test.mjs":
            self.reply((ROOT / "tests/fixtures/joy-gift-browser.mjs").read_bytes(), "text/javascript")
        elif route in ASSETS:
            super().do_GET()
        else:
            self.send_error(404)

    def reply(self, body, content_type):
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_args):
        pass


def chrome(url, width, height, screenshot=None):
    with tempfile.TemporaryDirectory(prefix="joy-gift-chrome-") as profile:
        command = [CHROME, "--headless", "--disable-gpu", "--disable-background-networking",
                   "--no-first-run", "--no-default-browser-check", f"--user-data-dir={profile}",
                   "--remote-debugging-port=0", "--hide-scrollbars", "about:blank"]
        with subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) as browser:
            try:
                port_file = Path(profile) / "DevToolsActivePort"
                for _ in range(200):
                    if port_file.exists():
                        break
                    if browser.poll() is not None:
                        raise RuntimeError("Local Chrome stopped before starting.")
                    time.sleep(.05)
                port = port_file.read_text().splitlines()[0]
                driver = ["node", str(ROOT / "tests/joy-gift-chrome.mjs"), port, url, str(width), str(height)]
                if screenshot:
                    driver.append(str(screenshot))
                result = subprocess.run(driver, capture_output=True, text=True, timeout=45)
                if result.returncode:
                    raise RuntimeError(result.stdout + result.stderr)
            finally:
                browser.terminate()
                try:
                    browser.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    browser.kill()
                    browser.wait()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    # Check generated navigation and any sitemap, not just template frontmatter.
    for page in (ROOT / "_site").rglob("*"):
        if page.suffix not in {".html", ".xml"} or page == ROOT / "_site/shefali/index.html":
            continue
        if re.search(r'(?:href|loc)[^>]*[\"\'>](?:https://drrajshah\.com)?/shefali(?:/|[\"\'<])', page.read_text()):
            raise RuntimeError(f"Unlisted page linked from {page.relative_to(ROOT)}")
    print("Built-output audit passed: gift absent from public navigation and sitemap links.")
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "_site")))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/shefali/"
    try:
        for width, height in [(320, 844), (390, 844), (768, 1024), (1440, 1000)]:
            chrome(url, width, height)
            print(f"Unlisted gift passed at {width}px: direct access, balance, photos, reflection, layout.")
        for width, height in [(390, 844), (1440, 1000)]:
            chrome(url + "?animation", width, height)
            print(f"Real count-up replayed twice at {width}px.")
        chrome(url + "?animation&reduce", 390, 844)
        chrome(url + "?no-js", 390, 844)
        print("Reduced-motion and JavaScript-disabled access passed.")
        if args.screenshots:
            output = args.screenshots.resolve()
            if output.is_relative_to(ROOT):
                raise ValueError("Save verification screenshots outside the repository.")
            output.mkdir(parents=True, exist_ok=True)
            for name, width, height in [("desktop", 1440, 1000), ("mobile", 390, 844)]:
                screenshot = output / f"joy-gift-{name}.png"
                chrome(url + "?preview", width, height, screenshot)
                print(f"Preview saved: {screenshot}")
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
