"""Neustart für alle Nutzer (backend/fresh_start.py) gegen die Datenbank aus backend/.env.

ACHTUNG: backend/.env zeigt auf die ECHTE Datenbank. Vorher sichern (Skill datenbank-backup).
  backend\\.venv\\Scripts\\python tools\\fresh-start.py            -> Probelauf, zählt nur
  backend\\.venv\\Scripts\\python tools\\fresh-start.py --wirklich -> führt ihn aus
Gibt nur Zahlen aus, keine Namen oder Zugangsdaten.
"""
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from fresh_start import fresh_start_all  # noqa: E402


def main():
    apply = "--wirklich" in sys.argv
    r = asyncio.run(fresh_start_all(apply=apply))
    print(("AUSGEFÜHRT" if apply else "PROBELAUF (nichts geändert)") + ":")
    for k, v in r.items():
        print(f"  {k}: {v}")


if __name__ == "__main__":
    main()
