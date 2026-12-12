import pyodbc
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from db import execute, insert_returning_id, query

router = APIRouter(prefix="/worlds", tags=["worlds"])


class WorldIn(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    level_req: int = Field(default=1, ge=1)


def _world_db_error(e: pyodbc.Error) -> HTTPException:
    msg = str(e).upper()
    if isinstance(e, pyodbc.IntegrityError):
        if "UNIQUE" in msg:
            return HTTPException(409, "A world with that name already exists")
        if "REFERENCE" in msg or "FOREIGN KEY" in msg:
            return HTTPException(409, "Cannot delete a world that still has characters")
        return HTTPException(400, "Invalid world data")
    raise e


@router.get("")
def list_worlds():
    return query(
        """
        SELECT w.world_id, w.name, w.level_req,
               (SELECT COUNT(*) FROM dbo.enemy e
                WHERE e.world_id = w.world_id) AS enemies,
               (SELECT COUNT(*) FROM dbo.game_character c
                WHERE c.world_id = w.world_id) AS characters
        FROM dbo.world w
        ORDER BY w.level_req, w.name
        """
    )


@router.get("/{world_id}")
def get_world(world_id: int):
    worlds = query(
        "SELECT world_id, name, level_req FROM dbo.world WHERE world_id = ?", world_id
    )
    if not worlds:
        raise HTTPException(404, "World not found")

    enemies = query(
        """
        SELECT e.enemy_id, e.name, e.type, e.level,
               (SELECT COUNT(*) FROM dbo.character_enemy_kill k
                WHERE k.enemy_id = e.enemy_id) AS kill_count
        FROM dbo.enemy e
        WHERE e.world_id = ?
        ORDER BY e.level DESC, e.name
        """,
        world_id,
    )
    characters = query(
        """
        SELECT TOP 50 character_id, name, race, gender, level, image_url
        FROM dbo.game_character
        WHERE world_id = ?
        ORDER BY level DESC, name
        """,
        world_id,
    )
    return {"world": worlds[0], "enemies": enemies, "characters": characters}


@router.post("", status_code=201)
def create_world(body: WorldIn):
    try:
        new_id = insert_returning_id(
            "INSERT INTO dbo.world (name, level_req) VALUES (?, ?)",
            body.name,
            body.level_req,
        )
    except pyodbc.Error as e:
        raise _world_db_error(e)
    return query(
        "SELECT world_id, name, level_req FROM dbo.world WHERE world_id = ?",
        new_id,
    )[0]


@router.put("/{world_id}")
def update_world(world_id: int, body: WorldIn):
    try:
        changed = execute(
            "UPDATE dbo.world SET name = ?, level_req = ? WHERE world_id = ?",
            body.name,
            body.level_req,
            world_id,
        )
    except pyodbc.Error as e:
        raise _world_db_error(e)
    if changed == 0:
        raise HTTPException(404, "World not found")
    return query(
        "SELECT world_id, name, level_req FROM dbo.world WHERE world_id = ?",
        world_id,
    )[0]


@router.delete("/{world_id}", status_code=204)
def delete_world(world_id: int):
    try:
        deleted = execute("DELETE FROM dbo.world WHERE world_id = ?", world_id)
    except pyodbc.Error as e:
        raise _world_db_error(e)
    if deleted == 0:
        raise HTTPException(404, "World not found")