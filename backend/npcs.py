from typing import Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from db import execute, insert_returning_id, query, where

router = APIRouter(prefix="/npcs", tags=["npcs"])


class NpcIn(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    location: str = Field(min_length=1, max_length=80)


@router.get("")
def list_npcs(
    q: Optional[str] = Query(None, description="Name or location search"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    clauses, params = [], []
    if q:
        clauses.append("(n.name LIKE ? OR n.location LIKE ?)")
        params += [f"%{q}%", f"%{q}%"]

    return query(
        """
        SELECT n.npc_id, n.name, n.location,
               (SELECT COUNT(*) FROM dbo.quest qu
                WHERE qu.npc_id = n.npc_id) AS quest_count,
               top_rel.top_ally,
               top_rel.top_relation
        FROM dbo.npc n
        OUTER APPLY (
            SELECT TOP 1 c.name AS top_ally, cn.relation_level AS top_relation
            FROM dbo.character_npc cn
            JOIN dbo.game_character c ON c.character_id = cn.character_id
            WHERE cn.npc_id = n.npc_id
            ORDER BY cn.relation_level DESC, c.name
        ) top_rel
        """
        + where(clauses)
        + " ORDER BY n.name OFFSET ? ROWS FETCH NEXT ? ROWS ONLY",
        *params,
        offset,
        limit,
    )


@router.get("/{npc_id}")
def get_npc(npc_id: int):
    npcs = query(
        "SELECT npc_id, name, location FROM dbo.npc WHERE npc_id = ?", npc_id
    )
    if not npcs:
        raise HTTPException(404, "NPC not found")

    quests = query(
        """
        SELECT quest_id, title, exp, level_req
        FROM dbo.quest
        WHERE npc_id = ?
        ORDER BY level_req, title
        """,
        npc_id,
    )
    relations = query(
        """
        SELECT TOP 10 c.character_id, c.name AS character_name, cn.relation_level
        FROM dbo.character_npc cn
        JOIN dbo.game_character c ON c.character_id = cn.character_id
        WHERE cn.npc_id = ?
        ORDER BY cn.relation_level DESC, c.name
        """,
        npc_id,
    )
    return {"npc": npcs[0], "quests": quests, "relations": relations}


@router.post("", status_code=201)
def create_npc(body: NpcIn):
    new_id = insert_returning_id(
        "INSERT INTO dbo.npc (name, location) VALUES (?, ?)",
        body.name,
        body.location,
    )
    return query(
        "SELECT npc_id, name, location FROM dbo.npc WHERE npc_id = ?",
        new_id,
    )[0]


@router.put("/{npc_id}")
def update_npc(npc_id: int, body: NpcIn):
    changed = execute(
        "UPDATE dbo.npc SET name = ?, location = ? WHERE npc_id = ?",
        body.name,
        body.location,
        npc_id,
    )
    if changed == 0:
        raise HTTPException(404, "NPC not found")
    return query(
        "SELECT npc_id, name, location FROM dbo.npc WHERE npc_id = ?",
        npc_id,
    )[0]


@router.delete("/{npc_id}", status_code=204)
def delete_npc(npc_id: int):
    deleted = execute("DELETE FROM dbo.npc WHERE npc_id = ?", npc_id)
    if deleted == 0:
        raise HTTPException(404, "NPC not found")