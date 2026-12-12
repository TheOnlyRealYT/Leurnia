import datetime as dt
from typing import Literal, Optional

import pyodbc
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from auth import get_current_user_id
from db import execute, insert_returning_id, query, transaction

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


class AbilityIn(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    type: str = Field(min_length=1, max_length=30)
    healing: int = Field(default=0, ge=0)
    damage: int = Field(default=0, ge=0)


class AbilityUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=50)
    type: str = Field(min_length=1, max_length=30)
    healing: int = Field(default=0, ge=0)
    damage: int = Field(default=0, ge=0)


class CharacterLootIn(BaseModel):
    loot_id: int


class CharacterQuestIn(BaseModel):
    quest_id: int
    started_at: Optional[dt.datetime] = None


class CharacterQuestUpdate(BaseModel):
    started_at: dt.datetime
    completed_at: Optional[dt.datetime] = None


class CharacterKillIn(BaseModel):
    enemy_id: int
    killed_at: Optional[dt.datetime] = None


class CharacterNpcIn(BaseModel):
    npc_id: int
    relation_level: int = Field(default=0, ge=0)


class CharacterNpcUpdate(BaseModel):
    relation_level: int = Field(ge=0)


def _db_error(e: pyodbc.Error) -> HTTPException:
    msg = str(e)
    if "below the requirement" in msg:
        if "loot" in msg.lower():
            return HTTPException(400, "Character level is below the loot item's level requirement")
        if "quest" in msg.lower():
            return HTTPException(400, "Character level is below the quest's level requirement")
        return HTTPException(400, "Character level is below the world's level requirement")
    if isinstance(e, pyodbc.IntegrityError):
        upper = msg.upper()
        if "UNIQUE" in upper or "PRIMARY KEY" in upper:
            return HTTPException(409, "A duplicate record already exists")
        if "CHECK" in upper:
            return HTTPException(400, "Constraint check failed")
        return HTTPException(400, "Invalid referenced ID")
    raise e


@router.get("")
def list_characters(
    world_id: Optional[int] = None,
    race: Optional[str] = None,
    min_level: Optional[int] = None,
    search: Optional[str] = Query(None, description="Name search"),
    q: Optional[str] = Query(None, description="Name search alias"),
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
    name_query = search or q
    if name_query:
        where.append("c.name LIKE ?")
        params.append(f"%{name_query}%")

    sql = """
        SELECT c.character_id, c.name, c.race, c.gender, c.level, c.image_url,
               c.user_id, c.world_id,
               w.name AS world, u.username AS owner
        FROM dbo.game_character c
        JOIN dbo.app_user u ON u.user_id  = c.user_id
        JOIN dbo.world    w ON w.world_id = c.world_id
    """
    if where:
        sql += " WHERE " + " AND ".join(where)
    sql += " ORDER BY c.name OFFSET ? ROWS FETCH NEXT ? ROWS ONLY"
    return query(sql, *params, offset, limit)


def get_character_row(character_id: int) -> dict:
    rows = query(
        """
        SELECT c.character_id, c.name, c.gender, c.race, c.appearance, c.image_url,
               c.level, c.user_id, c.world_id,
               u.username AS owner, w.name AS world,
               (SELECT COUNT(*) FROM dbo.character_enemy_kill k
                WHERE k.character_id = c.character_id) AS enemies_killed,
               (SELECT COUNT(*) FROM dbo.character_quest q
                WHERE q.character_id = c.character_id
                  AND q.completed_at IS NOT NULL)      AS quests_completed,
               (SELECT COUNT(*) FROM dbo.ability a
                WHERE a.character_id = c.character_id) AS abilities
        FROM dbo.game_character c
        JOIN dbo.app_user u ON u.user_id  = c.user_id
        JOIN dbo.world    w ON w.world_id = c.world_id
        WHERE c.character_id = ?
        """,
        character_id,
    )
    if not rows:
        raise HTTPException(404, "Character not found")
    return rows[0]


@router.get("/{character_id}")
def get_character(character_id: int):
    character = get_character_row(character_id)
    return {
        "character": character,
        "abilities": character_abilities(character_id),
        "loot": character_loot(character_id),
        "quests": character_quests(character_id),
        "kills": character_kills(character_id),
        "npcs": character_npcs(character_id),
    }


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


def _require_owned_character(character_id: int, user_id: int) -> None:
    if not query(
        "SELECT 1 AS found FROM dbo.game_character WHERE character_id = ? AND user_id = ?",
        character_id,
        user_id,
    ):
        raise HTTPException(404, "Character not found, or it isn't yours")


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


@router.post("/{character_id}/abilities", status_code=201)
def add_character_ability(
    character_id: int,
    body: AbilityIn,
    user_id: int = Depends(get_current_user_id),
):
    _require_owned_character(character_id, user_id)
    try:
        inserted = execute(
            """
            INSERT INTO dbo.ability (character_id, name, type, healing, damage)
            SELECT gc.character_id, ?, ?, ?, ?
            FROM dbo.game_character gc
            WHERE gc.character_id = ? AND gc.user_id = ?
            """,
            body.name,
            body.type,
            body.healing,
            body.damage,
            character_id,
            user_id,
        )
    except pyodbc.Error as e:
        raise _db_error(e)
    if inserted == 0:
        raise HTTPException(404, "Character not found, or it isn't yours")
    return query(
        "SELECT character_id, name, type, healing, damage FROM dbo.ability WHERE character_id = ? AND name = ?",
        character_id,
        body.name,
    )[0]


@router.put("/{character_id}/abilities/{ability_name}")
def update_character_ability(
    character_id: int,
    ability_name: str,
    body: AbilityUpdate,
    user_id: int = Depends(get_current_user_id),
):
    new_name = body.name or ability_name
    try:
        changed = execute(
            """
            UPDATE a
            SET a.name = ?, a.type = ?, a.healing = ?, a.damage = ?
            FROM dbo.ability a
            JOIN dbo.game_character gc ON gc.character_id = a.character_id
            WHERE a.character_id = ? AND a.name = ? AND gc.user_id = ?
            """,
            new_name,
            body.type,
            body.healing,
            body.damage,
            character_id,
            ability_name,
            user_id,
        )
    except pyodbc.Error as e:
        raise _db_error(e)
    if changed == 0:
        raise HTTPException(404, "Ability or character not found, or it isn't yours")
    return query(
        "SELECT character_id, name, type, healing, damage FROM dbo.ability WHERE character_id = ? AND name = ?",
        character_id,
        new_name,
    )[0]


@router.delete("/{character_id}/abilities/{ability_name}", status_code=204)
def delete_character_ability(
    character_id: int,
    ability_name: str,
    user_id: int = Depends(get_current_user_id),
):
    deleted = execute(
        """
        DELETE a
        FROM dbo.ability a
        JOIN dbo.game_character gc ON gc.character_id = a.character_id
        WHERE a.character_id = ? AND a.name = ? AND gc.user_id = ?
        """,
        character_id,
        ability_name,
        user_id,
    )
    if deleted == 0:
        raise HTTPException(404, "Ability or character not found, or it isn't yours")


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


@router.post("/{character_id}/loot", status_code=201)
def add_character_loot(
    character_id: int,
    body: CharacterLootIn,
    user_id: int = Depends(get_current_user_id),
):
    _require_owned_character(character_id, user_id)
    try:
        inserted = execute(
            """
            INSERT INTO dbo.character_loot (character_id, loot_id)
            SELECT gc.character_id, ?
            FROM dbo.game_character gc
            WHERE gc.character_id = ? AND gc.user_id = ?
            """,
            body.loot_id,
            character_id,
            user_id,
        )
    except pyodbc.Error as e:
        raise _db_error(e)
    if inserted == 0:
        raise HTTPException(404, "Character not found, or it isn't yours")
    return {"character_id": character_id, "loot_id": body.loot_id}


@router.delete("/{character_id}/loot/{loot_id}", status_code=204)
def remove_character_loot(
    character_id: int,
    loot_id: int,
    user_id: int = Depends(get_current_user_id),
):
    deleted = execute(
        """
        DELETE cl
        FROM dbo.character_loot cl
        JOIN dbo.game_character gc ON gc.character_id = cl.character_id
        WHERE cl.character_id = ? AND cl.loot_id = ? AND gc.user_id = ?
        """,
        character_id,
        loot_id,
        user_id,
    )
    if deleted == 0:
        raise HTTPException(404, "Character loot entry not found, or character isn't yours")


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


@router.post("/{character_id}/quests", status_code=201)
def start_character_quest(
    character_id: int,
    body: CharacterQuestIn,
    user_id: int = Depends(get_current_user_id),
):
    _require_owned_character(character_id, user_id)
    try:
        if body.started_at is not None:
            inserted = execute(
                """
                INSERT INTO dbo.character_quest (character_id, quest_id, started_at)
                SELECT gc.character_id, ?, ?
                FROM dbo.game_character gc
                WHERE gc.character_id = ? AND gc.user_id = ?
                """,
                body.quest_id,
                body.started_at,
                character_id,
                user_id,
            )
        else:
            inserted = execute(
                """
                INSERT INTO dbo.character_quest (character_id, quest_id)
                SELECT gc.character_id, ?
                FROM dbo.game_character gc
                WHERE gc.character_id = ? AND gc.user_id = ?
                """,
                body.quest_id,
                character_id,
                user_id,
            )
    except pyodbc.Error as e:
        raise _db_error(e)
    if inserted == 0:
        raise HTTPException(404, "Character not found, or it isn't yours")
    return query(
        """
        SELECT character_id, quest_id, started_at, completed_at
        FROM dbo.character_quest
        WHERE character_id = ? AND quest_id = ?
        """,
        character_id,
        body.quest_id,
    )[0]


@router.post("/{character_id}/quests/{quest_id}/complete")
def complete_character_quest(
    character_id: int,
    quest_id: int,
    user_id: int = Depends(get_current_user_id),
):
    """Complete a quest and grant its loot rewards atomically in one transaction."""
    _require_owned_character(character_id, user_id)
    try:
        with transaction() as conn:
            updated = conn.execute(
                """
                UPDATE cq
                SET cq.completed_at = SYSDATETIME()
                FROM dbo.character_quest cq
                JOIN dbo.game_character gc ON gc.character_id = cq.character_id
                WHERE cq.character_id = ? AND cq.quest_id = ?
                  AND gc.user_id = ? AND cq.completed_at IS NULL
                """,
                character_id,
                quest_id,
                user_id,
            ).rowcount
            if updated == 0:
                raise HTTPException(404, "Active quest not found for this character")

            conn.execute(
                """
                INSERT INTO dbo.character_loot (character_id, loot_id)
                SELECT ?, ql.loot_id
                FROM dbo.quest_loot ql
                WHERE ql.quest_id = ?
                  AND NOT EXISTS (
                      SELECT 1
                      FROM dbo.character_loot cl
                      WHERE cl.character_id = ? AND cl.loot_id = ql.loot_id
                  )
                """,
                character_id,
                quest_id,
                character_id,
            )
    except pyodbc.Error as e:
        raise _db_error(e)

    return query(
        """
        SELECT character_id, quest_id, started_at, completed_at
        FROM dbo.character_quest
        WHERE character_id = ? AND quest_id = ?
        """,
        character_id,
        quest_id,
    )[0]


@router.put("/{character_id}/quests/{quest_id}")
def update_character_quest(
    character_id: int,
    quest_id: int,
    body: CharacterQuestUpdate,
    user_id: int = Depends(get_current_user_id),
):
    try:
        changed = execute(
            """
            UPDATE cq
            SET cq.started_at = ?, cq.completed_at = ?
            FROM dbo.character_quest cq
            JOIN dbo.game_character gc ON gc.character_id = cq.character_id
            WHERE cq.character_id = ? AND cq.quest_id = ? AND gc.user_id = ?
            """,
            body.started_at,
            body.completed_at,
            character_id,
            quest_id,
            user_id,
        )
    except pyodbc.Error as e:
        raise _db_error(e)
    if changed == 0:
        raise HTTPException(404, "Character quest not found, or character isn't yours")
    return query(
        """
        SELECT character_id, quest_id, started_at, completed_at
        FROM dbo.character_quest
        WHERE character_id = ? AND quest_id = ?
        """,
        character_id,
        quest_id,
    )[0]


@router.delete("/{character_id}/quests/{quest_id}", status_code=204)
def delete_character_quest(
    character_id: int,
    quest_id: int,
    user_id: int = Depends(get_current_user_id),
):
    deleted = execute(
        """
        DELETE cq
        FROM dbo.character_quest cq
        JOIN dbo.game_character gc ON gc.character_id = cq.character_id
        WHERE cq.character_id = ? AND cq.quest_id = ? AND gc.user_id = ?
        """,
        character_id,
        quest_id,
        user_id,
    )
    if deleted == 0:
        raise HTTPException(404, "Character quest not found, or character isn't yours")


@router.get("/{character_id}/kills")
def character_kills(character_id: int):
    """Kill count is COUNT(*) over the kill table, never a stored counter."""
    _require_character(character_id)
    return query(
        """
        SELECT e.enemy_id, e.name AS enemy_name, e.type, e.level,
               w.name AS world_name,
               COUNT(*) AS kill_count, MAX(k.killed_at) AS last_killed_at
        FROM dbo.character_enemy_kill k
        JOIN dbo.enemy e ON e.enemy_id = k.enemy_id
        JOIN dbo.world w ON w.world_id = e.world_id
        WHERE k.character_id = ?
        GROUP BY e.enemy_id, e.name, e.type, e.level, w.name
        ORDER BY kill_count DESC, e.name
        """,
        character_id,
    )


@router.get("/{character_id}/kills/log")
def character_kill_log(
    character_id: int,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
):
    _require_character(character_id)
    return query(
        """
        SELECT k.kill_id, k.enemy_id, e.name, e.type, e.level, k.killed_at
        FROM dbo.character_enemy_kill k
        JOIN dbo.enemy e ON e.enemy_id = k.enemy_id
        WHERE k.character_id = ?
        ORDER BY k.killed_at DESC, k.kill_id DESC
        OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
        """,
        character_id,
        offset,
        limit,
    )


@router.post("/{character_id}/kills", status_code=201)
def record_character_kill(
    character_id: int,
    body: CharacterKillIn,
    user_id: int = Depends(get_current_user_id),
):
    _require_owned_character(character_id, user_id)
    try:
        if body.killed_at is not None:
            new_id = insert_returning_id(
                """
                INSERT INTO dbo.character_enemy_kill (character_id, enemy_id, killed_at)
                SELECT gc.character_id, ?, ?
                FROM dbo.game_character gc
                WHERE gc.character_id = ? AND gc.user_id = ?
                """,
                body.enemy_id,
                body.killed_at,
                character_id,
                user_id,
            )
        else:
            new_id = insert_returning_id(
                """
                INSERT INTO dbo.character_enemy_kill (character_id, enemy_id)
                SELECT gc.character_id, ?
                FROM dbo.game_character gc
                WHERE gc.character_id = ? AND gc.user_id = ?
                """,
                body.enemy_id,
                character_id,
                user_id,
            )
    except pyodbc.Error as e:
        raise _db_error(e)
    return query(
        "SELECT kill_id, character_id, enemy_id, killed_at FROM dbo.character_enemy_kill WHERE kill_id = ?",
        new_id,
    )[0]


@router.delete("/{character_id}/kills/{kill_id}", status_code=204)
def delete_character_kill(
    character_id: int,
    kill_id: int,
    user_id: int = Depends(get_current_user_id),
):
    deleted = execute(
        """
        DELETE k
        FROM dbo.character_enemy_kill k
        JOIN dbo.game_character gc ON gc.character_id = k.character_id
        WHERE k.character_id = ? AND k.kill_id = ? AND gc.user_id = ?
        """,
        character_id,
        kill_id,
        user_id,
    )
    if deleted == 0:
        raise HTTPException(404, "Kill log entry not found, or character isn't yours")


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


@router.post("/{character_id}/npcs", status_code=201)
def add_character_npc_relation(
    character_id: int,
    body: CharacterNpcIn,
    user_id: int = Depends(get_current_user_id),
):
    _require_owned_character(character_id, user_id)
    try:
        inserted = execute(
            """
            INSERT INTO dbo.character_npc (character_id, npc_id, relation_level)
            SELECT gc.character_id, ?, ?
            FROM dbo.game_character gc
            WHERE gc.character_id = ? AND gc.user_id = ?
            """,
            body.npc_id,
            body.relation_level,
            character_id,
            user_id,
        )
    except pyodbc.Error as e:
        raise _db_error(e)
    if inserted == 0:
        raise HTTPException(404, "Character not found, or it isn't yours")
    return {"character_id": character_id, "npc_id": body.npc_id, "relation_level": body.relation_level}


@router.put("/{character_id}/npcs/{npc_id}")
def update_character_npc_relation(
    character_id: int,
    npc_id: int,
    body: CharacterNpcUpdate,
    user_id: int = Depends(get_current_user_id),
):
    changed = execute(
        """
        UPDATE cn
        SET cn.relation_level = ?
        FROM dbo.character_npc cn
        JOIN dbo.game_character gc ON gc.character_id = cn.character_id
        WHERE cn.character_id = ? AND cn.npc_id = ? AND gc.user_id = ?
        """,
        body.relation_level,
        character_id,
        npc_id,
        user_id,
    )
    if changed == 0:
        raise HTTPException(404, "Character-NPC relation not found, or character isn't yours")
    return {"character_id": character_id, "npc_id": npc_id, "relation_level": body.relation_level}


@router.delete("/{character_id}/npcs/{npc_id}", status_code=204)
def delete_character_npc_relation(
    character_id: int,
    npc_id: int,
    user_id: int = Depends(get_current_user_id),
):
    deleted = execute(
        """
        DELETE cn
        FROM dbo.character_npc cn
        JOIN dbo.game_character gc ON gc.character_id = cn.character_id
        WHERE cn.character_id = ? AND cn.npc_id = ? AND gc.user_id = ?
        """,
        character_id,
        npc_id,
        user_id,
    )
    if deleted == 0:
        raise HTTPException(404, "Character-NPC relation not found, or character isn't yours")