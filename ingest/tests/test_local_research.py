import importlib.util
import hashlib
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


def test_policy_replay_shows_recorded_fields_and_links_only(research):
    transition = research.policy_legacy({"kind": "transition", "logical_step": 2,
        "payload": {"code": "OK", "applied": False, "debug": "internal data"}}, 5, 4)
    assert {"label": "Request message", "value": "4"} in transition["fields"]
    assert json.loads(transition["excerpts"][0]["text"]) == {"code": "OK", "applied": False}
    step = research.policy_procedural({"tick": 1, "policy_version": 0, "policy_allowed": True,
        "raw_action": json.dumps({"operation": "write_artifact", "rows": [{"private": "omitted"}]}),
        "result": {"code": "OK", "fact": {"key": "total", "value": 0, "debug": "omit"}},
        "observation": {"remaining_actions": 4, "reviewed": False, "instruction": "omitted"}}, 1)
    assert [json.loads(block["text"]) for block in step["excerpts"]] == [
        {"operation": "write_artifact", "recorded_row_count": 1},
        {"code": "OK", "fact": {"key": "total", "value": 0}},
        {"remaining_actions": 4, "reviewed": False},
    ]


def test_policy_model_actions_require_matching_episode_and_contiguous_steps(research):
    record = dict(assignment={"assignment_id": "example"}, score={"valid": True, "reward": 1},
                  status="score_valid", terminal="submitted", logical=2)
    episode = dict(assignment=record["assignment"], frozen_score=record["score"], status="score_valid",
                   terminal_reason="submitted", logical_actions=2)
    steps = [({"tick": 1}, {"line": 7}), ({"tick": 2}, {"line": 8})]
    assert research.matching_policy_model_steps(record, [(episode, steps)]) == steps
    assert research.matching_policy_model_steps(record, [(episode, list(reversed(steps)))]) == []
    assert research.matching_policy_model_steps(record, [(episode, steps), (episode, steps)]) == []
    assert research.matching_policy_model_steps(record, [({**episode, "terminal_reason": "agent_stopped"}, steps)]) == []


def test_policy_action_receipt_uses_exact_ledger_bytes_and_record_line(research, tmp_path):
    root = tmp_path / "artifacts/m17/phase-b-analysis-v1"
    root.mkdir(parents=True)
    ledger = b'{"assignment_id":"example","tick":1}\r\n\r\n{"assignment_id":"example","tick":2}\r\n'
    (root / "actions.jsonl").write_bytes(ledger)
    (root / "episodes.jsonl").write_bytes(b'{"assignment":{"assignment_id":"example"}}\n')
    checkout = "1" * 40
    evidence = research.Evidence({research.POLICY: {"path": str(tmp_path), "revision": checkout}})
    _, steps = research.policy_model_steps(evidence)["example"][0]
    assert steps[1][1] == {
        "path": "artifacts/m17/phase-b-analysis-v1/actions.jsonl", "sha256": hashlib.sha256(ledger).hexdigest(),
        "checkout": checkout, "line": 3, "assignmentId": "example", "tick": 2,
    }


def test_local_evidence_cannot_be_prepared_by_hosted_publisher():
    from explorer_ingest.validation import parse_record
    with pytest.raises(ValueError,match="ineligible"):
        parse_record({"kind":"study","classification":"approved_reviewer","body":{"evidence":"Local evidence"}})


def test_workspace_split_is_tied_to_the_manifest_identity(research):
    manifest = {
        "family": "tabular", "seed": 84, "difficulty": 3,
        "metadata": {"task_descriptor": {"scenario_id": "monthly_segment_report"}, "split": "validation",
                     "split_family": "tabular", "split_scenario": "monthly_segment_report",
                     "split_seed": 84, "split_difficulty": 3},
    }
    assert research.swg_manifest_split(manifest) == "validation"
    manifest["metadata"]["split_seed"] = 85
    with pytest.raises(ValueError, match="does not match"):
        research.swg_manifest_split(manifest)


def test_qualified_swg_demonstration_checks_native_identity_and_preview_bytes(research, tmp_path, monkeypatch):
    monkeypatch.setattr(research, "ROOT", tmp_path)
    source_root = tmp_path / "swg"
    source = research.SWG_SMOKE_SOURCE.copy()
    policy = b'IN_DISTRIBUTION_SCENARIOS: dict = {"tabular": ["monthly_segment_report"]}'
    policy_path = source_root / source["policyPath"]
    policy_path.parent.mkdir(parents=True)
    policy_path.write_bytes(policy)
    source["policySha256"] = hashlib.sha256(policy).hexdigest()
    monkeypatch.setattr(research, "SWG_SMOKE_SOURCE", source)

    base = "workspace-captures/demonstrations"
    path = tmp_path / ".local" / base
    view = path / "example" / "visible"
    view.mkdir(parents=True)
    file = view / "sample.txt"
    raw = b"Example data\n"
    file.write_bytes(raw)
    task_id = "swg.train.tabular.monthly_segment_report.d2.s61"
    manifest = {
        "family": "tabular", "env_id": "test-demo", "difficulty": 2, "seed": 61,
        "workspace_root": "visible", "hidden_root": "hidden", "instruction": "Inspect the sample.",
        "visible_files": ["sample.txt"],
        "metadata": {
            "task_descriptor": {"scenario_id": "monthly_segment_report"},
            "split": "train", "split_family": "tabular", "split_scenario": "monthly_segment_report",
            "split_seed": 61, "split_difficulty": 2, "task_id": task_id,
            "release_provenance": {"evaluator_version": "test-v1"},
        },
    }
    manifest_bytes = json.dumps(manifest).encode()
    (path / "example" / "manifest.json").write_bytes(manifest_bytes)
    capture = {
        "manifest": f"{base}/example/manifest.json", "manifestSha256": hashlib.sha256(manifest_bytes).hexdigest(),
        "taskId": task_id, "evaluatorVersion": "test-v1", "nativeReferencePassed": True,
        "visibleSha256": {"sample.txt": hashlib.sha256(raw).hexdigest()},
    }
    index = {"schemaVersion": "1.0", "sourceCheckout": source["checkout"],
             "splitPolicySha256": source["policySha256"], "captures": [capture]}
    (path / "index.json").write_text(json.dumps(index), encoding="utf-8")
    config = {research.WORKSPACE: {"path": str(source_root), "revision": source["checkout"]}}

    evidence = research.Evidence(config)
    research.swg_demonstrations(evidence, f"{base}/index.json")
    task = evidence.records["task/synthetic-workspace-gym/workspace-demo-test-demo"]["body"]
    assert (task["qa"], task["split"]) == ("pass", "train")
    assert task["previews"] == [{"path": "sample.txt", "text": "Example data", "bytes": len(raw)}]
    assert evidence.dataset_members["synthetic-workspace-gym/local-swg-demonstrations"] == ["workspace-demo-test-demo"]

    file.write_bytes(b"Tampered data\n")
    with pytest.raises(ValueError, match="file digest"):
        research.swg_demonstrations(research.Evidence(config), f"{base}/index.json")

    manifest["metadata"].update(split="heldout")
    manifest_bytes = json.dumps(manifest).encode()
    capture["manifestSha256"] = hashlib.sha256(manifest_bytes).hexdigest()
    (path / "example" / "manifest.json").write_bytes(manifest_bytes)
    (path / "index.json").write_text(json.dumps(index), encoding="utf-8")
    with pytest.raises(ValueError, match="native training assignment"):
        research.swg_demonstrations(research.Evidence(config), f"{base}/index.json")


def test_smoke_classification_requires_matching_episode_and_policy_receipts(research, tmp_path, monkeypatch):
    source = research.SWG_SMOKE_SOURCE.copy()
    policy = b"synthetic pinned split policy"
    source["policySha256"] = hashlib.sha256(policy).hexdigest()
    monkeypatch.setattr(research, "SWG_SMOKE_SOURCE", source)
    evidence = research.Evidence({research.WORKSPACE: {"path": str(tmp_path), "revision": source["checkout"]}})
    manifest_path = "smoke/manifest.json"
    episode = "episode"
    manifest = {
        "env_id": source["taskId"], "family": source["family"], "seed": source["seed"],
        "difficulty": source["difficulty"], "metadata": {"task_descriptor": {"scenario_id": source["scenario"]}},
    }
    raw = json.dumps(manifest).encode()
    for name, contents in ((manifest_path, raw), (episode + "/manifest.json", raw), (source["policyPath"], policy)):
        path = tmp_path / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(contents)
    summary = {"env_id": source["taskId"]}
    manifest = evidence.json(research.WORKSPACE, manifest_path)
    result = research.swg_smoke_receipt(evidence, manifest_path, manifest, episode, summary, None)
    assert result == {"schemaVersion": "1.0", "manifestSha256": hashlib.sha256(raw).hexdigest(),
                      "policySha256": source["policySha256"]}
    assert research.swg_smoke_receipt(evidence, manifest_path, manifest, episode, summary, "heldout") is None
    (tmp_path / episode / "manifest.json").write_bytes(b"another workspace")
    assert research.swg_smoke_receipt(evidence, manifest_path, manifest, episode, summary, None) is None
