"""Full-text search over the Markdown documents the tree shows.

Documents are individual files under data/projects/<id>/conversations/<id>/.
A personal workspace is small enough that reading those files on each query
stays current without a separate index. system.md (folder, project, and
global prompts) is not a document row, so it is not searched.
"""

import unicodedata
from urllib.parse import quote, urlencode

from . import storage

DEFAULT_LIMIT = 40
MAX_LIMIT = 100
MAX_QUERY_CHARS = 200
MAX_MATCHES_PER_FILE = 8
MAX_FILE_BYTES = 8_000_000
SNIPPET_RADIUS = 72


class SearchScopeError(ValueError):
    """session was given without the project it belongs to."""


def _safe_id(value: str) -> bool:
    if not value or value in {".", ".."}:
        return False
    return "/" not in value and "\\" not in value and "\x00" not in value


def _collapse(text: str) -> str:
    return " ".join(text.split())


def _match_spans(content: str, needle: str):
    """Yield (start, end) into NFC `content` for a case-insensitive needle.

    casefold can change length (ß → ss), so each folded character remembers
    the original index it came from. Hangul has no case; NFC still lets a
    composed syllable match the same syllable written as jamo.
    """
    needle_folded = needle.casefold()
    if not needle_folded:
        return
    origin: list[int] = []
    folded_parts: list[str] = []
    for index, char in enumerate(content):
        folded = char.casefold()
        if not folded:
            continue
        folded_parts.append(folded)
        origin.extend([index] * len(folded))
    folded = "".join(folded_parts)
    start = 0
    needle_len = len(needle_folded)
    while True:
        found = folded.find(needle_folded, start)
        if found < 0:
            return
        end_folded = found + needle_len - 1
        if end_folded >= len(origin):
            return
        yield origin[found], origin[end_folded] + 1
        start = found + needle_len


def _snippet(content: str, start: int, end: int) -> dict:
    before = _collapse(content[max(0, start - SNIPPET_RADIUS) : start])
    match = _collapse(content[start:end])
    after = _collapse(content[end : end + SNIPPET_RADIUS])
    prefix = "…" if start > 0 else ""
    suffix = "…" if end < len(content) else ""
    snippet = f"{prefix}{before}{match}{after}{suffix}"
    match_start = len(prefix) + len(before)
    return {
        "snippet": snippet,
        "match_start": match_start,
        "match_end": match_start + len(match),
    }


def _folder_path(by_id: dict, conv_id: str) -> str:
    parts: list[str] = []
    seen: set[str] = set()
    current = conv_id
    while current and current not in seen and current in by_id:
        seen.add(current)
        parts.append(by_id[current]["title"])
        current = by_id[current].get("parent_id")
    parts.reverse()
    return " / ".join(parts)


def _read_text(path) -> str | None:
    try:
        if path.stat().st_size > MAX_FILE_BYTES:
            return None
        return path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError):
        return None


def _href(project_id: str, session_id: str, filename: str) -> str:
    return "/?" + urlencode(
        {"project": project_id, "session": session_id, "file": filename},
        quote_via=quote,
    )


def search_documents(
    query: str,
    *,
    project_id: str | None = None,
    session_id: str | None = None,
    limit: int = DEFAULT_LIMIT,
) -> dict:
    """Search document text. Optional project, and optional folder inside it.

    `session_id` is one folder (one conversation). Nested folders are their
    own sessions, so they are included only when the scope is the project
    or each folder is searched on its own. `session_id` without `project_id`
    is rejected: folder ids live under a project.
    """
    if session_id and not project_id:
        raise SearchScopeError("session requires project")
    if project_id is not None and not _safe_id(project_id):
        raise FileNotFoundError("Project not found")
    if session_id is not None and not _safe_id(session_id):
        raise FileNotFoundError("Folder not found")

    query = unicodedata.normalize("NFC", (query or "")).strip()
    if len(query) > MAX_QUERY_CHARS:
        query = query[:MAX_QUERY_CHARS]
    limit = max(1, min(int(limit), MAX_LIMIT))
    scope = {"project": project_id, "session": session_id}

    projects = storage.list_projects()
    if project_id is not None:
        projects = [project for project in projects if project["id"] == project_id]
        if not projects:
            raise FileNotFoundError("Project not found")
    projects.sort(key=lambda project: project["title"].casefold())

    # Resolve folders before the empty-query return so a bad id is a 404
    # even when there is nothing to scan.
    scoped: list[tuple] = []
    for project in projects:
        conversations = storage.list_conversations(project["id"])
        by_id = {conv["id"]: conv for conv in conversations}
        if session_id is not None:
            if session_id not in by_id:
                raise FileNotFoundError("Folder not found")
            conversations = [by_id[session_id]]
        conversations.sort(key=lambda conv: _folder_path(by_id, conv["id"]).casefold())
        scoped.append((project, by_id, conversations))

    if not query:
        return {"query": query, "scope": scope, "results": [], "truncated": False}

    results: list[dict] = []
    truncated = False
    done = False
    for project, by_id, conversations in scoped:
        for conv in conversations:
            paths = storage.conversation_markdown_paths(project["id"], conv["id"])
            folder_path = _folder_path(by_id, conv["id"])
            for path in paths:
                text = _read_text(path)
                if not text:
                    continue
                content = unicodedata.normalize("NFC", text)
                spans = list(_match_spans(content, query))
                if len(spans) > MAX_MATCHES_PER_FILE:
                    truncated = True
                    spans = spans[:MAX_MATCHES_PER_FILE]
                for start, end in spans:
                    if len(results) >= limit:
                        truncated = True
                        done = True
                        break
                    snippet = _snippet(content, start, end)
                    results.append(
                        {
                            "project_id": project["id"],
                            "project_title": project["title"],
                            "session_id": conv["id"],
                            "session_title": conv["title"],
                            "folder_path": folder_path,
                            "filename": path.name,
                            "snippet": snippet["snippet"],
                            "match_start": snippet["match_start"],
                            "match_end": snippet["match_end"],
                            "href": _href(project["id"], conv["id"], path.name),
                        }
                    )
                if done:
                    break
            if done:
                break
        if done:
            break

    return {"query": query, "scope": scope, "results": results, "truncated": truncated}
