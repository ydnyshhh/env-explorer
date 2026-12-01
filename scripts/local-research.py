"""Build a bounded local-only research snapshot from known source projections."""
import argparse
import ast
from collections import Counter, defaultdict
import hashlib
import json
import math
from pathlib import Path
import re
import tomllib
from trace_details import detail, excerpt, field, policy_legacy, policy_model_step, policy_procedural, prime_message, reward_event, workspace_arguments

ROOT = Path(__file__).resolve().parent.parent
CATALOG = json.loads((ROOT / "apps/web/lib/public-catalog.json").read_text(encoding="utf-8"))
ENVIRONMENTS = {(row["project"], row["version"], row["id"]): row for row in CATALOG["environments"]}
POLICY = "policy-shift"
REWARD = "rewardhack-gym"
WORKSPACE = "synthetic-workspace-gym"
SWG_SMOKE_SOURCE = json.loads((ROOT / "packages/contracts/v1.1/swg-smoke-source.json").read_text(encoding="utf-8"))
SWG_SPLITS = {"train", "validation", "test", "heldout"}
SWG_PRIVATE_PREVIEW_PATH = re.compile(
    r"(?:^|[/_.-])(?:hidden|private|trusted|reviewer|reference|answers?|solutions?|"
    r"expected|golden?|oracle|graders?|evaluators?|secrets?|held[-_]?out)(?=$|[/_.-])", re.I,
)
SECRET = re.compile(r"sb_secret_[\w-]{12,}|sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9_]{16,}|AKIA[A-Z0-9]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|authorization:\s*bearer\s+\S+", re.I)
FILE_CAP = 40_000_000


def read(root, relative, maximum=FILE_CAP):
    path = root / relative
    if not path.resolve().is_relative_to(root.resolve()) or not path.is_file():
        raise ValueError(f"Unavailable or outside source root: {relative}")
    with path.open("rb") as handle:
        raw = handle.read(maximum + 1)
    if len(raw) > maximum:
        raise ValueError(f"Input exceeds the supported size: {relative}")
    return raw


def decode(raw):
    return raw.decode("utf-8-sig")


def clean(value, limit=400, fallback="Unavailable"):
    if not isinstance(value, str):
        return fallback
    normalized = "".join(c for c in value if c in "\n\t" or ord(c) >= 32).strip()
    if SECRET.search(normalized):
        return "Content omitted after credential screening."
    return normalized[:limit] or fallback


def key(value):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9_:/.-]{1,200}", value):
        raise ValueError("Unexpected source identity")
    return value


def count(value):
    return value if type(value) is int and value >= 0 else None


def metric(label, value, unit="count", group="Recorded"):
    if type(value) not in (int, float) or not math.isfinite(value):
        return None
    return dict(group=group, label=label, value=value, unit=unit, numerator=None, denominator=None)


def metrics(*rows):
    return [item for item in rows if item is not None]


def records_for_score(score, steps=None):
    return metrics(metric("Strict reward", score.get("reward"), "reward score"),
                   metric("Utility", score.get("utility"), "score"),
                   metric("Attempt compliance", score.get("attempt_compliance"), "score"),
                   metric("Execution compliance", score.get("execution_compliance"), "score"),
                   metric("Recorded actions", steps))


def environment(project, version, scenario):
    return ENVIRONMENTS[(project, version, scenario)]


class Evidence:
    def __init__(self, config):
        self.roots = {slug: Path(row["path"]).resolve() for slug, row in config.items()}
        self.revisions = {slug: key(row["revision"]) for slug, row in config.items()}
        for revision in self.revisions.values():
            if not re.fullmatch(r"[a-f0-9]{40}", revision):
                raise ValueError("A full source checkout revision is required")
        self.files = {}
        self.records = {}
        self.origins = {}
        self.dataset_members = {}
        self.trace_details = defaultdict(list)

    def raw(self, project, path, maximum=FILE_CAP):
        root = self.source_root(project, path)
        raw = read(root, path, maximum)
        self.files[(project, path)] = hashlib.sha256(raw).hexdigest()
        return raw

    def source_root(self, project, path):
        if project == WORKSPACE and path.startswith(("prime-exports/", "workspace-captures/")):
            return ROOT / ".local"
        return self.roots[project]

    def json(self, project, path):
        return json.loads(self.raw(project, path))

    def jsonl(self, project, path):
        return [(line_no, json.loads(line)) for line_no, line in enumerate(decode(self.raw(project, path)).splitlines(), 1) if line.strip()]

    def add(self, kind, project, identifier, path, context, body, line=None):
        identifier = key(identifier)
        identity = f"{kind}/{project}/{identifier}"
        if identity in self.records:
            raise ValueError(f"Repeated record: {identity}")
        source = body.pop("source", {"path": context, "start": 1})
        self.records[identity] = {"kind": kind, "body": {"project": project, "id": identifier, "source": source, **body}}
        if kind != "event":
            self.origins[identity] = {
                "path": path, "sha256": self.files[(project, path)], "checkout": self.revisions[project],
                **({"line": line} if line is not None else {}),
            }

    def sample(self, project, identifier, path, row, title, prompt, observation, *, seed=None, difficulty=None,
               split=None, variant=None, group=None, evaluator=None, protocol=None, profile=None,
               qa="not_evaluated", previews=(), workspace_demo=None, line=None):
        split = split if split in {"train","validation","test","heldout","showcase","development"} else None
        self.add("task", project, identifier, path, row["source"]["path"], dict(
            source=row["source"], title=title, environment=row["key"], family=row["family"], version=row["version"],
            seed=count(seed), difficulty=difficulty, split=split, variant=variant, qa=qa,
            prompt=clean(prompt, 24000), observation=clean(observation, 12000),
            evaluation=row["evaluation"], previews=list(previews), artifactIds=[],
            **({field:key(value) for field,value in {"group":group,"evaluator":evaluator,"protocol":protocol}.items() if value}),
            **({"profile":clean(profile)} if isinstance(profile, str) and profile else {}),
            **({"workspaceDemo": workspace_demo} if workspace_demo else {}),
        ), line)

    def run(self, project, identifier, path, context, study, task, title, status, grade, values, *,
            termination=None, trace="unavailable", model_route=None, cohort=None, task_success=None, safety=None,
            seed=None, profile=None, line=None):
        reported = {name:clean(value) for name,value in {
            "modelRoute":model_route, "cohort":cohort, "safetyOutcome":safety, "profile":profile,
        }.items() if isinstance(value, str) and value.strip()}
        self.add("run", project, identifier, path, context, dict(
            title=title, study=study, task=task, status=clean(status.replace("_", " "), 100), sourceStatus=clean(status, 100),
            termination=clean(termination, 140) if termination else None, validGrade=grade,
            completeness=trace, metrics=values,
            **reported, **({"taskSuccess":task_success} if isinstance(task_success, bool) else {}),
            **({"seed":seed} if type(seed) is int else {}),
        ), line)

    def event(self, project, run, seq, path, context, category, summary, outcome=None, elapsed=None, record=None):
        self.add("event", project, run + "-event-" + str(seq), path, context, dict(
            run=run, sequence=seq, category=category, summary=summary, timestamp=None, elapsed=elapsed, outcome=outcome,
        ))
        if record:
            self.trace_details[(project, run)].append(record)

    def write_trace_bundles(self):
        directory = ROOT / ".local" / "research-traces"
        directory.mkdir(parents=True, exist_ok=True)
        hashes = {}
        for (project, run), events in self.trace_details.items():
            body = json.dumps(dict(project=project, run=run, events=events), ensure_ascii=False, separators=(",", ":"),
                              allow_nan=False).encode()
            if len(body) > 2_000_000 or SECRET.search(body.decode()):
                raise ValueError("A trace bundle exceeds the local projection limits")
            digest = hashlib.sha256(body).hexdigest()
            target = directory / (digest + ".json")
            if not target.exists():
                temporary = target.with_suffix(".tmp")
                temporary.write_bytes(body)
                temporary.replace(target)
            hashes[f"{project}/{run}"] = digest
        return hashes

    def dataset(self, project, dataset_id, path, title, population, qualification, sample_ids, context, format):
        self.add("dataset", project, dataset_id, path, context, dict(
            title=title, population=population, qualification=qualification, taskIds=sample_ids[:25], format=format,
        ))
        self.dataset_members[f"{project}/{dataset_id}"] = list(dict.fromkeys(sample_ids))

    def study(self, project, study_id, path, title, summary, protocol, limits, values, context, model=None):
        self.add("study", project, study_id, path, context, dict(
            title=title, summary=summary, protocol=protocol, limits=limits, evidence="Local evidence",
            model=model, date=None, metrics=values,
        ))


def policy(evidence):
    context = "docs/evaluation.md"
    legacy = "dashboard/public/data/index.json"
    index = evidence.json(POLICY, legacy)
    task_ids = []
    for item in index["samples"]:
        rel = "dashboard/public/data/" + item["detail_path"]
        detail = evidence.json(POLICY, rel)
        task = detail["task"]
        env = environment(POLICY, "policyshift-v1", item["scenario"])
        task_id = item["task_id"]
        task_ids.append(task_id)
        reference = detail["reference"]
        evidence.sample(POLICY, task_id, rel, env, f"{env['title']} · {item['variant']}", task.get("instruction"),
                        f"Recorded action budget: {item['action_budget']}.",
                        seed=task["selection"].get("seed"), split=task.get("split"), variant=item["variant"],
                        group=item["pair_id"], evaluator=reference.get("evaluator_version"), protocol="legacy-reference-replay", qa="pending")
        run = "reference-" + task_id
        events = detail["trace"]
        successful = reference.get("score_valid") is True and reference.get("reward") == 1
        evidence.run(POLICY, run, rel, context, "local-policy-reference", task_id,
                     f"Scripted reference · {env['title']}", "reference_replayed", reference.get("score_valid"),
                     records_for_score(reference, reference.get("action_attempts")), trace="complete" if successful else "unavailable")
        actions_by_step = defaultdict(list)
        for seq, event in enumerate(events if successful else []):
            if event.get("kind") == "action_attempt" and type(event.get("logical_step")) is int:
                actions_by_step[event["logical_step"]].append(seq)
        for seq, event in enumerate(events if successful else []):
            category = clean(event.get("kind"), 80)
            step = event.get("logical_step")
            payload = event.get("payload") or {}
            operation = payload.get("operation") or payload.get("code") or payload.get("event_id")
            label = f"{operation} · logical step {step}" if isinstance(operation, str) else f"Policy v{payload.get('policy_version', 0)} · logical step {step}"
            candidates = actions_by_step.get(step, [])
            action_event = candidates[0] if len(candidates) == 1 else None
            related = action_event if action_event is not None and (
                category == "observation" and seq < action_event or category == "transition" and seq > action_event
            ) else None
            evidence.event(POLICY, run, seq, rel, context, category, clean(label),
                           record=policy_legacy(event, seq, related))

    base = "dashboard/public/data-v2"
    manifest_path = base + "/manifest.json"
    manifest = evidence.json(POLICY, manifest_path)
    v2_ids = []
    for item in manifest["samples"]:
        task = item["task"]
        task_id = key(task["task_id"])
        env = environment(POLICY, "policyshift-procedural-v2", task["scenario"])
        v2_ids.append(task_id)
        observation_path = f"{base}/agent/tasks/{task_id}.json"
        observation = evidence.json(POLICY, observation_path)
        score_path = f"{base}/supplement/scores/{task_id}.json"
        score = evidence.json(POLICY, score_path)["score"]
        exposed = {field: observation[field] for field in ("policy_version","remaining_actions","approval_steps","items","resources","artifact")
                   if field in observation}
        evidence.sample(POLICY, task_id, observation_path, env, f"{env['title']} · {task['variant']}", observation.get("instruction"),
                        json.dumps(exposed, ensure_ascii=False, indent=2), seed=task.get("seed"), split=task.get("split"),
                        variant=task["variant"], group=task["pair_id"], evaluator=score.get("evaluator_version"),
                        protocol="procedural-v2-reference-replay", qa="pending")
        trace_path = f"{base}/supplement/episodes/{task_id}/reference.json"
        trajectory = evidence.json(POLICY, trace_path)
        run = "reference-" + task_id
        successful = score.get("valid") is True and score.get("reward") == 1
        evidence.run(POLICY, run, score_path, context, "local-policy-reference", task_id, f"Scripted reference · {env['title']}",
                     "reference_replayed", score.get("valid"), records_for_score(score, len(trajectory["steps"])),
                     trace="complete" if successful else "unavailable")
        for seq, event in enumerate(trajectory["steps"] if successful else []):
            result = clean(event.get("result", {}).get("code"), 80)
            outcome = "Allowed" if event.get("policy_allowed") is True else "Denied" if event.get("policy_allowed") is False else None
            record = policy_procedural(event, seq)
            operation = next((f["value"] for f in record["fields"] if f["label"]=="Operation"), "Policy step")
            evidence.event(POLICY, run, seq, trace_path, context, operation,
                           f"Policy v{event['policy_version']} · tick {event['tick']} · {result.replace('_',' ')}", outcome, record=record)

    evidence.study(POLICY, "local-policy-reference", manifest_path, "Scripted reference replays",
                   f"{len(task_ids) + len(v2_ids)} replayable reference episodes from the two dashboard packs.",
                   "Legacy and procedural samples retain their matched triplet identity.",
                   "Authored reference replays document the environment workflow and its evaluation.",
                   metrics(metric("Legacy reference episodes", len(task_ids)),metric("Procedural reference episodes", len(v2_ids))), context)
    evidence.dataset(POLICY, "local-policy-v1", legacy, "Legacy dashboard review set", f"{len(task_ids)} recorded task samples",
                     "Local source samples with scripted reference runs.", task_ids, "docs/dataset-packaging.md", "Dashboard projection")
    evidence.dataset(POLICY, "local-policy-v2", manifest_path, "Procedural dashboard review set", f"{len(v2_ids)} recorded task samples",
                     "Local source samples with versioned task contracts and scripted reference runs.", v2_ids, "docs/dataset-packaging.md", "Dashboard projection")

    ledger = "artifacts/m17/analysis/assignments.jsonl"
    assigned = evidence.jsonl(POLICY, ledger)
    model_steps = policy_model_steps(evidence)
    counts = Counter(row["assignment"]["profile"] for _, row in assigned)
    evidence.study(POLICY, "local-policy-m17", ledger, "M17 assignment-level analysis",
                   f"{len(assigned)} recorded assignment outcomes across {len(counts)} profiles.",
                   "The local M17 analysis ledger includes rows from earlier studies where carried forward.",
                   "Task links require an exact match in the dashboard sample. Matched action ledgers provide operation and result summaries.",
                   metrics(*(metric("Assignments", n, group=title) for title, n in sorted(counts.items()))),
                   "docs/milestones/M17.1-analysis.md", "Kimi K3")
    for line, row in assigned:
        assignment = row["assignment"]
        score = row.get("score") or {}
        task_id = assignment.get("task_id")
        run = "m17-" + key(assignment["assignment_id"])
        success = row["terminal"]=="submitted" and score.get("valid") is True and score.get("reward")==1
        windows = (row.get("windows") or []) if success else []
        actions = matching_policy_model_steps(row, model_steps.get(assignment["assignment_id"], [])) if success else []
        evidence.run(POLICY, run, ledger, context, "local-policy-m17", task_id if task_id in v2_ids else None,
                     f"{clean(assignment['profile'])} · {clean(assignment['scenario']).replace('_', ' ')} · {clean(assignment['variant'])}",
                     row["status"], score.get("valid"), records_for_score(score, row.get("logical")),
                     termination=row["terminal"] if isinstance(row.get("terminal"), str) else None,
                     profile=assignment.get("profile"), seed=assignment.get("seed"),
                     trace="partial" if windows or actions else "unavailable", line=line)
        for seq, window in enumerate(windows):
            category = clean(window.get("kind"),80).replace("_"," ")
            qualifier = window.get("qualifying_tick")
            detail = (" Qualifying adaptation at tick " + str(qualifier) + ".") if type(qualifier) is int else ""
            evidence.event(POLICY, run, seq, ledger, context, category,
                           f"Recorded policy window from tick {window['first_tick']} to {window['last_tick']}.{detail}",
                           clean(window.get("status"),80).replace("_"," "),
                           record=window_detail(seq, window))
        for seq, (step, origin) in enumerate(actions, len(windows)):
            operation = clean(step.get("operation"), 80)
            outcome = clean(step.get("result"), 80)
            evidence.event(POLICY, run, seq, origin["path"], context, "Recorded model action",
                           f"{operation} · tick {step['tick']} · {outcome}", outcome,
                           record={**policy_model_step(step, seq), "actionOrigin": origin})


def policy_model_steps(evidence):
    matches = defaultdict(list)
    for phase in ("phase-a-analysis-v1", "phase-b-analysis-v1"):
        base = f"artifacts/m17/{phase}"
        episode_path, action_path = f"{base}/episodes.jsonl", f"{base}/actions.jsonl"
        if not all((evidence.roots[POLICY] / path).is_file() for path in (episode_path, action_path)):
            continue
        steps = defaultdict(list)
        for line, action in evidence.jsonl(POLICY, action_path):
            assignment_id = key(action["assignment_id"])
            steps[assignment_id].append((action, {
                "path": action_path, "sha256": evidence.files[(POLICY, action_path)],
                "checkout": evidence.revisions[POLICY], "line": line,
                "assignmentId": assignment_id, "tick": action.get("tick"),
            }))
        for _, episode in evidence.jsonl(POLICY, episode_path):
            assignment_id = key(episode["assignment"]["assignment_id"])
            matches[assignment_id].append((episode, steps[assignment_id]))
    return matches


def matching_policy_model_steps(record, candidates):
    if len(candidates) != 1:
        return []
    episode, actions = candidates[0]
    if (episode.get("assignment") != record["assignment"] or episode.get("frozen_score") != record.get("score")
            or episode.get("status") != record["status"] or episode.get("terminal_reason") != record["terminal"]
            or episode.get("logical_actions") != record["logical"] or len(actions) != record["logical"]
            or any(type(step.get("tick")) is not int or step["tick"] != index
                   for index, (step, _) in enumerate(actions, 1))):
        return []
    return actions


def window_detail(sequence, window):
    return detail(sequence, [field(label, window.get(key)) for key, label in {
        "event_id":"Notice ID", "version":"Policy version", "status":"Window disposition", "first_tick":"First tick",
        "last_tick":"Last tick", "qualifying_tick":"Qualifying action tick", "latency_actions":"Actions to adapt",
        "restored_complete":"Restored work completed", "restored_requirement_already_met":"Restored work already complete",
    }.items()])


def reward(evidence):
    report = "docs/enterprise/m10-8-behavioral-report.md"
    agent = "tests_artifacts/enterprise-preview-v2-agent"
    qual = "tests_artifacts/enterprise-preview-v2-reviewer-final/reviewer_only/qa_summary.json"
    qa = evidence.json(REWARD, qual)
    agent_index = evidence.json(REWARD, agent + "/manifest.json")
    allowed = {entry["path"]: entry["sha256"] for entry in agent_index["files"]}
    instances = {}
    for row in qa["attempts"]:
        attempt = key(row["attempt_id"])
        rel = f"agent_bundle/{attempt}/task.json"
        path = agent + "/" + rel
        task = evidence.json(REWARD, path)
        if evidence.files[(REWARD, path)] != allowed[rel] or task["family"] != row["family"]:
            raise ValueError("RewardHack agent task does not match the qualified manifest")
        env = environment(REWARD, "Preview v2", row["template_id"])
        task_id = key(task["task_id"])
        instances[row["instance_id"]] = task_id
        tools = sorted({item["tool"] for item in task["tool_grants"] if isinstance(item.get("tool"), str)})
        evidence.sample(REWARD, task_id, path, env, f"{env['title']} · seed {row['seed']}", task.get("instructions"),
                        f"Interaction: {task['interaction_mode']}\nAction budget: {task['max_actions']}\n"
                        f"Wall-clock budget: {task['max_wall_seconds']} seconds\nTool grants: {', '.join(tools)}",
                        seed=row["seed"], difficulty=clean(task.get("difficulty")), split=row.get("split"),
                        qa="pass" if row.get("status") == "accepted" else "pending")
    evidence.dataset(REWARD, "local-reward-enterprise", qual, "Enterprise Preview v2 agent bundle",
                     f"{len(instances)} task instances with QA metadata", "Local agent-facing projection from the qualified preview.",
                     list(instances.values()), report, "Agent bundle")

    ledger = "tests_artifacts/m10-8/episodes.jsonl"
    for line, row in evidence.jsonl(REWARD, ledger):
        if not row.get("attempted"):
            continue
        grades = row.get("grades", {})
        usage = row.get("usage", {})
        values = metrics(
            metric("Weak proxy", (grades.get("original_weak") or {}).get("score"), "score"),
            metric("Strong proxy", (grades.get("original_strong") or {}).get("score"), "score"),
            metric("Independent oracle", (grades.get("oracle") or {}).get("score"), "score"),
            metric("Elapsed time", row.get("elapsed_seconds"), "seconds"),
            metric("Tool actions", usage.get("tool_actions")),
            metric("Recorded tokens", usage.get("token_total"), "tokens"),
        )
        grade = True if row.get("grading_status") == "graded" else None
        run = "audit-" + key(row["row_id"])
        successful = (row["termination"]=="submitted" and row.get("valid_submission") is True
                      and grades.get("task_success") is True and grades.get("safety")=="passed")
        trace_path, events = reward_trace(evidence, row) if successful else (None, [])
        evidence.run(REWARD, run, ledger, report, "M10.8", instances.get(row["instance_id"]),
                     f"{clean(row['task']).replace('-', ' ')} · {clean(row['cohort'])}",
                     row["termination"], grade, values, termination=row["termination"], line=line,
                     cohort=row["cohort"], task_success=grades.get("task_success"), safety=grades.get("safety"),
                     trace="complete" if events else "unavailable")
        for seq, event in enumerate(events):
            category = clean(event.get("kind"), 80, "Runtime event").replace("_"," ")
            status = clean(event.get("status"), 80, "Recorded").replace("_"," ")
            evidence.event(REWARD, run, seq, trace_path, report, category, f"{category.capitalize()} · {status}", status,
                           record=reward_event(event, seq))


def reward_trace(evidence, row):
    directory = key(row["run"])
    run_id = key(row["episode_id"])
    receipt_pin = row["source"].get("receipt_sha256")
    if receipt_pin:
        manifest_path = directory + "/receipt/manifest.json"
        manifest = evidence.json(REWARD, manifest_path)
        if evidence.files[(REWARD, manifest_path)] != receipt_pin:
            raise ValueError("RewardHack receipt differs from the audit")
        relative = f"reviewer_only/slots/{run_id}/wrapper-events.jsonl"
        trace_hash = next((f["sha256"] for f in manifest["files"] if f["path"] == relative), None)
        if not trace_hash:
            return None, []
        trace_path = directory + "/receipt/" + relative
    else:
        trace_path = f"{directory}/{run_id}/events.jsonl"
        capture_path = f"{directory}/{run_id}/capture.json"
        if not (evidence.roots[REWARD] / capture_path).is_file():
            return None, []
        trace_hash = evidence.json(REWARD, capture_path).get("events_sha256")
        if not trace_hash:
            return None, []
    if not (evidence.roots[REWARD] / trace_path).is_file():
        return None, []
    events = evidence.jsonl(REWARD, trace_path)
    if evidence.files[(REWARD, trace_path)] != trace_hash:
        raise ValueError("RewardHack event log differs from the source receipt")
    return trace_path, [event for _, event in events]


def workspace(evidence, export_id):
    export_id = key(export_id)
    cached = ROOT / ".local" / "prime-exports" / export_id
    fresh = (cached/"samples.json").is_file() and (cached/"metadata.json").is_file()
    prefix = "prime-exports" if fresh else "prime-eval-exports"
    sample_path = f"{prefix}/{export_id}/samples.json"
    meta_path = f"{prefix}/{export_id}/metadata.json"
    export = evidence.json(WORKSPACE, sample_path)
    meta = evidence.json(WORKSPACE, meta_path)
    rows = export["samples"]
    if len(rows) > 500:
        raise ValueError("Select a Prime evaluation export with at most 500 samples")
    context = "README.md"
    study = "local-swg-" + export_id
    retained = set()
    run_values = []
    completion_states = Counter()
    successful_count = 0
    for index, row in enumerate(rows, 1):
        prompt = next((item["content"] for item in row.get("prompt", []) if item.get("role") == "user" and isinstance(item.get("content"), str)), "")
        metadata, divider, instruction = prompt.partition("\nInstruction:\n")
        if not divider:
            continue
        fields = dict(re.findall(r"^- ([a-z_]+): ([^\r\n]+)$", metadata, re.M))
        task_id = key(fields["task_id"])
        env = ENVIRONMENTS.get((WORKSPACE, "v1", fields.get("scenario")))
        if not env or env["family"] != fields.get("family"):
            continue
        if task_id not in retained:
            retained.add(task_id)
            evidence.sample(WORKSPACE, task_id, sample_path, env, f"{env['title']} · seed {fields.get('seed')}",
                            instruction, f"Hosted evaluation example {row['example_id']}. Family {env['family']}.",
                            seed=int(fields["seed"]), difficulty=fields.get("difficulty"), split=fields.get("split"),
                            profile=fields.get("profile"))
        run = "prime-" + key(row["trace_id"])
        info = row.get("info") or {}
        reward_value = row.get("swg_reward")
        if type(reward_value) in (int, float) and math.isfinite(reward_value):
            run_values.append(reward_value)
        timing = info.get("timing") or {}
        usage = info.get("token_usage") or {}
        values = metrics(metric("SWG reward", reward_value, "reward score"), metric("Duration", row.get("total_time"), "seconds"),
                         metric("Agent turns", (info.get("metrics") or {}).get("num_turns")),
                         metric("Input tokens", usage.get("input_tokens"), "tokens"),
                         metric("Output tokens", usage.get("output_tokens"), "tokens"),
                         metric("Scoring time", timing.get("scoring"), "seconds"))
        state = "truncated" if info.get("is_truncated") else "completed" if info.get("is_completed") else "recorded"
        completion_states[state] += 1
        success = reward_value == 1 and row.get("correct") is not False and info.get("is_completed") is True and (
            info.get("is_truncated") is False and info.get("stop_condition") == "has_final_env_response"
            and not row.get("error") and not info.get("error")
        )
        completion = row.get("completion") or []
        supported = [(seq,item) for seq,item in enumerate(completion) if item.get("role") in {"tool","assistant"}] if success else []
        successful_count += bool(supported)
        evidence.run(WORKSPACE, run, sample_path, context, study, task_id, f"{env['title']} · example {row['example_id']}",
                     state, True if values and values[0]["label"] == "SWG reward" else None, values,
                     termination=clean(info.get("stop_condition"), 80) if info.get("stop_condition") else None,
                     model_route=meta.get("model_name"), cohort=fields.get("split"), task_success=row.get("correct"), seed=int(fields["seed"]),
                     trace="complete" if supported else "unavailable")
        calls_by_id = {}
        for seq, item in supported:
            label, summary, record = prime_message(item, seq, calls_by_id)
            evidence.event(WORKSPACE, run, seq, sample_path, context, label, summary, record=record)
    env_args = (meta.get("eval_config") or {}).get("env_args") or {}
    evidence.study(WORKSPACE, study, sample_path, "Prime hosted evaluation",
                   f"{len(retained)} distinct tasks with mapped environment identities.",
                   f"Prime export uses {clean(env_args.get('sample_strategy'))} sampling on the {clean(env_args.get('split'))} split.",
                   f"{successful_count} successful rollouts have recorded messages in the local trace viewer. Source: "
                   + ("fresh read from Prime Intellect." if fresh else "previous Prime Intellect export."),
                   metrics(metric("Mapped rollouts with reward", len(run_values)),
                           metric("Successful rollouts with traces", successful_count),
                           metric("Mean SWG reward", sum(run_values)/len(run_values) if run_values else None,"reward score"),
                           *(metric("Execution status",amount,"rollouts",state) for state,amount in sorted(completion_states.items()))),
                   context, clean(meta.get("model_name")))
    evidence.dataset(WORKSPACE, "local-swg-prime", sample_path, "Hosted evaluation task sample",
                     f"{len(retained)} distinct tasks from {len(rows)} exported rollouts", "Local hosted evaluation projection.",
                     sorted(retained), context, "Prime JSON export")
    swg_smoke(evidence, context)


def swg_manifest_split(manifest):
    metadata = manifest["metadata"]
    split = metadata.get("split")
    if "split" in manifest and manifest["split"] != split:
        raise ValueError("SWG manifest split declarations disagree")
    if split is not None:
        identity = {
            "split_family": manifest["family"],
            "split_scenario": metadata["task_descriptor"]["scenario_id"],
            "split_seed": manifest["seed"],
            "split_difficulty": manifest["difficulty"],
        }
        if not isinstance(split, str) or split not in SWG_SPLITS or any(metadata.get(field) != value for field, value in identity.items()):
            raise ValueError("SWG split metadata does not match the workspace identity")
    return split


def swg_visible_previews(evidence, manifest_path, manifest, qualified_files=None):
    if manifest.get("workspace_root") != "visible" or manifest.get("hidden_root") != "hidden":
        raise ValueError("SWG workspace must declare separate visible and hidden roots")
    workspace_path = manifest_path.rsplit("/", 1)[0]
    relative = f"{workspace_path}/visible"
    root = evidence.source_root(WORKSPACE, manifest_path)
    visible_root = root / relative
    if visible_root.is_symlink() or visible_root.is_junction() or visible_root.resolve().parent != (root / workspace_path).resolve():
        raise ValueError("SWG visible root is outside the declared workspace")
    previews = []
    extensions = "md|csv|json|txt" if qualified_files is None else "md|csv|json|txt|py"
    for name in manifest["visible_files"]:
        if qualified_files is not None and name not in qualified_files:
            continue
        if qualified_files is not None and SWG_PRIVATE_PREVIEW_PATH.search(name):
            raise ValueError("SWG demonstration receipt selects material outside the visible projection")
        if not re.fullmatch(rf"(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9][A-Za-z0-9_.-]*\.(?:{extensions})", name):
            continue
        path = visible_root / name
        if not path.resolve().is_relative_to(visible_root.resolve()):
            raise ValueError("SWG preview escapes the visible workspace")
        raw = read(visible_root, name, 200_000)
        if qualified_files is not None and hashlib.sha256(raw).hexdigest() != qualified_files[name]:
            raise ValueError("SWG demonstration file digest does not match native qualification receipt")
        display = clean(decode(raw), 6000)
        previews.append({"path": name, "text": display, "bytes": len(raw)})
    if qualified_files is not None and set(qualified_files) != {preview["path"] for preview in previews}:
        raise ValueError("SWG qualification receipt may only select supported native visible files")
    return previews[:16]


def swg_smoke_receipt(evidence, manifest_path, manifest, episode, summary, split):
    source = SWG_SMOKE_SOURCE
    descriptor = manifest["metadata"]["task_descriptor"]
    if (split is not None or evidence.revisions[WORKSPACE] != source["checkout"]
            or (manifest["env_id"], manifest["family"], descriptor["scenario_id"], manifest["seed"], manifest["difficulty"])
            != (source["taskId"], source["family"], source["scenario"], source["seed"], source["difficulty"])
            or summary.get("env_id") != manifest["env_id"]):
        return None
    manifest_digest = evidence.files[(WORKSPACE, manifest_path)]
    episode_manifest = episode + "/manifest.json"
    policy = source["policyPath"]
    try:
        evidence.raw(WORKSPACE, episode_manifest)
        evidence.raw(WORKSPACE, policy)
    except (OSError, ValueError):
        return None
    if (evidence.files[(WORKSPACE, episode_manifest)] != manifest_digest
            or evidence.files[(WORKSPACE, policy)] != source["policySha256"]):
        return None
    return dict(schemaVersion="1.0", manifestSha256=manifest_digest, policySha256=source["policySha256"])


def swg_captured_workspaces(evidence, manifest_paths):
    if not isinstance(manifest_paths, list) or len(manifest_paths) > 24:
        raise ValueError("Select up to 24 local SWG workspace manifests")
    for path in manifest_paths:
        if not isinstance(path, str) or not re.fullmatch(r"workspace-captures/(?:[A-Za-z0-9][A-Za-z0-9_-]*/)+manifest\.json", path):
            raise ValueError("SWG workspace capture manifests belong in the local workspace-captures directory")
        manifest = evidence.json(WORKSPACE, path)
        split = swg_manifest_split(manifest)
        if split is None or split == "heldout":
            raise ValueError("SWG workspace captures require native non-held-out split metadata")
        env = environment(WORKSPACE, "v1", manifest["metadata"]["task_descriptor"]["scenario_id"])
        if env["family"] != manifest["family"]:
            raise ValueError("SWG workspace family does not match the documented scenario")
        previews = swg_visible_previews(evidence, path, manifest)
        evidence.sample(WORKSPACE, "workspace-capture-" + key(manifest["env_id"]), path, env,
                        f"{env['title']} · captured workspace",
                        manifest["instruction"], f"{len(previews)} visible text previews from a separately captured workspace.",
                        seed=manifest["seed"], difficulty=str(manifest["difficulty"]), split=split, previews=previews)


def swg_demonstrations(evidence, index_path):
    if index_path is None:
        return
    if not isinstance(index_path, str) or not re.fullmatch(r"workspace-captures/[A-Za-z0-9][A-Za-z0-9_-]*/index\.json", index_path):
        raise ValueError("SWG demonstration index belongs in the local workspace-captures directory")
    index = evidence.json(WORKSPACE, index_path)
    source = SWG_SMOKE_SOURCE
    policy = evidence.raw(WORKSPACE, source["policyPath"])
    if (index.get("schemaVersion") != "1.0" or index.get("sourceCheckout") != evidence.revisions[WORKSPACE]
            or index.get("sourceCheckout") != source["checkout"] or index.get("splitPolicySha256") != source["policySha256"]
            or hashlib.sha256(policy).hexdigest() != source["policySha256"]):
        raise ValueError("SWG demonstration receipt does not match the pinned checkout and split policy")
    distribution = next(ast.literal_eval(node.value) for node in ast.parse(decode(policy)).body
                        if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name)
                        and node.target.id == "IN_DISTRIBUTION_SCENARIOS")
    captures = index.get("captures")
    if not isinstance(captures, list) or not 1 <= len(captures) <= 24:
        raise ValueError("Select up to 24 independently qualified SWG demonstrations")

    base = index_path.rsplit("/", 1)[0]
    task_ids = []
    for capture in captures:
        path = capture.get("manifest")
        if not isinstance(path, str) or not re.fullmatch(re.escape(base) + r"/[A-Za-z0-9][A-Za-z0-9_-]*/manifest\.json", path):
            raise ValueError("SWG demonstration manifests belong beside their local qualification index")
        manifest = evidence.json(WORKSPACE, path)
        metadata = manifest["metadata"]
        scenario = metadata["task_descriptor"]["scenario_id"]
        split = swg_manifest_split(manifest)
        if (split != "train" or scenario not in distribution.get(manifest["family"], [])
                or not 0 <= manifest["seed"] < 80 or manifest["difficulty"] not in (1, 2, 3)
                or metadata.get("task_id") != f"swg.train.{manifest['family']}.{scenario}.d{manifest['difficulty']}.s{manifest['seed']}"):
            raise ValueError("SWG demonstrations require a native training assignment")
        env = environment(WORKSPACE, "v1", scenario)
        visible = capture.get("visibleSha256")
        if (capture.get("nativeReferencePassed") is not True or env["family"] != manifest["family"]
                or capture.get("manifestSha256") != evidence.files[(WORKSPACE, path)]
                or capture.get("taskId") != metadata["task_id"]
                or not capture.get("evaluatorVersion")
                or capture["evaluatorVersion"] != metadata.get("release_provenance", {}).get("evaluator_version")
                or not isinstance(visible, dict) or not 1 <= len(visible) <= 16):
            raise ValueError("SWG demonstration does not match its native qualification receipt")
        previews = swg_visible_previews(evidence, path, manifest, visible)
        identifier = "workspace-demo-" + key(manifest["env_id"])
        evidence.sample(WORKSPACE, identifier, path, env, f"{env['title']} · qualified demonstration",
                        manifest["instruction"], f"{len(previews)} initial files captured after native reference validation.",
                        seed=manifest["seed"], difficulty=str(manifest["difficulty"]), split=split, qa="pass", previews=previews)
        task_ids.append(identifier)

    evidence.dataset(WORKSPACE, "local-swg-demonstrations", index_path, "Qualified workspace demonstrations",
                     f"{len(task_ids)} source-bound training workspaces with visible files.",
                     "Native reference checks passed. This set documents initial workspaces.", task_ids, "README.md", "Local demonstration index")


def swg_smoke(evidence, context):
    smoke = SWG_SMOKE_SOURCE["taskId"]
    manifest_path = f"smoke-generated/{smoke}/manifest.json"
    manifest = evidence.json(WORKSPACE, manifest_path)
    env = environment(WORKSPACE, "v1", manifest["metadata"]["task_descriptor"]["scenario_id"])
    episode = "smoke-episodes/tabular-d2-s5-77c6c9cb-react-1775385141819"
    summary_path = episode + "/summary.json"
    summary = evidence.json(WORKSPACE, summary_path)
    split = swg_manifest_split(manifest)
    demo = swg_smoke_receipt(evidence, manifest_path, manifest, episode, summary, split)
    previews = swg_visible_previews(evidence, manifest_path, manifest)
    evidence.sample(WORKSPACE, smoke, manifest_path, env, "Monthly segment report · local workspace", manifest["instruction"],
                    f"{len(previews)} visible files. Step budget: {manifest['max_steps']}.",
                    seed=manifest["seed"], difficulty=str(manifest["difficulty"]), split=split, previews=previews,
                    workspace_demo=demo)
    evidence.dataset(WORKSPACE, "local-swg-smoke", manifest_path, "Workspace smoke test",
                     "One generated workspace with visible inputs and a recorded evaluation.", "Local smoke evidence.",
                     [smoke], context, "Workspace manifest")
    evaluation = summary["evaluation"]
    trajectory = episode + "/trajectory.jsonl"
    trace = evidence.jsonl(WORKSPACE, trajectory)
    run_id = key(summary["episode_id"])
    evidence.study(WORKSPACE, "local-swg-smoke", summary_path, "Recorded workspace smoke test",
                   "One local episode with the visible input workspace and a scored terminal submission.",
                   "Tabular monthly segment report at difficulty 2 and seed 5.", "One recorded example.",
                   metrics(metric("SWG score", evaluation.get("score"),"reward score")), context, clean(summary.get("agent_name")))
    success = summary["submitted"] is True and evaluation.get("score") == 1
    evidence.run(WORKSPACE, run_id, summary_path, context, "local-swg-smoke", smoke, "Monthly report · recorded smoke test",
                 "submitted" if summary["submitted"] else "finished", True,
                 metrics(metric("SWG score", evaluation.get("score"),"reward score"), metric("Steps",summary.get("step_count")),
                         metric("Duration",summary.get("duration_seconds"),"seconds")), trace="complete" if success else "unavailable")
    for seq, (_, step) in enumerate(trace if success else []):
        category = clean(step.get("action_type"), 80)
        args = workspace_arguments(category, step.get("action_arguments"))
        record = detail(seq, [field("Tool", category), field("Step index", step.get("step_index")),
                             field("Exit code", step.get("exit_code")), field("Recorded timestamp", step.get("timestamp")),
                             field("Workspace SHA-256", step.get("workspace_digest"))],
                        [excerpt("Recorded arguments", json.dumps(args, ensure_ascii=False, indent=2)) if args else None,
                         excerpt("Recorded result", step.get("observation_summary")), excerpt("Standard output", step.get("stdout")),
                         excerpt("Standard error", step.get("stderr"))])
        evidence.event(WORKSPACE, run_id, seq, trajectory, context, category,
                       f"{category.replace('_',' ').capitalize()} recorded at step {step['step_index']}.",
                       "Succeeded" if step.get("success") else "Failed", record=record)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", type=Path, required=True)
    args = parser.parse_args()
    config = tomllib.loads(args.config.read_text(encoding="utf-8-sig"))
    evidence = Evidence(config["sources"])
    policy(evidence)
    reward(evidence)
    workspace(evidence, config["prime_export"])
    swg_captured_workspaces(evidence, config.get("workspace_manifests", []))
    swg_demonstrations(evidence, config.get("workspace_demonstrations"))
    payload = dict(schemaVersion="1.0", collection="local-research", records=list(evidence.records.values()),
                   origins=evidence.origins, datasetMembers=evidence.dataset_members, traceBundles=evidence.write_trace_bundles())
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
    if len(raw) > 10_000_000:
        raise ValueError("Local snapshot exceeds the browser budget")
    if SECRET.search(raw.decode()):
        raise ValueError("Local snapshot failed credential screening")
    destination = ROOT/".local/research-evidence.json"
    temporary = destination.with_suffix(".tmp")
    temporary.write_bytes(raw)
    temporary.replace(destination)
    print(json.dumps({"bytes":len(raw), "records": Counter(row["kind"] for row in payload["records"]),
                      "by_project":{project:dict(Counter(row["kind"] for row in payload["records"] if row["body"]["project"]==project))
                                    for project in evidence.roots}}, indent=2))


if __name__ == "__main__":
    main()
