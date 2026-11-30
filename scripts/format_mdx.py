#!/usr/bin/env python3
"""Wraps prose and long HTML figure tags in MDX files to <= 100 columns for comfortable IDE editing.

Preserves YAML frontmatter, imports/exports, fenced code blocks, display math ($$...$$),
headings, tables, and JSX components while keeping inline $...$ math, `...` code, and links unbroken.
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

DEFAULT_WIDTH = 100

# Matches one indivisible prose word (gluing surrounding punctuation onto inline code, inline math, or link targets).
ATOMIC_WORD_RE = re.compile(
    r"""
    (?:
        `[^`\n]+`                           # inline code `...`
      | \$(?!\$)(?:\\.|[^$\\\n])+\$         # inline math $...$
      | [^\s$`]*\]\([^)\n]+\)               # closing word of link + ](url) kept unbroken
      | [^\s$`]                             # single non-whitespace char
    )+
    """,
    re.VERBOSE,
)

LIST_MARKER_RE = re.compile(r"^(\s*(?:[-*+]|\d+\.)\s+)(.*)$")
BLOCKQUOTE_RE = re.compile(r"^(\s*>\s?)(.*)$")
DANGEROUS_LINE_START_RE = re.compile(r"^(?:[-*+]|#+|\d+\.|>)$")
ATTR_RE = re.compile(r"""(\S+="[^"]*"|\S+='[^']*'|\S+=\{[^}]*\}|\S+)""")


def tokenize_prose(text: str) -> list[str]:
    return [m.group(0) for m in ATOMIC_WORD_RE.finditer(text)]


def wrap_tokens(tokens: list[str], first_prefix: str, next_prefix: str, width: int) -> list[str]:
    if not tokens:
        return [first_prefix.rstrip()]
    lines: list[str] = []
    cur_prefix = first_prefix
    cur_tokens: list[str] = []
    cur_len = len(cur_prefix)

    for tok in tokens:
        sep = 0 if not cur_tokens else 1
        would_exceed = cur_tokens and (cur_len + sep + len(tok) > width)
        # Never start a wrapped continuation line with a bare '-', '*', '+', '>', or '1.' token
        if would_exceed and DANGEROUS_LINE_START_RE.match(tok) and len(cur_tokens) > 1:
            carry = cur_tokens.pop()
            lines.append(cur_prefix + " ".join(cur_tokens))
            cur_prefix = next_prefix
            cur_tokens = [carry, tok]
            cur_len = len(cur_prefix) + len(carry) + 1 + len(tok)
        elif would_exceed and not DANGEROUS_LINE_START_RE.match(tok):
            lines.append(cur_prefix + " ".join(cur_tokens))
            cur_prefix = next_prefix
            cur_tokens = [tok]
            cur_len = len(cur_prefix) + len(tok)
        else:
            cur_tokens.append(tok)
            cur_len += sep + len(tok)

    if cur_tokens:
        lines.append(cur_prefix + " ".join(cur_tokens))
    return lines


def tag_closed_on_line(text: str) -> bool:
    """Returns True if an opening '<...' tag closes with '>' outside quotes/braces."""
    in_dq = False
    in_sq = False
    brace_depth = 0
    for ch in text:
        if ch == '"' and not in_sq and brace_depth == 0:
            in_dq = not in_dq
        elif ch == "'" and not in_dq and brace_depth == 0:
            in_sq = not in_sq
        elif not in_dq and not in_sq:
            if ch == "{":
                brace_depth += 1
            elif ch == "}" and brace_depth > 0:
                brace_depth -= 1
            elif ch == ">" and brace_depth == 0:
                return True
    return False


def format_single_html_line(line: str, width: int) -> list[str]:
    if len(line) <= width:
        return [line]

    indent = line[: len(line) - len(line.lstrip(" "))]
    stripped = line.strip()

    m_cap = re.match(r"^<figcaption>([\s\S]+)</figcaption>$", stripped)
    if m_cap:
        inner = m_cap.group(1).strip()
        inner_lines = wrap_tokens(tokenize_prose(inner), indent + "  ", indent + "  ", width)
        return [f"{indent}<figcaption>", *inner_lines, f"{indent}</figcaption>"]

    m_img = re.match(r"^<img\s+(.+?)\s*(/?)>$", stripped)
    if m_img:
        attrs = ATTR_RE.findall(m_img.group(1))
        closing = "/>" if m_img.group(2) else ">"
        attr_indent = indent + "  "
        return [f"{indent}<img", *(f"{attr_indent}{a}" for a in attrs), f"{indent}{closing}"]

    return [line]


def is_special_line(line: str) -> bool:
    s = line.lstrip()
    if not s:
        return True
    if s.startswith(("#", "|", "$$", "```", "~~~", "import ", "export ")):
        return True
    if re.match(r"^[-*_]{3,}\s*$", s):
        return True
    if s.startswith("<") or s.startswith("{/*"):
        return True
    return False


def format_mdx(content: str, width: int = DEFAULT_WIDTH) -> str:
    lines = content.splitlines()
    out: list[str] = []
    i = 0
    n = len(lines)

    # 1. YAML frontmatter
    if n > 0 and lines[0].strip() == "---":
        out.append(lines[0])
        i = 1
        while i < n:
            line = lines[i]
            if line.strip() == "---":
                out.append(line)
                i += 1
                break
            if line.startswith("description:") and len(line) > width:
                val = line[len("description:") :].strip()
                if not val.startswith((">", "|", '"', "'")):
                    out.append("description: >-")
                    out.extend(wrap_tokens(tokenize_prose(val), "  ", "  ", width))
                    i += 1
                    continue
            out.append(line)
            i += 1

    in_code = False
    code_fence = ""
    in_math = False

    while i < n:
        line = lines[i]
        stripped = line.strip()

        # Fenced code blocks
        if not in_math:
            m_fence = re.match(r"^(\s*)(`{3,}|~{3,})", line)
            if m_fence:
                fence = m_fence.group(2)
                if not in_code:
                    in_code = True
                    code_fence = fence[0] * len(fence)
                    out.append(line)
                    i += 1
                    continue
                elif stripped.startswith(code_fence):
                    in_code = False
                    code_fence = ""
                    out.append(line)
                    i += 1
                    continue
        if in_code:
            out.append(line)
            i += 1
            continue

        # Display math $$ ... $$
        if stripped.startswith("$$"):
            if stripped == "$$" or (not in_math and not stripped.endswith("$$")):
                in_math = not in_math
            out.append(line)
            i += 1
            continue
        if in_math:
            if stripped.endswith("$$"):
                in_math = False
            out.append(line)
            i += 1
            continue

        # Multi-line <figcaption>...</figcaption>
        if stripped == "<figcaption>":
            cap_indent = line[: len(line) - len(line.lstrip(" "))]
            cap_parts: list[str] = []
            j = i + 1
            while j < n and lines[j].strip() != "</figcaption>":
                cap_parts.append(lines[j].strip())
                j += 1
            if j < n and lines[j].strip() == "</figcaption>":
                joined = " ".join(p for p in cap_parts if p)
                out.append(f"{cap_indent}<figcaption>")
                out.extend(wrap_tokens(tokenize_prose(joined), cap_indent + "  ", cap_indent + "  ", width))
                out.append(f"{cap_indent}</figcaption>")
                i = j + 1
                continue

        # Multi-line JSX / HTML opening tag <tag ... \n ... >
        if line.lstrip().startswith("<") and not line.lstrip().startswith("<!--"):
            if not tag_closed_on_line(line.lstrip()):
                out.append(line.rstrip())
                i += 1
                while i < n:
                    out.append(lines[i].rstrip())
                    closed = tag_closed_on_line(lines[i])
                    i += 1
                    if closed:
                        break
                continue
            out.extend(format_single_html_line(line.rstrip(), width))
            i += 1
            continue

        # Other special single lines
        if is_special_line(line):
            out.append(line.rstrip())
            i += 1
            continue

        # Blockquote
        m_bq = BLOCKQUOTE_RE.match(line)
        if m_bq:
            prefix = m_bq.group(1)
            parts = [m_bq.group(2).strip()]
            i += 1
            while i < n:
                m_next = BLOCKQUOTE_RE.match(lines[i])
                if not m_next or not m_next.group(2).strip() or is_special_line(m_next.group(2)):
                    break
                parts.append(m_next.group(2).strip())
                i += 1
            out.extend(wrap_tokens(tokenize_prose(" ".join(parts)), prefix, prefix, width))
            continue

        # Bullet or numbered list item
        m_list = LIST_MARKER_RE.match(line)
        if m_list:
            first_prefix = m_list.group(1)
            cont_prefix = " " * len(first_prefix)
            parts = [m_list.group(2).strip()]
            i += 1
            while i < n:
                nxt = lines[i]
                if not nxt.strip() or is_special_line(nxt) or LIST_MARKER_RE.match(nxt) or BLOCKQUOTE_RE.match(nxt):
                    break
                if nxt.startswith(cont_prefix) or not nxt.startswith(" "):
                    parts.append(nxt.strip())
                    i += 1
                else:
                    break
            out.extend(wrap_tokens(tokenize_prose(" ".join(parts)), first_prefix, cont_prefix, width))
            continue

        # Regular or indented prose paragraph
        indent = line[: len(line) - len(line.lstrip(" "))]
        parts = [stripped]
        i += 1
        while i < n:
            nxt = lines[i]
            nxt_indent = nxt[: len(nxt) - len(nxt.lstrip(" "))]
            if (
                not nxt.strip()
                or is_special_line(nxt)
                or LIST_MARKER_RE.match(nxt)
                or BLOCKQUOTE_RE.match(nxt)
                or nxt_indent != indent
            ):
                break
            parts.append(nxt.strip())
            i += 1
        out.extend(wrap_tokens(tokenize_prose(" ".join(parts)), indent, indent, width))

    return "\n".join(out) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="+", type=Path, help="MDX files to format in place")
    parser.add_argument("--width", type=int, default=DEFAULT_WIDTH, help="Target max line width (default: 100)")
    parser.add_argument("--check", action="store_true", help="Exit nonzero if any file would change")
    args = parser.parse_args()

    changed = False
    for path in args.files:
        if not path.is_file():
            continue
        original = path.read_text(encoding="utf-8")
        formatted = format_mdx(original, width=args.width)
        if formatted != original:
            changed = True
            if not args.check:
                path.write_text(formatted, encoding="utf-8")
                print(f"formatted {path}")

    return 1 if (args.check and changed) else 0


if __name__ == "__main__":
    sys.exit(main())
