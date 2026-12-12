import datetime as dt
from typing import Literal, Optional

import pyodbc
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from auth import hash_password
from characters import (
    AbilityIn,
    AbilityUpdate,
    CharacterIn,
    CharacterKillIn,
    CharacterLootIn,
    CharacterNpcIn,
    CharacterNpcUpdate,
    CharacterQuestIn,
    CharacterQuestUpdate,
    _db_error,
    _require_character,
    get_character,
)
from db import execute, insert_returning_id, query, transaction
from users import FriendshipUpdate, UserUpdate

router = APIRouter(prefix="/admin", tags=["admin"])


class AdminCharacterIn(CharacterIn):
    user_id: int


class AdminFriendshipIn(BaseModel):
    user_id: int
    friend_id: int
    status: Literal["pending", "accepted", "blocked"] = "pending"


class AdminKillUpdate(BaseModel):
    character_id: int
    enemy_id: int
    killed_at: Optional[dt.datetime] = None


# ---- Overview / table counts ---------------------------------------------

@router.get("/summary")
def admin_summary():
    return query(
        """
        SELECT
            (SELECT COUNT(*) FROM dbo.app_user)             AS app_user,
            (SELECT COUNT(*) FROM dbo.friendship)           AS friendship,
            (SELECT COUNT(*) FROM dbo.world)                AS world,
            (SELECT COUNT(*) FROM dbo.game_character)       AS game_character,
            (SELECT COUNT(*) FROM dbo.enemy)                AS enemy,
            (SELECT COUNT(*) FROM dbo.npc)                  AS npc,
            (SELECT COUNT(*) FROM dbo.quest)                AS quest,
            (SELECT COUNT(*) FROM dbo.loot)                 AS loot,
            (SELECT COUNT(*) FROM dbo.ability)              AS ability,
            (SELECT COUNT(*) FROM dbo.character_enemy_kill) AS character_enemy_kill,
            (SELECT COUNT(*) FROM dbo.character_quest)      AS character_quest,
            (SELECT COUNT(*) FROM dbo.character_loot)       AS character_loot,
            (SELECT COUNT(*) FROM dbo.character_npc)        AS character_npc,
            (SELECT COUNT(*) FROM dbo.quest_loot)           AS quest_loot
        """
    )[0]


# ---- Users ---------------------------------------------------------------

@router.put("/users/{user_id}")
def admin_update_user(user_id: int, body: UserUpdate):
    sets, params = [], []
    if body.username is not None:
        sets.append("username = ?")
        params.append(body.username)
    if body.password is not None:
        sets.append("password_hash = ?")
        params.append(hash_password(body.password))
    params.append(user_id)

    try:
        changed = execute(
            f"UPDATE dbo.app_user SET {', '.join(sets)} WHERE user_id = ?",
            *params,
        )
    except pyodbc.IntegrityError:
        raise HTTPException(409, "Username already taken")
    if changed == 0:
        raise HTTPException(404, "User not found")
    return query("SELECT user_id, username FROM dbo.app_user WHERE user_id = ?", user_id)[0]


@router.delete("/users/{user_id}", status_code=204)
def admin_delete_user(user_id: int):
    with transaction() as conn:
        conn.execute(
            "DELETE FROM dbo.friendship WHERE user_id = ? OR friend_id = ?",
            user_id,
            user_id,
        )
        deleted = conn.execute(
            "DELETE FROM dbo.app_user WHERE user_id = ?",
            user_id,
        ).rowcount
        if deleted == 0:
            raise HTTPException(404, "User not found")


# ---- Friendships ---------------------------------------------------------

@router.get("/friendships")
def admin_list_friendships(limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0)):
    return query(
        """
        SELECT f.user_id, u1.username AS username,
               f.friend_id, u2.username AS friend_username,
               f.status
        FROM dbo.friendship f
        JOIN dbo.app_user u1 ON u1.user_id = f.user_id
        JOIN dbo.app_user u2 ON u2.user_id = f.friend_id
        ORDER BY f.user_id, f.friend_id
        OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
        """,
        offset,
        limit,
    )


@router.post("/friendships", status_code=201)
def admin_create_friendship(body: AdminFriendshipIn):
    if body.user_id == body.friend_id:
        raise HTTPException(400, "user_id and friend_id cannot be the same")
    try:
        execute(
            "INSERT INTO dbo.friendship (user_id, friend_id, status) VALUES (?, ?, ?)",
            body.user_id,
            body.friend_id,
            body.status,
        )
    except pyodbc.IntegrityError as e:
        msg = str(e).upper()
        if "UNIQUE" in msg or "PRIMARY KEY" in msg:
            raise HTTPException(409, "Friendship already exists between these users")
        raise HTTPException(400, "Invalid user_id or friend_id")
    return body.model_dump()


@router.put("/friendships/{user_id}/{friend_id}")
def admin_update_friendship(user_id: int, friend_id: int, body: FriendshipUpdate):
    changed = execute(
        "UPDATE dbo.friendship SET status = ? WHERE user_id = ? AND friend_id = ?",
        body.status,
        user_id,
        friend_id,
    )
    if changed == 0:
        raise HTTPException(404, "Friendship not found")
    return {"user_id": user_id, "friend_id": friend_id, "status": body.status}


@router.delete("/friendships/{user_id}/{friend_id}", status_code=204)
def admin_delete_friendship(user_id: int, friend_id: int):
    deleted = execute(
        "DELETE FROM dbo.friendship WHERE user_id = ? AND friend_id = ?",
        user_id,
        friend_id,
    )
    if deleted == 0:
        raise HTTPException(404, "Friendship not found")


# ---- Characters ----------------------------------------------------------

@router.post("/characters", status_code=201)
def admin_create_character(body: AdminCharacterIn):
    try:
        new_id = insert_returning_id(
            """
            INSERT INTO dbo.game_character
                (user_id, world_id, name, gender, race, appearance, image_url, level)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            body.user_id,
            body.world_id,
            body.name,
            body.gender,
            body.race,
            body.appearance,
            body.image_url,
            body.level,
        )
    except pyodbc.Error as e:
        raise _db_error(e)
    return get_character(new_id)


@router.put("/characters/{character_id}")
def admin_update_character(character_id: int, body: AdminCharacterIn):
    try:
        changed = execute(
            """
            UPDATE dbo.game_character
            SET user_id = ?, world_id = ?, name = ?, gender = ?, race = ?,
                appearance = ?, image_url = ?, level = ?
            WHERE character_id = ?
            """,
            body.user_id,
            body.world_id,
            body.name,
            body.gender,
            body.race,
            body.appearance,
            body.image_url,
            body.level,
            character_id,
        )
    except pyodbc.Error as e:
        raise _db_error(e)
    if changed == 0:
        raise HTTPException(404, "Character not found")
    return get_character(character_id)


@router.delete("/characters/{character_id}", status_code=204)
def admin_delete_character(character_id: int):
    deleted = execute("DELETE FROM dbo.game_character WHERE character_id = ?", character_id)
    if deleted == 0:
        raise HTTPException(404, "Character not found")


# ---- Abilities -----------------------------------------------------------

@router.get("/abilities")
def admin_list_abilities(limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0)):
    return query(
        """
        SELECT a.character_id, c.name AS character_name,
               a.name, a.type, a.healing, a.damage
        FROM dbo.ability a
        JOIN dbo.game_character c ON c.character_id = a.character_id
        ORDER BY c.name, a.name
        OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
        """,
        offset,
        limit,
    )


@router.post("/characters/{character_id}/abilities", status_code=201)
def admin_add_ability(character_id: int, body: AbilityIn):
    _require_character(character_id)
    try:
        execute(
            """
            INSERT INTO dbo.ability (character_id, name, type, healing, damage)
            VALUES (?, ?, ?, ?, ?)
            """,
            character_id,
            body.name,
            body.type,
            body.healing,
            body.damage,
        )
    except pyodbc.Error as e:
        raise _db_error(e)
    return query(
        "SELECT character_id, name, type, healing, damage FROM dbo.ability WHERE character_id = ? AND name = ?",
        character_id,
        body.name,
    )[0]


@router.put("/characters/{character_id}/abilities/{ability_name}")
def admin_update_ability(character_id: int, ability_name: str, body: AbilityUpdate):
    new_name = body.name or ability_name
    try:
        changed = execute(
            """
            UPDATE dbo.ability
            SET name = ?, type = ?, healing = ?, damage = ?
            WHERE character_id = ? AND name = ?
            """,
            new_name,
            body.type,
            body.healing,
            body.damage,
            character_id,
            ability_name,
        )
    except pyodbc.Error as e:
        raise _db_error(e)
    if changed == 0:
        raise HTTPException(404, "Ability not found")
    return query(
        "SELECT character_id, name, type, healing, damage FROM dbo.ability WHERE character_id = ? AND name = ?",
        character_id,
        new_name,
    )[0]


@router.delete("/characters/{character_id}/abilities/{ability_name}", status_code=204)
def admin_delete_ability(character_id: int, ability_name: str):
    deleted = execute(
        "DELETE FROM dbo.ability WHERE character_id = ? AND name = ?",
        character_id,
        ability_name,
    )
    if deleted == 0:
        raise HTTPException(404, "Ability not found")


# ---- Character Loot ------------------------------------------------------

@router.get("/character-loot")
def admin_list_character_loot(limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0)):
    return query(
        """
        SELECT cl.character_id, c.name AS character_name, c.level AS character_level,
               cl.loot_id, l.name AS loot_name, l.type AS loot_type, l.level_req
        FROM dbo.character_loot cl
        JOIN dbo.game_character c ON c.character_id = cl.character_id
        JOIN dbo.loot l           ON l.loot_id      = cl.loot_id
        ORDER BY c.name, l.name
        OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
        """,
        offset,
        limit,
    )


@router.post("/characters/{character_id}/loot", status_code=201)
def admin_add_character_loot(character_id: int, body: CharacterLootIn):
    _require_character(character_id)
    try:
        execute(
            "INSERT INTO dbo.character_loot (character_id, loot_id) VALUES (?, ?)",
            character_id,
            body.loot_id,
        )
    except pyodbc.Error as e:
        raise _db_error(e)
    return {"character_id": character_id, "loot_id": body.loot_id}


@router.delete("/characters/{character_id}/loot/{loot_id}", status_code=204)
def admin_remove_character_loot(character_id: int, loot_id: int):
    deleted = execute(
        "DELETE FROM dbo.character_loot WHERE character_id = ? AND loot_id = ?",
        character_id,
        loot_id,
    )
    if deleted == 0:
        raise HTTPException(404, "Character loot entry not found")


# ---- Character Quests ----------------------------------------------------

@router.get("/character-quests")
def admin_list_character_quests(limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0)):
    return query(
        """
        SELECT cq.character_id, c.name AS character_name, c.level AS character_level,
               cq.quest_id, qu.title AS quest_title, qu.level_req,
               cq.started_at, cq.completed_at
        FROM dbo.character_quest cq
        JOIN dbo.game_character c ON c.character_id = cq.character_id
        JOIN dbo.quest qu         ON qu.quest_id    = cq.quest_id
        ORDER BY cq.started_at DESC
        OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
        """,
        offset,
        limit,
    )


@router.post("/characters/{character_id}/quests", status_code=201)
def admin_start_character_quest(character_id: int, body: CharacterQuestIn):
    _require_character(character_id)
    try:
        if body.started_at is not None:
            execute(
                "INSERT INTO dbo.character_quest (character_id, quest_id, started_at) VALUES (?, ?, ?)",
                character_id,
                body.quest_id,
                body.started_at,
            )
        else:
            execute(
                "INSERT INTO dbo.character_quest (character_id, quest_id) VALUES (?, ?)",
                character_id,
                body.quest_id,
            )
    except pyodbc.Error as e:
        raise _db_error(e)
    return query(
        "SELECT character_id, quest_id, started_at, completed_at FROM dbo.character_quest WHERE character_id = ? AND quest_id = ?",
        character_id,
        body.quest_id,
    )[0]


@router.put("/characters/{character_id}/quests/{quest_id}")
def admin_update_character_quest(character_id: int, quest_id: int, body: CharacterQuestUpdate):
    try:
        changed = execute(
            "UPDATE dbo.character_quest SET started_at = ?, completed_at = ? WHERE character_id = ? AND quest_id = ?",
            body.started_at,
            body.completed_at,
            character_id,
            quest_id,
        )
    except pyodbc.Error as e:
        raise _db_error(e)
    if changed == 0:
        raise HTTPException(404, "Character quest not found")
    return query(
        "SELECT character_id, quest_id, started_at, completed_at FROM dbo.character_quest WHERE character_id = ? AND quest_id = ?",
        character_id,
        quest_id,
    )[0]


@router.post("/characters/{character_id}/quests/{quest_id}/complete")
def admin_complete_character_quest(character_id: int, quest_id: int):
    _require_character(character_id)
    try:
        with transaction() as conn:
            updated = conn.execute(
                """
                UPDATE dbo.character_quest
                SET completed_at = SYSDATETIME()
                WHERE character_id = ? AND quest_id = ? AND completed_at IS NULL
                """,
                character_id,
                quest_id,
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
        "SELECT character_id, quest_id, started_at, completed_at FROM dbo.character_quest WHERE character_id = ? AND quest_id = ?",
        character_id,
        quest_id,
    )[0]


@router.delete("/characters/{character_id}/quests/{quest_id}", status_code=204)
def admin_delete_character_quest(character_id: int, quest_id: int):
    deleted = execute(
        "DELETE FROM dbo.character_quest WHERE character_id = ? AND quest_id = ?",
        character_id,
        quest_id,
    )
    if deleted == 0:
        raise HTTPException(404, "Character quest not found")


# ---- Kills ---------------------------------------------------------------

@router.get("/kills")
def admin_list_kills(limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0)):
    return query(
        """
        SELECT k.kill_id, k.character_id, c.name AS character_name,
               k.enemy_id, e.name AS enemy_name, k.killed_at
        FROM dbo.character_enemy_kill k
        JOIN dbo.game_character c ON c.character_id = k.character_id
        JOIN dbo.enemy e          ON e.enemy_id     = k.enemy_id
        ORDER BY k.killed_at DESC, k.kill_id DESC
        OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
        """,
        offset,
        limit,
    )


@router.post("/characters/{character_id}/kills", status_code=201)
def admin_add_kill(character_id: int, body: CharacterKillIn):
    _require_character(character_id)
    try:
        if body.killed_at is not None:
            new_id = insert_returning_id(
                "INSERT INTO dbo.character_enemy_kill (character_id, enemy_id, killed_at) VALUES (?, ?, ?)",
                character_id,
                body.enemy_id,
                body.killed_at,
            )
        else:
            new_id = insert_returning_id(
                "INSERT INTO dbo.character_enemy_kill (character_id, enemy_id) VALUES (?, ?)",
                character_id,
                body.enemy_id,
            )
    except pyodbc.Error as e:
        raise _db_error(e)
    return query(
        "SELECT kill_id, character_id, enemy_id, killed_at FROM dbo.character_enemy_kill WHERE kill_id = ?",
        new_id,
    )[0]


@router.put("/kills/{kill_id}")
def admin_update_kill(kill_id: int, body: AdminKillUpdate):
    try:
        if body.killed_at is not None:
            changed = execute(
                "UPDATE dbo.character_enemy_kill SET character_id = ?, enemy_id = ?, killed_at = ? WHERE kill_id = ?",
                body.character_id,
                body.enemy_id,
                body.killed_at,
                kill_id,
            )
        else:
            changed = execute(
                "UPDATE dbo.character_enemy_kill SET character_id = ?, enemy_id = ? WHERE kill_id = ?",
                body.character_id,
                body.enemy_id,
                kill_id,
            )
    except pyodbc.Error as e:
        raise _db_error(e)
    if changed == 0:
        raise HTTPException(404, "Kill log entry not found")
    return query(
        "SELECT kill_id, character_id, enemy_id, killed_at FROM dbo.character_enemy_kill WHERE kill_id = ?",
        kill_id,
    )[0]


@router.delete("/kills/{kill_id}", status_code=204)
def admin_delete_kill(kill_id: int):
    deleted = execute("DELETE FROM dbo.character_enemy_kill WHERE kill_id = ?", kill_id)
    if deleted == 0:
        raise HTTPException(404, "Kill log entry not found")


# ---- Character NPC Relations ---------------------------------------------

@router.get("/character-npcs")
def admin_list_character_npcs(limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0)):
    return query(
        """
        SELECT cn.character_id, c.name AS character_name,
               cn.npc_id, n.name AS npc_name, cn.relation_level
        FROM dbo.character_npc cn
        JOIN dbo.game_character c ON c.character_id = cn.character_id
        JOIN dbo.npc n            ON n.npc_id       = cn.npc_id
        ORDER BY c.name, cn.relation_level DESC
        OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
        """,
        offset,
        limit,
    )


@router.post("/characters/{character_id}/npcs", status_code=201)
def admin_add_character_npc(character_id: int, body: CharacterNpcIn):
    _require_character(character_id)
    try:
        execute(
            "INSERT INTO dbo.character_npc (character_id, npc_id, relation_level) VALUES (?, ?, ?)",
            character_id,
            body.npc_id,
            body.relation_level,
        )
    except pyodbc.Error as e:
        raise _db_error(e)
    return {"character_id": character_id, "npc_id": body.npc_id, "relation_level": body.relation_level}


@router.put("/characters/{character_id}/npcs/{npc_id}")
def admin_update_character_npc(character_id: int, npc_id: int, body: CharacterNpcUpdate):
    changed = execute(
        "UPDATE dbo.character_npc SET relation_level = ? WHERE character_id = ? AND npc_id = ?",
        body.relation_level,
        character_id,
        npc_id,
    )
    if changed == 0:
        raise HTTPException(404, "Character-NPC relation not found")
    return {"character_id": character_id, "npc_id": npc_id, "relation_level": body.relation_level}


@router.delete("/characters/{character_id}/npcs/{npc_id}", status_code=204)
def admin_delete_character_npc(character_id: int, npc_id: int):
    deleted = execute(
        "DELETE FROM dbo.character_npc WHERE character_id = ? AND npc_id = ?",
        character_id,
        npc_id,
    )
    if deleted == 0:
        raise HTTPException(404, "Character-NPC relation not found")


# ---- Quest Loot ----------------------------------------------------------

@router.get("/quest-loot")
def admin_list_quest_loot(limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0)):
    return query(
        """
        SELECT ql.quest_id, qu.title AS quest_title,
               ql.loot_id, l.name AS loot_name, l.level_req
        FROM dbo.quest_loot ql
        JOIN dbo.quest qu ON qu.quest_id = ql.quest_id
        JOIN dbo.loot  l  ON l.loot_id   = ql.loot_id
        ORDER BY qu.title, l.name
        OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
        """,
        offset,
        limit,
    )
