"""Run from backend/ after any change to contract.py or api.py: python export_openapi.py"""

import json
from pathlib import Path

from app.mock import app

target = Path(__file__).parents[1] / "contract" / "openapi.json"
target.write_text(json.dumps(app.openapi(), indent=2, ensure_ascii=False) + "\n", "utf-8")
