# Breathing Agent

Reminds you to breathe on a timer and logs every session so you can track it.
English/Español below.

## Run it

```bash
python3 breathing_agent.py run                     # box breathing, every 20 min, 4 cycles
python3 breathing_agent.py run --interval 30 --pattern 478 --cycles 3
python3 breathing_agent.py run --once              # test one reminder now
python3 breathing_agent.py stats                   # session counts
```

Patterns: `box` (4-4-4-4, Navy SEAL box breathing) or `478` (4-7-8).

## Run in the background

**cron** (every login session, Linux/macOS):
```bash
crontab -e
# add:
@reboot cd /path/to/Hazard && nohup python3 breathing_agent.py run --interval 20 >> ~/.breathing_agent/out.log 2>&1 &
```

**launchd** (macOS) or **systemd user service** (Linux) both work the same way —
just point them at `python3 breathing_agent.py run`.

## Data

Sessions log to `~/.breathing_agent/log.jsonl` (one JSON line per session:
timestamp, pattern, cycles). Override the path with `BREATHING_LOG=/some/path`.

---

## Correr en background (ES)

```bash
python3 breathing_agent.py run --interval 20
```

Cada aviso te guía por la respiración (inhala/sostén/exhala) y queda registrado
en `~/.breathing_agent/log.jsonl`. Usa `stats` para ver cuántas sesiones llevas.
