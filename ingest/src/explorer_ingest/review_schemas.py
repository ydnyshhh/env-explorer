"""Generate JSON Schema files for reviewer release authoring."""

import json

from .adapters import ROOT
from .review import Selection
from .validation import ReviewManifest


def main():
    directory = ROOT / "packages/contracts/v1.1"
    for filename, model in (("selection.schema.json", Selection), ("manifest.schema.json", ReviewManifest)):
        schema = {"$schema": "https://json-schema.org/draft/2020-12/schema", **model.model_json_schema()}
        (directory / filename).write_text(json.dumps(schema, indent=2) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
