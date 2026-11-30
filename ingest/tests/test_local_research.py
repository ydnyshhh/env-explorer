import importlib.util
import json
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts/local-research.py"


@pytest.fixture(scope="module")
def research():
    with pytest.MonkeyPatch.context() as patch:
        patch.syspath_prepend(str(SCRIPT.parent))
        spec = importlib.util.spec_from_file_location("local_research_script", SCRIPT)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module


def test_double_encoded_prime_calls_link_to_screened_results(research):
    calls = {}
    raw = json.dumps([json.dumps({
        "id": "call-1", "name": "read_file",
        "arguments": json.dumps({"path": "data/orders.csv", "private": True}),
    }), {"id": "call-2", "name": "unmapped", "arguments": {"private": True}}])

    category, _, detail = research.prime_message({"role": "assistant", "tool_calls": raw}, 0, calls)
    assert category == "Tool call"
    assert json.loads(detail["excerpts"][0]["text"]) == {"path": "data/orders.csv"}
    assert calls["call-2"][0] == "Workspace tool"

    _, _, result = research.prime_message({
        "role": "tool", "tool_call_id": "call-1", "content": "order,units\nA,3",
    }, 1, calls)
    assert {"label": "Request message", "value": "0"} in result["fields"]
    assert result["excerpts"][0]["text"] == "order,units\nA,3"

    _, _, redacted = research.prime_message({
        "role": "tool", "tool_call_id": "call-1", "content": "password=synthetic-placeholder",
    }, 2, calls)
    assert redacted["excerpts"] == []


def test_snapshot_reader_rejects_outside_paths_and_oversize(research, tmp_path):
    root = tmp_path / "source"
    root.mkdir()
    (root / "small.txt").write_bytes(b"123")
    (tmp_path / "outside.txt").write_text("outside")
    with pytest.raises(ValueError,match="outside"):
        research.read(root,"../outside.txt")
    with pytest.raises(ValueError,match="exceeds"):
        research.read(root,"small.txt",maximum=2)


def test_local_evidence_cannot_be_prepared_by_hosted_publisher():
    from explorer_ingest.validation import parse_record
    with pytest.raises(ValueError,match="ineligible"):
        parse_record({"kind":"study","classification":"approved_reviewer","body":{"evidence":"Local evidence"}})
