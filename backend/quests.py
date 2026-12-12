from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from db import query, where

router = APIRouter(prefix="/quests", tags=["quests"])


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