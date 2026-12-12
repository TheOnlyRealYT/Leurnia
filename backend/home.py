from fastapi import APIRouter

from db import query

router = APIRouter(tags=["home"])


@router.get("/home")
def get_home():
    stats = query(
        """
        SELECT
            (SELECT COUNT(*) FROM dbo.game_character) AS characters,
            (SELECT COUNT(*) FROM dbo.world)          AS worlds,
            (SELECT COUNT(*) FROM dbo.quest)          AS quests,
            (SELECT COUNT(*) FROM dbo.character_quest
             WHERE completed_at IS NOT NULL)          AS completed_quests,
            (SELECT COUNT(*) FROM dbo.character_enemy_kill) AS kills
        """
    )[0]

    leaderboard = query(
        """
        SELECT w.world_id,
               w.name AS world_name,
               w.level_req,
               top_char.character_id AS top_character_id,
               top_char.name         AS top_character_name,
               top_char.race         AS top_character_race,
               top_char.level        AS top_character_level,
               (SELECT COUNT(*) FROM dbo.game_character c
                WHERE c.world_id = w.world_id) AS character_count
        FROM dbo.world w
        OUTER APPLY (
            SELECT TOP 1 gc.character_id, gc.name, gc.race, gc.level
            FROM dbo.game_character gc
            JOIN dbo.v_leaderboard lb
              ON lb.name = gc.name AND lb.world_id = gc.world_id
            WHERE gc.world_id = w.world_id AND lb.world_rank = 1
            ORDER BY gc.character_id ASC
        ) top_char
        ORDER BY w.level_req, w.name
        """
    )
    return {"stats": stats, "leaderboard": leaderboard}


@router.get("/leaderboard")
def get_leaderboard():
    return query(
        """
        SELECT name, world_id, level, world_rank
        FROM dbo.v_leaderboard
        ORDER BY world_id, world_rank, name
        """
    )
