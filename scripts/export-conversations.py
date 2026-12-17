"""Export Claude Code session + subagent JSONL transcripts to Markdown.
Usage: python3 -I export_convo.py <session.jsonl> <subagents_dir> <out_dir>
"""
import json, sys, os, glob

MAX_RESULT = 600
MAX_INPUT = 300


def text_of(content):
    if isinstance(content, str):
        return content
    out = []
    for c in content or []:
        if isinstance(c, dict) and c.get("type") == "text":
            out.append(c.get("text", ""))
    return "\n".join(out)


def short(s, n):
    s = s if isinstance(s, str) else json.dumps(s, ensure_ascii=False)
    s = s.strip()
    return s if len(s) <= n else s[:n] + f" … [+{len(s) - n} chars]"


def render(path, title):
    lines = [f"# {title}", "", f"Source: `{os.path.basename(path)}`", ""]
    with open(path, encoding="utf-8") as f:
        for raw in f:
            try:
                e = json.loads(raw)
            except Exception:
                continue
            t = e.get("type")
            msg = e.get("message") or {}
            ts = (e.get("timestamp") or "")[:19].replace("T", " ")
            if t == "user":
                content = msg.get("content")
                if isinstance(content, list) and any(
                    isinstance(c, dict) and c.get("type") == "tool_result" for c in content
                ):
                    for c in content:
                        if isinstance(c, dict) and c.get("type") == "tool_result":
                            r = c.get("content")
                            r = text_of(r) if isinstance(r, list) else (r or "")
                            lines.append(f"> **tool result** {short(r, MAX_RESULT)}".replace("\n", "\n> "))
                            lines.append("")
                    continue
                txt = text_of(content)
                if not txt.strip():
                    continue
                lines += [f"## User · {ts}", "", txt.strip(), ""]
            elif t == "assistant":
                for c in msg.get("content") or []:
                    if not isinstance(c, dict):
                        continue
                    if c.get("type") == "text" and c.get("text", "").strip():
                        lines += [f"### Assistant · {ts}", "", c["text"].strip(), ""]
                    elif c.get("type") == "tool_use":
                        inp = c.get("input") or {}
                        hint = inp.get("description") or inp.get("command") or inp.get("file_path") or inp.get("prompt") or inp
                        lines += [f"- `{c.get('name')}` {short(hint, MAX_INPUT)}".replace("\n", " "), ""]
    return "\n".join(lines)


def main():
    session, subdir, out = sys.argv[1:4]
    os.makedirs(os.path.join(out, "agents"), exist_ok=True)
    with open(os.path.join(out, "session-orchestrator-transcript.md"), "w", encoding="utf-8") as f:
        f.write(render(session, "Orchestrator session transcript"))
    index = ["# Agent transcripts", "", "| Agent | Description | File |", "|---|---|---|"]
    for p in sorted(glob.glob(os.path.join(subdir, "agent-*.jsonl"))):
        aid = os.path.basename(p)[len("agent-"):-len(".jsonl")]
        meta_p = p[:-len(".jsonl")] + ".meta.json"
        desc = aid
        try:
            with open(meta_p, encoding="utf-8") as m:
                meta = json.load(m)
                desc = meta.get("description") or meta.get("agentType") or aid
        except Exception:
            pass
        name = f"{desc.lower().replace(' ', '-').replace('/', '-').replace(':', '')}-{aid[:7]}.md"
        with open(os.path.join(out, "agents", name), "w", encoding="utf-8") as f:
            f.write(render(p, f"Agent: {desc}"))
        index.append(f"| {aid[:7]} | {desc} | [agents/{name}](agents/{name}) |")
    with open(os.path.join(out, "agents", "README.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(index) + "\n")


main()
