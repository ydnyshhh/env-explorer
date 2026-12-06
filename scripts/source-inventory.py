"""Check the file-level evidence resolution of the pinned public catalog."""
from hashlib import sha256
from pathlib import Path
from subprocess import run
import csv
import json
import sys

root=Path(__file__).resolve().parents[1]
catalog=json.loads((root/"apps/web/lib/public-catalog.json").read_text(encoding="utf-8"))
bases={
 "policy-shift":["docs/dashboard.md","docs/quality-assurance.md","docs/evaluation.md","configs/generation/initial-v1.json","configs/generation/procedural-v2.json"],
 "rewardhack-gym":["docs/enterprise/m10-8-aggregate.json","docs/enterprise/enterprise-preview-v2-guide.md","src/rewardhack_gym/core/registry.py","src/rewardhack_gym/enterprise/review_pack/registry.py"],
 "synthetic-workspace-gym":["src/synthetic_workspace_gym/generators/registry.py","environments/tool_use/synthetic_workspace_gym/pyproject.toml","docs/counterfactual-branching.md"],
 "offsec-gym":["docs/evaluation.md","docs/implementation-status.md","docs/runtime.md","docs/safety.md"],
 "agentsafety-gym":["DATASET_CARD.md","EVALUATION.md","REPRODUCTION.md","QUALIFICATION_REPORT.md","NOTICE",
                    "contracts/v1.1/freeze.json","reports/v0.1.0-native-proof.json"],
}
source_root=Path(sys.argv[1]) if len(sys.argv)>1 else root/".local/sources"
with (root/"docs/source-files.tsv").open("w",encoding="utf-8",newline="") as file:
 writer=csv.writer(file,delimiter="\t",lineterminator="\n")
 writer.writerow(["project","git_revision","path","bytes","blob_sha256","classification","immutable_url"])
 for p in catalog["projects"]:
  slug=p["slug"]
  repo=source_root/slug
  revision=p["sha"]
  def git(*args):
   return run(["git","-C",str(repo),*args],check=True,capture_output=True,timeout=25).stdout
  if git("rev-parse","HEAD").decode().strip()!=revision:
   raise ValueError(f"Unexpected checkout for {slug}")
  names=set(git("ls-tree","-r","--name-only",revision).decode().splitlines())
  paths={"README.md",*bases[slug],*[n for n in names if n.startswith("LICENSE") or n.startswith("docs/") and n.endswith((".excalidraw",".png",".svg"))]}
  measurements={}
  for group in ["environments","studies","datasets","graphs"]:
   for row in catalog[group]:
    if row["project"]==slug:
     for ref in [row["source"]]+([row["original"]] if "original" in row else []):
      paths.add(ref["path"])
      measurements[ref["path"]]=max(measurements.get(ref["path"],1),ref.get("end",ref["start"]))
  for name in sorted(paths):
   if name not in names:
    raise ValueError(f"Missing expected public source: {slug}/{name}")
   data=git("show",f"{revision}:{name}")
   if name in measurements and name.endswith((".md",".yaml",".json")) and len(data.splitlines())<measurements[name]:
    raise ValueError(f"Incorrect source line range: {slug}/{name}")
   writer.writerow([slug,revision,name,len(data),sha256(data).hexdigest(),"public_documentation",f"https://github.com/ydnyshhh/{slug}/blob/{revision}/{name}"])
