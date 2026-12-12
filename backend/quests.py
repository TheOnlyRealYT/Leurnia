from typing import Optional

import pyodbc
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from db import execute, insert_returning_id, query, where

router = APIRouter(prefix="/quests", tags=["quests"])


class QuestIn(BaseModel):
    npc_id: int
    title: str = Field(min_length=1, max_length=80)
    exp: int = Field(ge=0)
    level_req: int = Field(default=1, ge=1)


class QuestLootIn(BaseModel):
    loot_id: int


@router.get("")
def list_quests(
    npc_id: Optional[int] = None,
    min_level_req: Optional[int] = None,
    max_level_req: Optional[int] = Query(
        None, description="Quests a character of this level can start"
    ),
    q: Optional[str] = Query(None, description="Title search"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    clauses, params = [], []
    if npc_id is not None:
        clauses.append("qu.npc_id = ?")
        params.append(npc_id)
    if min_level_req is not None:
        clauses.append("qu.level_req >= ?")
        params.append(min_level_req)
    if max_level_req is not None:
        clauses.append("qu.level_req <= ?")
        params.append(max_level_req)
    if q:
        clauses.append("qu.title LIKE ?")
        params.append(f"%{q}%")

    return query(
        """
        SELECT qu.quest_id, qu.title, qu.exp, qu.level_req,
               qu.npc_id, n.name AS giver
        FROM dbo.quest qu
        JOIN dbo.npc n ON n.npc_id = qu.npc_id
        """
        + where(clauses)
        + " ORDER BY qu.level_req, qu.title OFFSET ? ROWS FETCH NEXT ? ROWS ONLY",
        *params,
        offset,
        limit,
    )


@router.get("/{quest_id}")
def get_quest(quest_id: int):
    quests = query(
        """
        SELECT qu.quest_id, qu.title, qu.exp, qu.level_req,
               qu.npc_id, n.name AS giver, n.location AS giver_location
        FROM dbo.quest qu
        JOIN dbo.npc n ON n.npc_id = qu.npc_id
        WHERE qu.quest_id = ?
        """,
        quest_id,
    )
    if not quests:
        raise HTTPException(404, "Quest not found")

    rewards = query(
        """
        SELECT l.loot_id, l.name, l.type, l.level_req, l.damage, l.buff
        FROM dbo.quest_loot ql
        JOIN dbo.loot l ON l.loot_id = ql.loot_id
        WHERE ql.quest_id = ?
        ORDER BY l.name
        """,
        quest_id,
    )
    completed_by = query(
        """
        SELECT c.character_id, c.name, c.level, cq.completed_at
        FROM dbo.character_quest cq
        JOIN dbo.game_character c ON c.character_id = cq.character_id
        WHERE cq.quest_id = ? AND cq.completed_at IS NOT NULL
        ORDER BY cq.completed_at DESC
        """,
        quest_id,
    )
    return {**quests[0], "rewards": rewards, "completed_by": completed_by}


@router.post("", status_code=201)
def create_quest(body: QuestIn):
    try:
        new_id = insert_returning_id(
            """
            INSERT INTO dbo.quest (npc_id, title, exp, level_req)
            VALUES (?, ?, ?, ?)
            """,
            body.npc_id,
            body.title,
            body.exp,
            body.level_req,
        )
    except pyodbc.IntegrityError:
        raise HTTPException(400, "Invalid npc_id")
    return get_quest(new_id)


@router.put("/{quest_id}")
def update_quest(quest_id: int, body: QuestIn):
    try:
        changed = execute(
            """
            UPDATE dbo.quest
            SET npc_id = ?, title = ?, exp = ?, level_req = ?
            WHERE quest_id = ?
            """,
            body.npc_id,
            body.title,
            body.exp,
            body.level_req,
            quest_id,
        )
    except pyodbc.IntegrityError:
        raise HTTPException(400, "Invalid npc_id")
    if changed == 0:
        raise HTTPException(404, "Quest not found")
    return get_quest(quest_id)


@router.delete("/{quest_id}", status_code=204)
def delete_quest(quest_id: int):
    deleted = execute("DELETE FROM dbo.quest WHERE quest_id = ?", quest_id)
    if deleted == 0:
        raise HTTPException(404, "Quest not found")


# ---- Quest reward loot (quest_loot) --------------------------------------

@router.get("/{quest_id}/rewards")
def list_quest_rewards(quest_id: int):
    if not query("SELECT 1 AS found FROM dbo.quest WHERE quest_id = ?", quest_id):
        raise HTTPException(404, "Quest not found")
    return query(
        """
        SELECT l.loot_id, l.name, l.type, l.level_req, l.damage, l.buff
        FROM dbo.quest_loot ql
        JOIN dbo.loot l ON l.loot_id = ql.loot_id
        WHERE ql.quest_id = ?
        ORDER BY l.name
        """,
        quest_id,
    )


@router.post("/{quest_id}/rewards", status_code=201)
def add_quest_reward(quest_id: int, body: QuestLootIn):
    if not query("SELECT 1 AS found FROM dbo.quest WHERE quest_id = ?", quest_id):
        raise HTTPException(404, "Quest not found")
    try:
        execute(
            "INSERT INTO dbo.quest_loot (quest_id, loot_id) VALUES (?, ?)",
            quest_id,
            body.loot_id,
        )
    except pyodbc.IntegrityError as e:
        msg = str(e).upper()
        if "PRIMARY KEY" in msg or "UNIQUE" in msg:
            raise HTTPException(409, "Loot reward is already attached to this quest")
        raise HTTPException(400, "Invalid loot_id")
    return {"quest_id": quest_id, "loot_id": body.loot_id}


@router.delete("/{quest_id}/rewards/{loot_id}", status_code=204)
def remove_quest_reward(quest_id: int, loot_id: int):
    deleted = execute(
        "DELETE FROM dbo.quest_loot WHERE quest_id = ? AND loot_id = ?",
        quest_id,
        loot_id,
    )
    if deleted == 0:
        raise HTTPException(404, "Quest reward not found")