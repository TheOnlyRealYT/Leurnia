from typing import Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from db import execute, insert_returning_id, query, where

router = APIRouter(prefix="/loot", tags=["loot"])


class LootIn(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    type: str = Field(min_length=1, max_length=30)
    level_req: int = Field(default=1, ge=1)
    damage: int = Field(default=0, ge=0)
    buff: Optional[str] = Field(default=None, max_length=100)


@router.get("")
def list_loot(
    loot_type: Optional[str] = Query(None, alias="type"),
    max_level_req: Optional[int] = Query(
        None, description="Items a character of this level can own"
    ),
    min_damage: Optional[int] = None,
    q: Optional[str] = Query(None, description="Name search"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    clauses, params = [], []
    if loot_type:
        clauses.append("l.type = ?")
        params.append(loot_type)
    if max_level_req is not None:
        clauses.append("l.level_req <= ?")
        params.append(max_level_req)
    if min_damage is not None:
        clauses.append("l.damage >= ?")
        params.append(min_damage)
    if q:
        clauses.append("l.name LIKE ?")
        params.append(f"%{q}%")

    return query(
        """
        SELECT l.loot_id, l.name, l.type, l.level_req, l.damage, l.buff,
               (SELECT COUNT(*) FROM dbo.character_loot cl
                WHERE cl.loot_id = l.loot_id) AS owners
        FROM dbo.loot l
        """
        + where(clauses)
        + " ORDER BY l.level_req, l.name OFFSET ? ROWS FETCH NEXT ? ROWS ONLY",
        *params,
        offset,
        limit,
    )


@router.get("/{loot_id}")
def get_loot(loot_id: int):
    items = query(
        """
        SELECT loot_id, name, type, level_req, damage, buff
        FROM dbo.loot
        WHERE loot_id = ?
        """,
        loot_id,
    )
    if not items:
        raise HTTPException(404, "Loot not found")

    owners = query(
        """
        SELECT c.character_id, c.name, c.level
        FROM dbo.character_loot cl
        JOIN dbo.game_character c ON c.character_id = cl.character_id
        WHERE cl.loot_id = ?
        ORDER BY c.name
        """,
        loot_id,
    )
    return {**items[0], "owners": owners}


@router.post("", status_code=201)
def create_loot(body: LootIn):
    new_id = insert_returning_id(
        """
        INSERT INTO dbo.loot (name, type, level_req, damage, buff)
        VALUES (?, ?, ?, ?, ?)
        """,
        body.name,
        body.type,
        body.level_req,
        body.damage,
        body.buff,
    )
    return query(
        "SELECT loot_id, name, type, level_req, damage, buff FROM dbo.loot WHERE loot_id = ?",
        new_id,
    )[0]


@router.put("/{loot_id}")
def update_loot(loot_id: int, body: LootIn):
    changed = execute(
        """
        UPDATE dbo.loot
        SET name = ?, type = ?, level_req = ?, damage = ?, buff = ?
        WHERE loot_id = ?
        """,
        body.name,
        body.type,
        body.level_req,
        body.damage,
        body.buff,
        loot_id,
    )
    if changed == 0:
        raise HTTPException(404, "Loot not found")
    return query(
        "SELECT loot_id, name, type, level_req, damage, buff FROM dbo.loot WHERE loot_id = ?",
        loot_id,
    )[0]


@router.delete("/{loot_id}", status_code=204)
def delete_loot(loot_id: int):
    deleted = execute("DELETE FROM dbo.loot WHERE loot_id = ?", loot_id)
    if deleted == 0:
        raise HTTPException(404, "Loot not found")