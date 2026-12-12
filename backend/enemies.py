from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from db import query, where

router = APIRouter(prefix="/enemies", tags=["enemies"])


@router.get("")
def list_enemies(
    world_id: Optional[int] = None,
    enemy_type: Optional[str] = Query(None, alias="type"),
    min_level: Optional[int] = None,
    q: Optional[str] = Query(None, description="Name search"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    clauses, params = [], []
    if world_id is not None:
        clauses.append("e.world_id = ?")
        params.append(world_id)
    if enemy_type:
        clauses.append("e.type = ?")
        params.append(enemy_type)
    if min_level is not None:
        clauses.append("e.level >= ?")
        params.append(min_level)
    if q:
        clauses.append("e.name LIKE ?")
        params.append(f"%{q}%")

    return query(
        """
        SELECT e.enemy_id, e.name, e.type, e.level, e.world_id, w.name AS world
        FROM dbo.enemy e
        JOIN dbo.world w ON w.world_id = e.world_id
        """
        + where(clauses)
        + " ORDER BY e.level DESC, e.name OFFSET ? ROWS FETCH NEXT ? ROWS ONLY",
        *params,
        offset,
        limit,
    )


@router.get("/{enemy_id}")
def get_enemy(enemy_id: int):
    rows = query(
        """
        SELECT e.enemy_id, e.name, e.type, e.level, e.world_id, w.name AS world,
               (SELECT COUNT(*) FROM dbo.character_enemy_kill k
                WHERE k.enemy_id = e.enemy_id) AS times_killed
        FROM dbo.enemy e
        JOIN dbo.world w ON w.world_id = e.world_id
        WHERE e.enemy_id = ?
        """,
        enemy_id,
    )
    if not rows:
        raise HTTPException(404, "Enemy not found")
    return rows[0]