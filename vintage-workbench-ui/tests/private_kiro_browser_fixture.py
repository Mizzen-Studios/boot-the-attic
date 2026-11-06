"""Test-only fake agent server. Never launches Kiro or reads any credentials."""
import json
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'kiroween-acp-bridge/tests'))
from test_private_kiro import FakeProfile,PrivateKiro,KiroServer
app=PrivateKiro(FakeProfile())
server=KiroServer(app)
server.token='t' * 43
print(json.dumps({'url':server.expected_origin,'token':server.token}),flush=True)
try:server.serve_forever()
finally:app.shutdown();server.server_close()
