"""Run once per mode: python paypal_setup.py PRO_PRICE ENTERPRISE_PRICE   (NGN per month)"""
import re
import sys
from pathlib import Path

from dotenv import load_dotenv
load_dotenv()
from pm_agent.paypal import call, LIVE  # noqa: E402

pro, enterprise = sys.argv[1], sys.argv[2]
product = call("POST", "/v1/catalogs/products", {"name": "Qweillo", "type": "SERVICE"})
print(f"# {'LIVE' if LIVE else 'SANDBOX'} plans: add these lines to .env")
ids = {}
for tier, price in [("PRO", pro), ("ENTERPRISE", enterprise)]:
    plan = call("POST", "/v1/billing/plans", {
        "product_id": product["id"], "name": f"Qweillo {tier.title()}",
        "billing_cycles": [{
            "frequency": {"interval_unit": "MONTH", "interval_count": 1},
            "tenure_type": "REGULAR", "sequence": 1, "total_cycles": 0,
            "pricing_scheme": {"fixed_price": {"value": price, "currency_code": "NGN"}}}],
        "payment_preferences": {"auto_bill_outstanding": True,
                                "payment_failure_threshold": 2}})
    print(f"PAYPAL_PLAN_{tier}={plan['id']}")
    ids[tier] = plan["id"]

# save them so the app picks them up on next start
env = Path(__file__).parent / ".env"
text = env.read_text(encoding="utf-8") if env.exists() else ""
for tier, pid in ids.items():
    line = f"PAYPAL_PLAN_{tier}={pid}"
    pat = re.compile(rf"^PAYPAL_PLAN_{tier}=.*$", re.M)
    text = pat.sub(line, text) if pat.search(text) else text.rstrip("\n") + "\n" + line + "\n"
env.write_text(text, encoding="utf-8")
print(f"Saved to {env}. Restart the backend.")
