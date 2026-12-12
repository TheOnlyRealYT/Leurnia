from typing import Optional

import pyodbc
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from db import execute, insert_returning_id, query, where

router = APIRouter(prefix="/enemies", tags=["enemies"])


class EnemyIn(BaseModel):
    world_id: int
    name: str = Field(min_length=1, max_length=50)
    type: str = Field(min_length=1, max_length=30)
    level: int = Field(ge=1)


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


@router.post("", status_code=201)
def create_enemy(body: EnemyIn):
    try:
        new_id = insert_returning_id(
            "INSERT INTO dbo.enemy (world_id, name, type, level) VALUES (?, ?, ?, ?)",
            body.world_id,
            body.name,
            body.type,
            body.level,
        )
    except pyodbc.IntegrityError:
        raise HTTPException(400, "Invalid world_id")
    return get_enemy(new_id)


@router.put("/{enemy_id}")
def update_enemy(enemy_id: int, body: EnemyIn):
    try:
        changed = execute(
            """
            UPDATE dbo.enemy
            SET world_id = ?, name = ?, type = ?, level = ?
            WHERE enemy_id = ?
            """,
            body.world_id,
            body.name,
            body.type,
            body.level,
            enemy_id,
        )
    except pyodbc.IntegrityError:
        raise HTTPException(400, "Invalid world_id")
    if changed == 0:
        raise HTTPException(404, "Enemy not found")
    return get_enemy(enemy_id)


@router.delete("/{enemy_id}", status_code=204)
def delete_enemy(enemy_id: int):
    deleted = execute("DELETE FROM dbo.enemy WHERE enemy_id = ?", enemy_id)
    if deleted == 0:
        raise HTTPException(404, "Enemy not found")