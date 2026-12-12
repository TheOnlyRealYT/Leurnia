from typing import Literal, Optional

import pyodbc
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from auth import get_current_user_id
from db import execute, insert_returning_id, query

router = APIRouter(prefix="/characters", tags=["characters"])

DETAIL_SQL = """
    SELECT c.character_id, c.name, c.gender, c.race, c.appearance, c.image_url,
           c.level, c.user_id, c.world_id,
           u.username AS owner, w.name AS world
    FROM dbo.game_character c
    JOIN dbo.app_user u ON u.user_id  = c.user_id
    JOIN dbo.world    w ON w.world_id = c.world_id
"""


class CharacterIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    gender: Literal["Male", "Female"]
    race: str = Field(min_length=1, max_length=30)
    world_id: int
    level: int = Field(default=1, ge=1, le=100)
    appearance: Optional[str] = None
    image_url: Optional[str] = Field(default=None, max_length=500)


def _db_error(e: pyodbc.Error) -> HTTPException:
    msg = str(e)
    if "below the requirement" in msg:
        return HTTPException(400, "Character level is below the world's level requirement")
    if isinstance(e, pyodbc.IntegrityError):
        if "UNIQUE" in msg.upper():
            return HTTPException(409, "A character with that name already exists")
        return HTTPException(400, "Invalid world_id")
    raise e


@router.get("")
def list_characters(
    world_id: Optional[int] = None,
    race: Optional[str] = None,
    min_level: Optional[int] = None,
    q: Optional[str] = Query(None, description="Name search"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    where, params = [], []
    if world_id is not None:
        where.append("c.world_id = ?")
        params.append(world_id)
    if race:
        where.append("c.race = ?")
        params.append(race)
    if min_level is not None:
        where.append("c.level >= ?")
        params.append(min_level)
    if q:
        where.append("c.name LIKE ?")
        params.append(f"%{q}%")

    sql = """
        SELECT c.character_id, c.name, c.race, c.gender, c.level, c.image_url,
               w.name AS world, u.username AS owner
        FROM dbo.game_character c
        JOIN dbo.app_user u ON u.user_id  = c.user_id
        JOIN dbo.world    w ON w.world_id = c.world_id
    """
    if where:
        sql += " WHERE " + " AND ".join(where)
    sql += " ORDER BY c.name OFFSET ? ROWS FETCH NEXT ? ROWS ONLY"
    return query(sql, *params, offset, limit)


@router.get("/{character_id}")
def get_character(character_id: int):
    rows = query(DETAIL_SQL + " WHERE c.character_id = ?", character_id)
    if not rows:
        raise HTTPException(404, "Character not found")
    return rows[0]


@router.post("", status_code=201)
def create_character(body: CharacterIn, user_id: int = Depends(get_current_user_id)):
    try:
        new_id = insert_returning_id(
            """
            INSERT INTO dbo.game_character
                (user_id, world_id, name, gender, race, appearance, image_url, level)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            user_id, body.world_id, body.name, body.gender, body.race,
            body.appearance, body.image_url, body.level,
        )
    except pyodbc.Error as e:
        raise _db_error(e)
    return get_character(new_id)


@router.put("/{character_id}")
def update_character(
    character_id: int, body: CharacterIn, user_id: int = Depends(get_current_user_id)
):
    # The owner check lives in the WHERE clause itself.
    try:
        changed = execute(
            """
            UPDATE dbo.game_character
            SET world_id = ?, name = ?, gender = ?, race = ?,
                appearance = ?, image_url = ?, level = ?
            WHERE character_id = ? AND user_id = ?
            """,
            body.world_id, body.name, body.gender, body.race,
            body.appearance, body.image_url, body.level,
            character_id, user_id,
        )
    except pyodbc.Error as e:
        raise _db_error(e)
    if changed == 0:
        raise HTTPException(404, "Character not found, or it isn't yours")
    return get_character(character_id)


@router.delete("/{character_id}", status_code=204)
def delete_character(character_id: int, user_id: int = Depends(get_current_user_id)):
    deleted = execute(
        "DELETE FROM dbo.game_character WHERE character_id = ? AND user_id = ?",
        character_id, user_id,
    )
    if deleted == 0:
        raise HTTPException(404, "Character not found, or it isn't yours")


# ---- Profile tabs ---------------------------------------------------------

def _require_character(character_id: int) -> None:
    if not query(
        "SELECT 1 AS found FROM dbo.game_character WHERE character_id = ?",
        character_id,
    ):
        raise HTTPException(404, "Character not found")


@router.get("/{character_id}/abilities")
def character_abilities(character_id: int):
    _require_character(character_id)
    return query(
        """
        SELECT name, type, healing, damage
        FROM dbo.ability
        WHERE character_id = ?
        ORDER BY name
        """,
        character_id,
    )


@router.get("/{character_id}/loot")
def character_loot(character_id: int):
    _require_character(character_id)
    return query(
        """
        SELECT l.loot_id, l.name, l.type, l.level_req, l.damage, l.buff
        FROM dbo.character_loot cl
        JOIN dbo.loot l ON l.loot_id = cl.loot_id
        WHERE cl.character_id = ?
        ORDER BY l.name
        """,
        character_id,
    )


@router.get("/{character_id}/quests")
def character_quests(character_id: int):
    _require_character(character_id)
    return query(
        """
        SELECT qu.quest_id, qu.title, qu.exp, qu.level_req, n.name AS giver,
               cq.started_at, cq.completed_at,
               CASE WHEN cq.completed_at IS NULL
                    THEN 'in_progress' ELSE 'completed' END AS status
        FROM dbo.character_quest cq
        JOIN dbo.quest qu ON qu.quest_id = cq.quest_id
        JOIN dbo.npc   n  ON n.npc_id    = qu.npc_id
        WHERE cq.character_id = ?
        ORDER BY cq.started_at DESC
        """,
        character_id,
    )


@router.get("/{character_id}/kills")
def character_kills(character_id: int):
    """Kill count is COUNT(*) over the kill table, never a stored counter."""
    _require_character(character_id)
    return query(
        """
        SELECT e.enemy_id, e.name, e.type, e.level,
               COUNT(*) AS kills, MAX(k.killed_at) AS last_killed_at
        FROM dbo.character_enemy_kill k
        JOIN dbo.enemy e ON e.enemy_id = k.enemy_id
        WHERE k.character_id = ?
        GROUP BY e.enemy_id, e.name, e.type, e.level
        ORDER BY kills DESC, e.name
        """,
        character_id,
    )


@router.get("/{character_id}/npcs")
def character_npcs(character_id: int):
    _require_character(character_id)
    return query(
        """
        SELECT n.npc_id, n.name, n.location, cn.relation_level
        FROM dbo.character_npc cn
        JOIN dbo.npc n ON n.npc_id = cn.npc_id
        WHERE cn.character_id = ?
        ORDER BY cn.relation_level DESC, n.name
        """,
        character_id,
    )