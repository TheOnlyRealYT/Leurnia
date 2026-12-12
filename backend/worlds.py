from fastapi import APIRouter, HTTPException

from db import query

router = APIRouter(prefix="/worlds", tags=["worlds"])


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
        SELECT enemy_id, name, type, level
        FROM dbo.enemy
        WHERE world_id = ?
        ORDER BY level DESC, name
        """,
        world_id,
    )
    characters = query(
        """
        SELECT TOP 50 character_id, name, race, level, image_url
        FROM dbo.game_character
        WHERE world_id = ?
        ORDER BY level DESC, name
        """,
        world_id,
    )
    return {**worlds[0], "enemies": enemies, "characters": characters}