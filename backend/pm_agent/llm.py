import json
import re
import time
from typing import Optional, Any

import httpx

from .config import OLLAMA_BASE_URL, OLLAMA_MODEL, price_for


class LLMResult(dict):
    """{text, json, prompt_tokens, completion_tokens, latency_ms, cost}"""


def _extract_json(text: str) -> Optional[Any]:
    # try direct parse
    try:
        return json.loads(text)
    except Exception:
        pass
    # find first {...} block
    m = re.search(r"\{.*\}", text, re.DOTALL)
    if m:
        try:
            return json.loads(m.group(0))
        except Exception:
            # naive repair: strip trailing commas
            cleaned = re.sub(r",\s*([}\]])", r"\1", m.group(0))
            try:
                return json.loads(cleaned)
            except Exception:
                return None
    return None


class LLMAdapter:
    def __init__(self, base_url: str = OLLAMA_BASE_URL, model: str = OLLAMA_MODEL):
        self.base_url = base_url.rstrip("/")
        self.model = model

    async def complete(self, system: str, user: str,
                       schema_hint: Optional[str] = None,
                       max_repairs: int = 2) -> LLMResult:
        messages = [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ]
        if schema_hint:
            messages[1]["content"] += f"\n\nReturn ONLY valid JSON matching:\n{schema_hint}"

        last_text = ""
        for attempt in range(max_repairs + 1):
            result = await self._call(messages)
            last_text = result["text"]
            if schema_hint:
                parsed = _extract_json(last_text)
                if parsed is not None:
                    result["json"] = parsed
                    return result
                # repair prompt
                messages.append({"role": "assistant", "content": last_text})
                messages.append({"role": "user",
                                 "content": "Your reply was not valid JSON. Reply again with ONLY valid JSON matching the schema."})
            else:
                return result

        return {"text": last_text, "json": None, "prompt_tokens": 0,
                "completion_tokens": 0, "latency_ms": 0, "cost": 0.0}

    async def _call(self, messages) -> LLMResult:
        start = time.time()
        async with httpx.AsyncClient(timeout=300) as client:
            r = await client.post(
                f"{self.base_url}/chat/completions",
                json={"model": self.model, "messages": messages,
                      "temperature": 0.2, "stream": False},
            )
            r.raise_for_status()
            data = r.json()

        latency = int((time.time() - start) * 1000)
        text = data["choices"][0]["message"]["content"]
        usage = data.get("usage", {})
        pt = usage.get("prompt_tokens", 0)
        ct = usage.get("completion_tokens", 0)
        p = price_for(self.model)
        cost = (pt / 1000) * p["input"] + (ct / 1000) * p["output"]

        return {"text": text, "json": None, "prompt_tokens": pt,
                "completion_tokens": ct, "latency_ms": latency, "cost": cost}