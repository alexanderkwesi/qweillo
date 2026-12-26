"""Run with the backend up: python check_endpoints.py [http://localhost:8000]"""
import json, re, sys, urllib.request
base = sys.argv[1] if len(sys.argv) > 1 else "http://qweillo-0a10ff.localhost:8100"
need = """post /auth/login,post /auth/signup,get /auth/me,patch /auth/me,post /auth/me/password,get /auth/me/billing,post /auth/forgot,post /auth/reset,get /projects,post /projects,get /projects/{},post /projects/{}/plan,get /projects/{}/forecast,post /milestones/{}/check,post /milestones/{}/advance,post /milestones/{}/approve""".split(",")
spec = json.load(urllib.request.urlopen(base + "/openapi.json", timeout=10))
have = {f"{m} {re.sub(r'{[^}]*}', '{}', p).rstrip('/')}" for p, ops in spec["paths"].items() for m in ops}
for n in need:
    print("OK     " if n in have else "MISSING", n)
print("Check by hand: websocket /ws/milestones/{id} (not listed in OpenAPI)")
