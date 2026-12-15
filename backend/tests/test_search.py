import time
import unicodedata
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient

from app import auth, storage
from app.config import settings
from app.main import app
from app.search import MAX_MATCHES_PER_FILE


@pytest.fixture
def data(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "data_dir", str(tmp_path))
    monkeypatch.setattr(settings, "app_passcode", None)
    monkeypatch.setattr(settings, "google_client_id", None)
    monkeypatch.setattr(settings, "google_client_secret", None)
    return tmp_path


@pytest.fixture
def client():
    return TestClient(app)


def _write(project_id, conv_id, text, filename=None):
    if filename is None:
        filename = storage.create_draft(project_id, conv_id)["filename"]
    else:
        storage.save_document(project_id, conv_id, filename, "")
    storage.save_document(project_id, conv_id, filename, text)
    return filename


def _library():
    math = storage.create_project("수학 노트")
    parent = storage.create_conversation(math["id"], "선형대수")
    child = storage.create_conversation(math["id"], "연습", parent_id=parent["id"])
    sibling = storage.create_conversation(math["id"], "해석학")
    parent_file = _write(math["id"], parent["id"], "앞에서 Hello 한글검색 이 폴더 뒤에서\n다음 줄에 a.b 와 axb")
    child_file = _write(math["id"], child["id"], "자식 폴더에만 있는 고유어")
    sibling_file = _write(math["id"], sibling["id"], "형제 폴더의 다른 문장")
    storage.save_document(math["id"], parent["id"], "system.md", "폴더시스템전용단어")
    storage.save_project_system_prompt(math["id"], "프로젝트시스템전용단어")

    other = storage.create_project("다른 프로젝트")
    other_folder = storage.create_conversation(other["id"], "메모")
    other_file = _write(other["id"], other_folder["id"], "다른 프로젝트의 한글검색")
    return {
        "math": math,
        "parent": parent,
        "child": child,
        "sibling": sibling,
        "parent_file": parent_file,
        "child_file": child_file,
        "sibling_file": sibling_file,
        "other": other,
        "other_folder": other_folder,
        "other_file": other_file,
    }


def _hit(body, filename, project_id):
    return next(
        row
        for row in body["results"]
        if row["filename"] == filename and row["project_id"] == project_id
    )


def test_search_finds_korean_and_ignores_case_across_projects(data, client):
    lib = _library()
    res = client.get("/api/search", params={"q": "한글검색"})
    assert res.status_code == 200
    body = res.json()
    assert body["scope"] == {"project": None, "session": None}
    assert body["truncated"] is False
    files = {(row["project_id"], row["filename"]) for row in body["results"]}
    assert (lib["math"]["id"], lib["parent_file"]) in files
    assert (lib["other"]["id"], lib["other_file"]) in files
    assert all(row["filename"] != "system.md" for row in body["results"])
    assert all("시스템전용" not in row["snippet"] for row in body["results"])

    folded = client.get("/api/search", params={"q": "HELLO"})
    assert folded.status_code == 200
    row = _hit(folded.json(), lib["parent_file"], lib["math"]["id"])
    assert row["snippet"][row["match_start"] : row["match_end"]] == "Hello"
    assert row["project_title"] == "수학 노트"
    assert row["session_title"] == "선형대수"
    assert row["folder_path"] == "선형대수"
    href = parse_qs(urlsplit(row["href"]).query)
    assert href["project"] == [lib["math"]["id"]]
    assert href["session"] == [lib["parent"]["id"]]
    assert href["file"] == [lib["parent_file"]]


def test_literal_query_snippet_and_empty_query(data, client):
    lib = _library()
    dotted = client.get("/api/search", params={"q": "a.b"}).json()
    snippets = [row["snippet"] for row in dotted["results"]]
    assert any("a.b" in snippet for snippet in snippets)
    assert all("axb" not in row["snippet"][row["match_start"] : row["match_end"]] for row in dotted["results"])

    long = "가" * 400 + "목표어" + "나" * 400
    _write(lib["math"]["id"], lib["parent"]["id"], long)
    found = client.get("/api/search", params={"q": "목표어"}).json()["results"]
    row = next(item for item in found if "목표어" in item["snippet"])
    assert row["snippet"][row["match_start"] : row["match_end"]] == "목표어"
    assert len(row["snippet"]) < 400
    assert row["snippet"].startswith("…") and row["snippet"].endswith("…")

    nfd = unicodedata.normalize("NFD", "한글")
    _write(lib["other"]["id"], lib["other_folder"]["id"], f"분해 {nfd} 끝")
    composed = client.get("/api/search", params={"q": "한글"}).json()
    assert any(item["project_id"] == lib["other"]["id"] and "분해" in item["snippet"] for item in composed["results"])

    empty = client.get("/api/search", params={"q": "   "})
    assert empty.status_code == 200
    assert empty.json()["results"] == []
    assert empty.json()["truncated"] is False


def test_two_matches_in_one_file_are_separate_snippets(data, client):
    project = storage.create_project("twice")
    folder = storage.create_conversation(project["id"], "notes")
    _write(project["id"], folder["id"], "alpha then alpha")
    body = client.get("/api/search", params={"q": "alpha"}).json()
    assert len(body["results"]) == 2
    assert [row["snippet"][row["match_start"] : row["match_end"]] for row in body["results"]] == ["alpha", "alpha"]
    assert body["results"][0]["match_start"] < body["results"][1]["match_start"]


def test_project_and_session_scope(data, client):
    lib = _library()
    math = lib["math"]["id"]
    parent = lib["parent"]["id"]
    child = lib["child"]["id"]

    project_only = client.get("/api/search", params={"q": "폴더", "project": math})
    assert project_only.status_code == 200
    body = project_only.json()
    assert body["scope"] == {"project": math, "session": None}
    by_session = {row["session_id"]: row for row in body["results"]}
    assert parent in by_session
    assert child in by_session
    assert lib["sibling"]["id"] in by_session
    assert lib["other_folder"]["id"] not in by_session
    assert by_session[child]["folder_path"] == "선형대수 / 연습"
    assert by_session[child]["project_id"] == math

    folder_only = client.get("/api/search", params={"q": "폴더", "project": math, "session": parent})
    assert folder_only.status_code == 200
    scoped = folder_only.json()
    assert scoped["scope"] == {"project": math, "session": parent}
    assert {row["session_id"] for row in scoped["results"]} == {parent}
    assert scoped["results"][0]["snippet"][scoped["results"][0]["match_start"] : scoped["results"][0]["match_end"]] == "폴더"

    child_only = client.get(
        "/api/search", params={"q": "고유어", "project": math, "session": child}
    ).json()
    assert len(child_only["results"]) == 1
    assert child_only["results"][0]["filename"] == lib["child_file"]

    missing_child = client.get(
        "/api/search", params={"q": "고유어", "project": math, "session": parent}
    ).json()
    assert missing_child["results"] == []


def test_scope_errors_and_result_cap(data, client):
    lib = _library()
    assert client.get("/api/search", params={"q": "한글", "session": lib["parent"]["id"]}).status_code == 400
    assert client.get("/api/search", params={"q": "한글", "project": "missing"}).status_code == 404
    assert client.get(
        "/api/search",
        params={"q": "한글", "project": lib["math"]["id"], "session": lib["other_folder"]["id"]},
    ).status_code == 404
    assert client.get("/api/search", params={"q": "한글", "project": "../secret"}).status_code == 404
    assert client.get("/api/search", params={"q": "x", "limit": 0}).status_code == 422

    project = storage.create_project("cap")
    folder = storage.create_conversation(project["id"], "many")
    _write(project["id"], folder["id"], " ".join(["반복"] * (MAX_MATCHES_PER_FILE + 3)))
    capped = client.get("/api/search", params={"q": "반복", "project": project["id"], "limit": 3})
    assert capped.status_code == 200
    body = capped.json()
    assert len(body["results"]) == 3
    assert body["truncated"] is True

    per_file = client.get(
        "/api/search",
        params={"q": "반복", "project": project["id"], "limit": 100},
    ).json()
    assert len(per_file["results"]) == MAX_MATCHES_PER_FILE
    assert per_file["truncated"] is True


def test_search_follows_read_auth(data, client, monkeypatch):
    _library()
    monkeypatch.setattr(settings, "app_passcode", "1234")
    monkeypatch.setattr(settings, "google_client_id", None)
    blocked = client.get("/api/search", params={"q": "한글"})
    assert blocked.status_code == 401
    session = auth._sign_session({"email": None, "exp": time.time() + 3600})
    client.cookies.set(auth.SESSION_COOKIE, session)
    allowed = client.get("/api/search", params={"q": "한글"})
    assert allowed.status_code == 200
    assert allowed.json()["results"]
