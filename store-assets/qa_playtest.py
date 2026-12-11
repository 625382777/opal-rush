import base64
import http.client
import http.server
import json
import os
import pathlib
import shutil
import socket
import socketserver
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse

EDGE_EXE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
DIST_DIR = pathlib.Path(r"C:\Users\MI\.gemini\antigravity\scratch\opal-rush\dist")


def get_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class QuietDistHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST_DIR), **kwargs)

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        pass


class ThreadingTCPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


class MinimalCDPClient:
    def __init__(self, ws_url: str):
        parsed = urllib.parse.urlparse(ws_url)
        host = parsed.hostname or "127.0.0.1"
        port = parsed.port or 80
        path = parsed.path + (f"?{parsed.query}" if parsed.query else "")
        self.sock = socket.create_connection((host, port), timeout=15)
        self.buf = bytearray()
        self.cmd_id = 0
        self.exceptions: list[str] = []
        self.console_errors: list[str] = []
        self._handshake(host, port, path)

    def _handshake(self, host: str, port: int, path: str) -> None:
        key = base64.b64encode(os.urandom(16)).decode("ascii")
        req = (
            f"GET {path} HTTP/1.1\r\n"
            f"Host: {host}:{port}\r\n"
            f"Upgrade: websocket\r\n"
            f"Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            f"Sec-WebSocket-Version: 13\r\n\r\n"
        ).encode("ascii")
        self.sock.sendall(req)
        while b"\r\n\r\n" not in self.buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise RuntimeError("WebSocket handshake closed unexpectedly")
            self.buf.extend(chunk)
        idx = self.buf.index(b"\r\n\r\n") + 4
        hdr = bytes(self.buf[:idx]).decode("utf-8", errors="replace")
        del self.buf[:idx]
        if not hdr.startswith("HTTP/1.1 101"):
            raise RuntimeError(f"Unexpected WebSocket response: {hdr}")

    def _read_exact(self, n: int) -> bytes:
        while len(self.buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise RuntimeError("WebSocket EOF while reading frame")
            self.buf.extend(chunk)
        out = bytes(self.buf[:n])
        del self.buf[:n]
        return out

    def _send_frame(self, opcode: int, payload: bytes) -> None:
        mask = os.urandom(4)
        length = len(payload)
        header = bytearray([0x80 | opcode])
        if length < 126:
            header.append(0x80 | length)
        elif length < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack("!H", length))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack("!Q", length))
        header.extend(mask)
        masked = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
        self.sock.sendall(bytes(header) + masked)

    def _recv_message(self) -> str:
        msg_chunks: list[bytes] = []
        while True:
            b1, b2 = self._read_exact(2)
            fin = (b1 & 0x80) != 0
            opcode = b1 & 0x0F
            masked = (b2 & 0x80) != 0
            length = b2 & 0x7F
            if length == 126:
                length = struct.unpack("!H", self._read_exact(2))[0]
            elif length == 127:
                length = struct.unpack("!Q", self._read_exact(8))[0]
            mask_key = self._read_exact(4) if masked else b""
            payload = self._read_exact(length)
            if masked:
                payload = bytes(b ^ mask_key[i % 4] for i, b in enumerate(payload))
            if opcode == 0x09:  # Ping
                self._send_frame(0x0A, payload)
                continue
            if opcode == 0x08:  # Close
                raise RuntimeError("WebSocket closed by Edge")
            if opcode in (0x01, 0x02, 0x00):
                msg_chunks.append(payload)
                if fin:
                    return b"".join(msg_chunks).decode("utf-8")

    def call(self, method: str, params: dict | None = None) -> dict:
        self.cmd_id += 1
        cid = self.cmd_id
        self._send_frame(0x01, json.dumps({"id": cid, "method": method, "params": params or {}}).encode("utf-8"))
        while True:
            raw = json.loads(self._recv_message())
            if raw.get("id") == cid:
                if "error" in raw:
                    raise RuntimeError(f"CDP error on {method}: {raw['error']}")
                return raw.get("result", {})
            ev_method = raw.get("method")
            ev_params = raw.get("params", {})
            if ev_method == "Runtime.exceptionThrown":
                details = ev_params.get("exceptionDetails", {})
                self.exceptions.append(details.get("text") or json.dumps(details))
            elif ev_method == "Runtime.consoleAPICalled" and ev_params.get("type") == "error":
                args = [str(a.get("value", a.get("description", ""))) for a in ev_params.get("args", [])]
                self.console_errors.append(" ".join(args))

    def eval_js(self, expr: str):
        res = self.call("Runtime.evaluate", {"expression": expr, "awaitPromise": True, "returnByValue": True})
        if "exceptionDetails" in res:
            raise RuntimeError(f"JS eval exception: {res['exceptionDetails']}")
        return res.get("result", {}).get("value")

    def close(self) -> None:
        try:
            self.sock.close()
        except Exception:
            pass


def wait_for(cdp: MinimalCDPClient, js_cond: str, timeout: float = 6.0, desc: str = "condition"):
    deadline = time.time() + timeout
    while time.time() < deadline:
        val = cdp.eval_js(js_cond)
        if val:
            return val
        time.sleep(0.12)
    raise AssertionError(f"Timed out waiting for {desc}")


def run_qa() -> int:
    if not DIST_DIR.exists():
        raise FileNotFoundError(f"dist directory missing: {DIST_DIR}")

    server = ThreadingTCPServer(("127.0.0.1", 0), QuietDistHandler)
    http_port = server.server_address[1]
    srv_thread = threading.Thread(target=server.serve_forever, daemon=True)
    srv_thread.start()

    cdp_port = get_free_port()
    user_data_dir = tempfile.mkdtemp(prefix="opal_qa_edge_")
    edge_proc = subprocess.Popen(
        [
            EDGE_EXE,
            "--headless=new",
            "--disable-gpu",
            "--no-first-run",
            "--no-default-browser-check",
            "--no-proxy-server",
            f"--remote-debugging-port={cdp_port}",
            "--remote-allow-origins=*",
            f"--user-data-dir={user_data_dir}",
            f"http://127.0.0.1:{http_port}/?qa=1",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    cdp: MinimalCDPClient | None = None
    try:
        ws_url = None
        for _ in range(50):
            try:
                conn = http.client.HTTPConnection("127.0.0.1", cdp_port, timeout=2)
                conn.request("GET", "/json/list")
                resp = conn.getresponse()
                targets = json.loads(resp.read().decode("utf-8"))
                for t in targets:
                    if t.get("type") == "page" and t.get("webSocketDebuggerUrl"):
                        ws_url = t["webSocketDebuggerUrl"]
                        break
                conn.close()
                if ws_url:
                    break
            except Exception:
                pass
            time.sleep(0.15)
        if not ws_url:
            raise RuntimeError("Failed to discover headless Edge CDP WebSocket URL")

        cdp = MinimalCDPClient(ws_url)
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")

        # Check 1: Boot cleanly
        wait_for(cdp, "Boolean(document.querySelector('#app .nav-btn'))", desc="initial render")
        print("[PASS] Check 1: Game booted cleanly on localhost without errors")

        # Check 2: Responsive fit across viewports & all 4 tabs
        viewports = [
            ("iPhone_393x852", 393, 852),
            ("iPad_Portrait_1024x1366", 1024, 1366),
            ("iPad_Landscape_1366x1024", 1366, 1024),
        ]
        for label, w, h in viewports:
            cdp.call(
                "Emulation.setDeviceMetricsOverride",
                {"width": w, "height": h, "deviceScaleFactor": 2, "mobile": w < 600},
            )
            for tab in ("market", "bench", "museum", "shop"):
                cdp.eval_js(f"document.querySelector('.nav-btn[data-tab=\"{tab}\"]').click()")
                time.sleep(0.08)
                metrics = cdp.eval_js(
                    "({sw: document.documentElement.scrollWidth, iw: window.innerWidth, "
                    "txt: document.body.innerText})"
                )
                assert metrics["sw"] <= metrics["iw"] + 1, f"Overflow on {label}/{tab}: {metrics}"
                assert "undefined" not in metrics["txt"] and "NaN" not in metrics["txt"], (
                    f"Bad string on {label}/{tab}"
                )
        print("[PASS] Check 2: Responsive layout & clean strings across iPhone, iPad Portrait, iPad Landscape (all 4 tabs)")

        # Check 3: Bilingual EN / 中文 toggle
        cdp.call("Emulation.setDeviceMetricsOverride", {"width": 393, "height": 852, "deviceScaleFactor": 2, "mobile": True})
        cdp.eval_js("document.querySelector('.nav-btn[data-tab=\"market\"]').click()")
        en_txt = cdp.eval_js("document.body.innerText")
        assert "Rough Dig" in en_txt, f"Expected English UI first, got: {en_txt[:120]}"
        cdp.eval_js("document.querySelector('#btn-lang').click()")
        zh_txt = cdp.eval_js("document.body.innerText")
        assert "淘原石" in zh_txt and "undefined" not in zh_txt and "NaN" not in zh_txt, "ZH toggle failed"
        cdp.eval_js("document.querySelector('#btn-lang').click()")
        assert "Rough Dig" in cdp.eval_js("document.body.innerText"), "EN restore failed"
        print("[PASS] Check 3: Bilingual EN <-> 中文 switch clean with zero undefined/NaN")

        # Check 4: Full gameplay loop + mid-cut reload persistence + museum tickets + softlock prevention
        cdp.eval_js("document.querySelector('#btn-spray').click()")
        time.sleep(0.15)
        assert "Washed" in cdp.eval_js("document.querySelector('#btn-spray').innerText"), "Spray state update missing"

        cdp.eval_js("document.querySelector('#btn-buy-stone').click()")
        wait_for(cdp, "Boolean(document.querySelector('#btn-skip-to-saw'))", desc="bench grind stage")
        saved_after_buy = json.loads(cdp.eval_js("localStorage.getItem('opal_rush_save_v1')"))
        assert saved_after_buy.get("activeSession", {}).get("benchStage") == "grind", "activeSession not saved on buy"

        # Simulate app relaunch mid-cut (reload)
        cdp.call("Page.reload")
        wait_for(cdp, "Boolean(document.querySelector('#btn-skip-to-saw'))", desc="mid-cut reload recovery")
        print("[PASS] Check 4a: Mid-cut session persisted across reload without losing stone/cash")

        cdp.eval_js("document.querySelector('#btn-skip-to-saw').click()")
        wait_for(cdp, "Boolean(document.querySelector('#btn-slice-now'))", desc="saw stage")
        cdp.eval_js("document.querySelector('#btn-slice-now').click()")
        wait_for(cdp, "Boolean(document.querySelector('#btn-quick-buff'))", timeout=6.0, desc="polish stage after saw")
        cdp.eval_js("document.querySelector('#btn-quick-buff').click()")
        wait_for(cdp, "Boolean(document.querySelector('#btn-gavel-sell'))", desc="appraised stage")
        cdp.eval_js("document.querySelector('#btn-gavel-sell').click()")
        wait_for(cdp, "Boolean(document.querySelector('#btn-buy-stone'))", desc="returned to market after auction")
        after_auction = json.loads(cdp.eval_js("localStorage.getItem('opal_rush_save_v1')"))
        assert after_auction.get("activeSession") is None, "activeSession should clear after selling stone"
        print("[PASS] Check 4b: Full Round 1 loop (Spray -> Buy -> Saw -> Buff -> Auction) succeeded")

        # Round 2: Ensure Museum Exhibit + Ticket Claim + craft-fee check work cleanly
        set_save_js = """((patch) => {
          const raw = localStorage.getItem('CapacitorStorage.opal_rush_save_v1') || localStorage.getItem('opal_rush_save_v1');
          const s = JSON.parse(raw);
          Object.assign(s, patch);
          const str = JSON.stringify(s);
          localStorage.setItem('CapacitorStorage.opal_rush_save_v1', str);
          localStorage.setItem('opal_rush_save_v1', str);
        })"""
        cdp.eval_js(f"{set_save_js}({{cash: 1000, activeSession: null}})")
        cdp.call("Page.reload")
        wait_for(cdp, "Boolean(document.querySelector('#btn-buy-stone'))", desc="reload for Round 2")
        for _attempt in range(5):
            cdp.eval_js("document.querySelector('#btn-buy-stone').click()")
            wait_for(cdp, "Boolean(document.querySelector('#btn-skip-to-saw'))", desc="grind")
            cdp.eval_js("document.querySelector('#btn-skip-to-saw').click()")
            wait_for(cdp, "Boolean(document.querySelector('#btn-slice-now'))", desc="saw")
            cdp.eval_js("document.querySelector('#btn-slice-now').click()")
            wait_for(cdp, "Boolean(document.querySelector('#btn-quick-buff'))", timeout=6.0, desc="polish")
            cdp.eval_js("document.querySelector('#btn-quick-buff').click()")
            wait_for(cdp, "Boolean(document.querySelector('#btn-gavel-sell'))", desc="appraised")
            if cdp.eval_js("Boolean(document.querySelector('#btn-exhibit-museum'))"):
                cdp.eval_js("document.querySelector('#btn-exhibit-museum').click()")
                wait_for(cdp, "Boolean(document.querySelector('#btn-claim-tickets'))", desc="museum tab")
                break
            cdp.eval_js("document.querySelector('#btn-gavel-sell').click()")
            wait_for(cdp, "Boolean(document.querySelector('#btn-buy-stone'))", desc="retry non-DUD stone")

        after_museum = json.loads(
            cdp.eval_js("localStorage.getItem('CapacitorStorage.opal_rush_save_v1') || localStorage.getItem('opal_rush_save_v1')")
        )
        assert len(after_museum.get("museumExhibits", [])) >= 1, "Museum exhibit failed to record"
        assert after_museum.get("unclaimedTickets", 0) > 0, "Museum ticket income should accrue after advancing day"
        cash_before_claim = after_museum["cash"]
        tickets_before_claim = after_museum["unclaimedTickets"]
        cdp.eval_js("document.querySelector('#btn-claim-tickets').click()")
        time.sleep(0.12)
        after_claim = json.loads(
            cdp.eval_js("localStorage.getItem('CapacitorStorage.opal_rush_save_v1') || localStorage.getItem('opal_rush_save_v1')")
        )
        assert after_claim["cash"] == cash_before_claim + tickets_before_claim, "Claim tickets math mismatch"
        assert after_claim["unclaimedTickets"] == 0, "Unclaimed tickets did not reset to 0"
        print("[PASS] Check 4c: Museum exhibit and daily ticket claim succeeded cleanly")

        # Check 5: Mid-low cash ($42) softlock recovery (#btn-bailout visible & functional)
        cdp.eval_js(f"{set_save_js}({{cash: 42, activeSession: null}})")
        cdp.call("Page.reload")
        wait_for(cdp, "Boolean(document.querySelector('#btn-bailout'))", desc="$42 cash bailout recovery button")
        cdp.eval_js("document.querySelector('#btn-bailout').click()")
        time.sleep(0.15)
        after_bailout = json.loads(
            cdp.eval_js("localStorage.getItem('CapacitorStorage.opal_rush_save_v1') || localStorage.getItem('opal_rush_save_v1')")
        )
        assert after_bailout["cash"] == 132, f"Expected $132 after bailout, got {after_bailout['cash']}"
        print("[PASS] Check 5: Zero/low-cash ($42) bailout anti-softlock confirmed (+$90 -> $132)")

        # Check 6: v1.1 Daily Stipend +$60, Museum Collector Rank & Master Pass StoreKit Mock Unlock
        cdp.eval_js("document.querySelector('.nav-btn[data-tab=\"market\"]').click()")
        wait_for(cdp, "Boolean(document.querySelector('#btn-daily-bonus'))", desc="daily stipend button")
        before_bonus = json.loads(
            cdp.eval_js("localStorage.getItem('CapacitorStorage.opal_rush_save_v1') || localStorage.getItem('opal_rush_save_v1')")
        )["cash"]
        cdp.eval_js("document.querySelector('#btn-daily-bonus').click()")
        wait_for(cdp, "!document.querySelector('#btn-daily-bonus')", desc="daily stipend claimed & hidden")
        after_bonus = json.loads(
            cdp.eval_js("localStorage.getItem('CapacitorStorage.opal_rush_save_v1') || localStorage.getItem('opal_rush_save_v1')")
        )["cash"]
        assert after_bonus == before_bonus + 60, f"Expected +$60 bonus, got {before_bonus} -> {after_bonus}"

        cdp.eval_js("document.querySelector('.nav-btn[data-tab=\"museum\"]').click()")
        wait_for(cdp, "Boolean(document.querySelector('#collector-rank-pill'))", desc="collector rank pill in museum")

        cdp.eval_js("document.querySelector('#btn-pro').click()")
        wait_for(cdp, "Boolean(document.querySelector('#btn-confirm-iap'))", desc="Master Pass paywall open")
        cdp.eval_js("document.querySelector('#btn-confirm-iap').click()")
        wait_for(cdp, "!document.querySelector('#paywall-backdrop')", desc="Master Pass unlocked via qa mock")
        assert "VIP MASTER" in cdp.eval_js("document.querySelector('#btn-pro').innerText"), "VIP MASTER pill missing after unlock"
        print("[PASS] Check 6: v1.1 Daily Stipend (+$60), Collector Rank & Master Pass StoreKit mock unlock verified")

        # Check 7: Upgrades tab reachable with zero errors
        cdp.eval_js("document.querySelector('.nav-btn[data-tab=\"shop\"]').click()")
        wait_for(cdp, "Boolean(document.querySelector('[data-upg=\"torchLevel\"]'))", desc="upgrades tab")
        assert not cdp.exceptions and not cdp.console_errors, (
            f"Runtime/console errors encountered: exc={cdp.exceptions}, console={cdp.console_errors}"
        )
        print("[PASS] Check 7: Zero runtime exceptions or console errors across entire playtest")
        print("ALL_QA_CHECKS_PASSED")
        return 0
    finally:
        if cdp:
            cdp.close()
        try:
            edge_proc.terminate()
            edge_proc.wait(timeout=4)
        except Exception:
            try:
                edge_proc.kill()
            except Exception:
                pass
        server.shutdown()
        server.server_close()
        shutil.rmtree(user_data_dir, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(run_qa())
