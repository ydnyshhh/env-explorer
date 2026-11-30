"""Read a completed Prime evaluation into the explorer's ignored local cache."""
import argparse
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parent.parent


def request(cli, *args):
    result = subprocess.run([cli, "eval", *args, "--output", "json", "--plain"],
                            capture_output=True, timeout=90, check=False)
    if result.returncode:
        if re.search(rb"\b401\b|\b403\b|unauthori|authentication", result.stderr + result.stdout, re.I):
            raise SystemExit("Prime denied access to this evaluation. Check the active Prime account or key.")
        raise SystemExit("Prime could not read the completed evaluation. Check the CLI connection and evaluation ID.")
    return json.loads(result.stdout.decode("utf-8-sig"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("eval_id")
    parser.add_argument("--prime", default="prime")
    args = parser.parse_args()
    identity = args.eval_id
    if not re.fullmatch(r"[a-z0-9]{10,48}", identity):
        parser.error("Expected a Prime evaluation ID")
    meta = request(args.prime, "get", identity)
    if meta.get("status")!="COMPLETED" or (meta.get("eval_config") or {}).get("env_args", {}).get("split") != "validation":
        raise SystemExit("Select a completed workspace validation evaluation.")
    rows = []
    total = None
    page_size = 100
    for page in range(1, 6):
        batch = request(args.prime, "samples", identity, "--page", str(page), "--num", str(page_size))
        reported = batch["total"]
        if type(reported) is not int or not 1 <= reported <= 500 or total not in (None, reported):
            raise SystemExit("Prime reported an inconsistent or unsupported sample count.")
        total = reported
        rows.extend(batch["samples"])
        if len(rows) >= total:
            break
    if len(rows) != total or len({row["trace_id"] for row in rows}) != total:
        raise SystemExit("Prime reported missing or duplicate rollout identities.")
    for row in rows:
        for message in (row.get("prompt") or []) + (row.get("completion") or []):
            for hidden in ("reasoning", "reasoning_content", "thinking_blocks"):
                message.pop(hidden, None)
    target = ROOT / ".local" / "prime-exports" / identity
    target.mkdir(parents=True, exist_ok=True)
    for filename, value in (("metadata.json", meta), ("samples.json", {"samples": rows})):
        temporary = target / (filename + ".tmp")
        temporary.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        temporary.replace(target / filename)
    print(f"Fetched {len(rows)} recorded rollouts from Prime evaluation {identity}.")


if __name__ == "__main__":
    main()
