#!/usr/bin/env python3
"""Breathing reminder agent: nudges you to breathe on a timer and tracks it."""
import argparse
import json
import os
import shutil
import subprocess
import sys
import time
from datetime import datetime, date
from pathlib import Path

LOG_PATH = Path(os.environ.get("BREATHING_LOG", Path.home() / ".breathing_agent" / "log.jsonl"))

PATTERNS = {
    "box": [("Inhale", 4), ("Hold", 4), ("Exhale", 4), ("Hold", 4)],
    "478": [("Inhale", 4), ("Hold", 7), ("Exhale", 8)],
}


def notify(title: str, message: str) -> None:
    if shutil.which("notify-send"):
        subprocess.run(["notify-send", title, message], check=False)
    elif shutil.which("osascript"):
        script = f'display notification "{message}" with title "{title}"'
        subprocess.run(["osascript", "-e", script], check=False)
    print(f"\n=== {title} ===\n{message}")
    sys.stdout.write("\a")
    sys.stdout.flush()


def run_pattern(pattern_name: str, cycles: int) -> None:
    steps = PATTERNS[pattern_name]
    for cycle in range(1, cycles + 1):
        for label, seconds in steps:
            print(f"  [{cycle}/{cycles}] {label} ({seconds}s)", end="\r")
            time.sleep(seconds)
    print(" " * 40, end="\r")


def log_session(pattern_name: str, cycles: int) -> None:
    LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    entry = {
        "timestamp": datetime.now().isoformat(timespec="seconds"),
        "pattern": pattern_name,
        "cycles": cycles,
    }
    with LOG_PATH.open("a") as f:
        f.write(json.dumps(entry) + "\n")


def cmd_run(args: argparse.Namespace) -> None:
    interval_seconds = args.interval * 60
    print(f"Breathing agent running. Reminder every {args.interval} min, pattern={args.pattern}.")
    while True:
        notify("Breathe", f"Time for {args.cycles} rounds of {args.pattern} breathing.")
        run_pattern(args.pattern, args.cycles)
        log_session(args.pattern, args.cycles)
        print(f"Session logged. Next reminder in {args.interval} min.")
        if args.once:
            return
        time.sleep(interval_seconds)


def cmd_stats(args: argparse.Namespace) -> None:
    if not LOG_PATH.exists():
        print("No sessions logged yet.")
        return
    entries = [json.loads(line) for line in LOG_PATH.read_text().splitlines() if line.strip()]
    today = date.today().isoformat()
    today_count = sum(1 for e in entries if e["timestamp"].startswith(today))
    total_cycles = sum(e["cycles"] for e in entries)
    print(f"Sessions today: {today_count}")
    print(f"Sessions all-time: {len(entries)}")
    print(f"Total breathing cycles: {total_cycles}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Breathing reminder agent")
    sub = parser.add_subparsers(dest="command", required=True)

    run_p = sub.add_parser("run", help="Start the reminder loop")
    run_p.add_argument("--interval", type=int, default=20, help="Minutes between reminders (default 20)")
    run_p.add_argument("--pattern", choices=PATTERNS.keys(), default="box", help="Breathing pattern")
    run_p.add_argument("--cycles", type=int, default=4, help="Cycles per reminder (default 4)")
    run_p.add_argument("--once", action="store_true", help="Fire a single reminder then exit")
    run_p.set_defaults(func=cmd_run)

    stats_p = sub.add_parser("stats", help="Show session history")
    stats_p.set_defaults(func=cmd_stats)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
