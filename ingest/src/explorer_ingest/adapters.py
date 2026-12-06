from dataclasses import dataclass
from pathlib import Path
import json
import re
import subprocess
import uuid

ROOT = Path(__file__).resolve().parents[3]
CATALOG = ROOT / "apps/web/lib/public-catalog.json"
KINDS = {"projects": "project", "environments": "environment", "studies": "study",
         "datasets": "dataset", "graphs": "graph"}
NAMESPACE = uuid.UUID("7e0e3421-73c0-5d0f-bf49-69834b7c34fd")


def git(root: Path, *args: str) -> str:
    result = subprocess.run(["git", "-C", str(root.resolve()), *args], check=True,
                            capture_output=True, text=True, encoding="utf-8", timeout=25)
    return result.stdout.strip()


@dataclass(frozen=True)
class Adapter:
    slug: str
    authority: tuple[str, ...]
    expected: tuple[str, ...]

    def discover(self, root: Path) -> dict:
        sha = git(root, "rev-parse", "HEAD")
        tracked = set(git(root, "ls-tree", "-r", "--name-only", "HEAD").splitlines())
        candidate = set(self.authority) | set(self.expected)
        candidate.update(p for p in tracked if re.search(r"^(docs/.*\.(excalidraw|png|svg)$|LICENSE.*$)",p))
        return {"project":self.slug,"sha":sha,"repo":f"https://github.com/ydnyshhh/{self.slug}",
                "files": {p: "public_documentation" if p in tracked else
                          "local_only" if (root/p).exists() else "unavailable" for p in sorted(candidate)}}

    def public_records(self, root: Path) -> list[dict]:
        inventory = self.discover(root)
        data = json.loads(CATALOG.read_text(encoding="utf-8"))
        project = next(p for p in data["projects"] if p["slug"] == self.slug)
        if project["sha"] != inventory["sha"]:
            raise ValueError(f"{self.slug}: no reviewed public adapter for revision {inventory['sha']}")
        entries = [{"kind": kind, "classification":"public_documentation","body":body}
                   for table,kind in KINDS.items() for body in data[table]
                   if body.get("project",body.get("slug")) == self.slug]
        tracked = set(git(root,"ls-tree","-r","--name-only","HEAD").splitlines())
        for entry in entries:
            source = entry["body"]["source"]["path"]
            if source not in tracked:
                raise ValueError(f"{self.slug}: reviewed record source missing at pinned revision: {source}")
        return entries


ADAPTERS = {a.slug:a for a in (
    Adapter("policy-shift",("README.md","docs/initial-workflows.md","docs/evaluation.md","docs/quality-assurance.md","docs/dashboard.md","configs/generation/initial-v1.json","configs/generation/procedural-v2.json"),
            ("LICENSE","artifacts/release-v2-dataset","artifacts/release-v2-qa","dashboard/public/data","dashboard/public/data-v2")),
    Adapter("rewardhack-gym",("README.md","LICENSE","docs/enterprise/m10-8-aggregate.json","docs/enterprise/m10-8-behavioral-report.md","docs/enterprise/enterprise-preview-v2.md","docs/enterprise/m9-2-dataset.md","src/rewardhack_gym/enterprise/review_pack/registry.py"),
            ("tests_artifacts/handoff-simulator","reviewer_only","agent_bundle")),
    Adapter("synthetic-workspace-gym",("README.md","LICENSE","docs/counterfactual-branching.md","docs/qwen35-matrix-offline-analysis.md","src/synthetic_workspace_gym/generators/registry.py","environments/tool_use/synthetic_workspace_gym/pyproject.toml"),
            ("generated","benchmarks","runs","artifacts")),
    Adapter("offsec-gym",("README.md","LICENSE","docs/architecture.md","docs/safety.md","docs/evaluation.md","docs/runtime.md","docs/implementation-status.md","docs/diagnostics/m64-confirmatory-results.md","docs/diagnostics/m65-common-bootstrap-control-results.md"),
            ("docs/diagrams/offsec-gym-architecture.excalidraw","docs/diagrams/offsec-gym-range-internals.excalidraw","artifacts","runs")),
    Adapter("agentsafety-gym",("README.md","DATASET_CARD.md","EVALUATION.md","QUALIFICATION_REPORT.md","REPRODUCTION.md",
            "docs/environment-inventory.md","contracts/v1.1/freeze.json","reports/v0.1.0-native-proof.json"),("LICENSE","NOTICE")),
)}


def identity(kind: str, body:dict) -> tuple[str,str,str]:
    return kind, body.get("project",body.get("slug")), body.get("key",body.get("id",body.get("slug")))


def record_id(kind:str, body:dict, revision:str, collection:str) -> str:
    lineage = body.get("lineage")
    scope = ("1.1", collection, revision, lineage["snapshotId"]) if lineage else ("1.0", collection, revision)
    return str(uuid.uuid5(NAMESPACE, "\n".join((*scope, *identity(kind, body)))))
