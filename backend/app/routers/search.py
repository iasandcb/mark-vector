from fastapi import APIRouter, HTTPException, Query

from ..search import SearchScopeError, search_documents

router = APIRouter(prefix="/api", tags=["search"])


@router.get("/search")
def search(
    q: str = "",
    project: str | None = None,
    session: str | None = None,
    limit: int = Query(40, ge=1, le=100),
):
    """Search the text of documents shown in the tree.

    `project` limits the scan to one project. `session` limits it to one
    folder of that project and is only valid together with `project`.
    The same session cookie as the other read APIs is required when sign-in
    is configured (see AuthMiddleware).
    """
    try:
        return search_documents(q, project_id=project, session_id=session, limit=limit)
    except SearchScopeError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
