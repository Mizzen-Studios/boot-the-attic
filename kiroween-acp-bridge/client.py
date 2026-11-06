"""Small native/local app-client example. Never put the token in a URL."""
import argparse
import http.client
import json
import os
from pathlib import Path
import stat
from urllib.parse import urlsplit

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--url", required=True)
parser.add_argument("--token-file", type=Path, required=True)
parser.add_argument("operation", choices=("status", "start", "session", "disconnect"))
args = parser.parse_args()
url = urlsplit(args.url)
if (url.scheme != "http" or url.hostname != "127.0.0.1" or not url.port or
        url.username or url.password or url.path not in ("", "/") or url.query or url.fragment):
    parser.error("Use the exact loopback URL printed by the bridge")
fd = os.open(args.token_file, os.O_RDONLY | os.O_NOFOLLOW)
try:
    info = os.fstat(fd)
    if not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
        parser.error("Token file must be an owner-only regular file")
    token = os.read(fd, 256).decode("ascii")
finally:
    os.close(fd)
if len(token) != 43 or not all(ch.isalnum() or ch in "-_" for ch in token):
    parser.error("Invalid local bridge token file")
connection = http.client.HTTPConnection("127.0.0.1", url.port, timeout=40)
method = "GET" if args.operation == "status" else "POST"
try:
    connection.request(method, "/v1/" + args.operation,
                       body=None if method == "GET" else b"{}",
                       headers={"Authorization": "Bearer " + token,
                                "Content-Type": "application/json"})
    response = connection.getresponse()
    print(json.dumps(json.loads(response.read()), indent=2))
    raise SystemExit(0 if response.status == 200 else 1)
finally:
    connection.close()
