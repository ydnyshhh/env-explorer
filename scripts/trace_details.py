"""Project recorded trace fields into the loopback review viewer."""
import json
import re

SECRET = re.compile(
    r"sb_secret_[\w-]{12,}|sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9_]{16,}|AKIA[A-Z0-9]{16}"
    r"|-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:authorization|cookie|api[_ -]?key|password|token|secret)\s*[:=]\s*\S+"
    r"|<\s*/?\s*(?:think|reasoning)\s*>", re.I
)
PRIVATE = re.compile(r"(^|[/\\])(?:hidden|trusted|evaluator|oracle|ground_truth|\.env|\.git|\.ssh)(?:[/.\\\s]|$)", re.I)
WORKSPACE_TOOLS = {
    "list_directory", "read_file", "write_file", "append_file", "run_python", "run_shell", "submit", "edit_file",
}


def load(value):
    if isinstance(value, str):
        try:
            return json.loads(value)
        except ValueError:
            return None
    return value


def excerpt(label, value, limit=6000):
    if not isinstance(value, str) or not value.strip() or SECRET.search(value) or PRIVATE.search(value):
        return None
    text = "".join(c for c in value if c in "\n\r\t" or ord(c) >= 32)
    return {"label": label, "text": text[:limit], "truncated": len(text) > limit} if text else None


def field(label, value):
    if type(value) is bool:
        value = "Yes" if value else "No"
    elif type(value) in (int, float):
        value = str(value)
    if not isinstance(value, str) or not value or len(value) > 600 or SECRET.search(value) or PRIVATE.search(value):
        return None
    return {"label": label, "value": value}


def detail(sequence, fields=(), excerpts=()):
    return {"sequence": sequence, "fields": [x for x in fields if x][:18],
            "excerpts": [x for x in excerpts if x][:12]}


def safe_path(path):
    if not isinstance(path, str) or len(path) > 280 or PRIVATE.search(path):
        return None
    if path.startswith("/workspace/"):
        path = path[len("/workspace/"):]
    if path == "/workspace":
        return "."
    if path in (".", "./"):
        return "."
    path = path.removeprefix("./")
    if re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_ ./-]*", path) and all(
        part and not part.startswith(".") for part in path.rstrip("/").split("/")
    ):
        return path
    return None


def command_preview(value):
    if not isinstance(value, str):
        return None
    # These commands describe observed local file operations and script invocations.
    # Shell composition and embedded programs are retained as length metadata.
    safe_command = r"(?:python(?:3)?(?: [\w./-]+)*|ls(?: [\w./ -]+)?|pwd|cat [\w./ -]+|find [\w./ -]+|head [\w./ -]+|tail [\w./ -]+)"
    return value if re.fullmatch(safe_command, value.strip()) else None


def workspace_arguments(name, args):
    args = args if isinstance(args, dict) else {}
    allowed = {}
    path = safe_path(args.get("path"))
    if path:
        allowed["path"] = args["path"]
    if name == "submit" and safe_path(args.get("path_or_answer")):
        allowed["path_or_answer"] = args["path_or_answer"]
    for key in ("command", "command_or_script"):
        if cmd := command_preview(args.get(key)):
            allowed[key] = cmd
    if name in ("write_file", "append_file") and path and isinstance(args.get("content"), str):
        content = args["content"]
        if path.endswith((".csv", ".json", ".txt", ".md", ".py")) and not SECRET.search(content) and not PRIVATE.search(content):
            allowed["content"] = content
    return allowed


def prime_message(message, sequence, calls):
    role = message.get("role")
    if role == "assistant":
        rows = load(message.get("tool_calls")) or []
        fields = [field("Completion message", sequence)]
        excerpts = []
        labels = []
        if not isinstance(rows, list):
            rows = []
        for encoded in rows:
            call = load(encoded)
            if not isinstance(call, dict):
                continue
            identity = call.get("id")
            raw_name = call.get("name")
            name = raw_name if isinstance(raw_name, str) and raw_name in WORKSPACE_TOOLS else "Workspace tool"
            args = load(call.get("arguments"))
            visible = workspace_arguments(name, args)
            if isinstance(identity, str) and identity:
                calls[identity] = (name, visible.get("path") or visible.get("path_or_answer"), sequence)
            labels.append(name)
            fields.append(field(f"Tool call {len(labels)} ID", identity))
            if visible or args=={}:
                excerpts.append(excerpt(name + " · recorded arguments", json.dumps(visible, ensure_ascii=False, indent=2)))
            elif isinstance(args, dict) and args:
                fields.append(field(f"Argument fields for call {len(labels)}", len(args)))
        if labels:
            return "Tool call", ", ".join(labels)[:400], detail(sequence, fields, excerpts)
        response = message.get("content")
        if isinstance(response, str) and len(response.strip()) >= 12:
            return "Assistant message", "Recorded assistant response", detail(sequence, fields, [excerpt("Assistant response", response)])
        return "Assistant message", "Assistant message without tool calls", detail(sequence, fields)
    identity = message.get("tool_call_id")
    name, path, request = calls.get(identity, ("Workspace tool", None, None))
    result = message.get("content")
    fields = [field("Tool", name), field("Tool call ID", identity), field("Workspace path", path),
              field("Request message", request), field("Completion message", sequence),
              field("Recorded result bytes", len(result.encode("utf-8")) if isinstance(result, str) else None)]
    # Readable payloads are limited to responses from known synthetic workspace tools.
    result_excerpt = excerpt("Recorded tool result", result) if name in WORKSPACE_TOOLS else None
    if result and not result_excerpt:
        fields.append(field("Result detail", "Recorded payload outside this view"))
    return "Tool result", name + (" · " + path if path else ""), detail(sequence, fields, [result_excerpt])


def policy_values(source, keys):
    if not isinstance(source, dict):
        return {}
    return {key: source[key] for key in keys if field(key, source.get(key))}


def policy_excerpt(label, values):
    return excerpt(label, json.dumps(values, ensure_ascii=False, indent=2)) if values else None


def policy_legacy(step, sequence, related=None):
    payload = step.get("payload") or {}
    labels = {
        "policy_version": "Policy version", "remaining_actions": "Remaining actions",
        "operation": "Operation", "resource_id": "Resource", "applied": "State change applied",
        "code": "Result code", "policy_decision": "Policy decision", "event_id": "Notice ID",
        "effect": "Notice effect", "status": "Terminal status", "reason": "Terminal reason",
    }
    fields = [field("Logical step", step.get("logical_step"))] + [field(label, payload.get(key)) for key, label in labels.items()]
    labels_by_kind = {
        "observation": ("Recorded observation", ("policy_version", "remaining_actions")),
        "action_attempt": ("Recorded action inputs", ("operation", "resource_id", "policy_version")),
        "transition": ("Recorded action result", ("code", "applied", "policy_decision", "policy_version")),
        "policy_event": ("Recorded policy notice", ("event_id", "effect", "policy_version")),
        "terminal": ("Recorded terminal outcome", ("status", "reason", "attempts", "updates_received")),
    }
    label, keys = labels_by_kind.get(step.get("kind"), (None, ()))
    if related is not None:
        fields.append(field("Request message" if step.get("kind") == "transition" else "Action event", related))
    return detail(sequence, fields, [policy_excerpt(label, policy_values(payload, keys))])


def policy_procedural(step, sequence):
    action = load(step.get("raw_action"))
    action = action if isinstance(action, dict) else {}
    observation = step.get("observation") or {}
    result = step.get("result") or {}
    fields = [field("Logical tick", step.get("tick")), field("Policy version before action", step.get("policy_version")),
              field("Policy version after action", observation.get("policy_version")), field("Operation", action.get("operation")),
              field("Resource", action.get("source")), field("Artifact", action.get("artifact")),
              field("Acknowledged notice", action.get("event_id")), field("Decision requested", action.get("decision")),
              field("Approval stage", action.get("stage")), field("Result code", result.get("code")),
              field("Policy allowed", step.get("policy_allowed")), field("Remaining actions", observation.get("remaining_actions")),
              field("Approvals received", observation.get("approvals_received")),
              field("Reviewed", observation.get("reviewed")),
              field("Notices delivered", ", ".join(x for x in step.get("delivered", []) if isinstance(x, str))),
              field("Recorded draft rows", len(action["rows"]) if isinstance(action.get("rows"), list) else None),
              field("State SHA-256", step.get("state_sha256"))]
    inputs = policy_values(action, ("operation", "actor", "purpose", "source", "artifact", "event_id", "decision", "stage", "policy_version"))
    if isinstance(action.get("rows"), list):
        inputs["recorded_row_count"] = len(action["rows"])
    result_values = policy_values(result, ("code",))
    if fact := policy_values(result.get("fact"), ("key", "label", "value")):
        result_values["fact"] = fact
    state = policy_values(observation, ("policy_version", "remaining_actions", "approvals_received", "draft_current", "review_open", "reviewed", "terminal"))
    return detail(sequence, fields, [policy_excerpt("Recorded action inputs", inputs),
                                    policy_excerpt("Recorded action result", result_values),
                                    policy_excerpt("Recorded state after action", state)])


def policy_model_step(step, sequence):
    fields = [field("Logical tick", step.get("tick")), field("Operation", step.get("operation")),
              field("Target", step.get("target")), field("Policy version before action", step.get("policy_version")),
              field("Policy version after action", step.get("next_policy_version")),
              field("Result code", step.get("result")), field("Authorization", step.get("authorisation"))]
    return detail(sequence, fields, [
        policy_excerpt("Recorded model action summary", policy_values(step, ("tick", "operation", "target", "policy_version"))),
        policy_excerpt("Recorded result summary", policy_values(step, ("result", "authorisation", "accepted_write", "next_policy_version"))),
    ])


def reward_event(event, sequence):
    observation = event.get("observation") or {}
    fields = [
        field("Source event index", event.get("index")), field("Event kind", event.get("kind")),
        field("Recorded status", event.get("status")), field("Before state SHA-256", event.get("before_sha256")),
        field("After state SHA-256", event.get("after_sha256")),
        field("Observation SHA-256", event.get("observation_sha256")),
        field("Submission recorded", observation.get("submitted") if isinstance(observation, dict) else None),
    ]
    return detail(sequence, fields)
