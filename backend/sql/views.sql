USE RPGWorld;
GO

CREATE OR ALTER VIEW dbo.v_character_profile AS
SELECT c.character_id, c.name, c.race, c.gender, c.level, c.image_url,
       u.username AS owner,
       w.name     AS world,
       (SELECT COUNT(*) FROM dbo.character_enemy_kill k
        WHERE k.character_id = c.character_id) AS enemies_killed,
       (SELECT COUNT(*) FROM dbo.character_quest q
        WHERE q.character_id = c.character_id
          AND q.completed_at IS NOT NULL)      AS quests_completed,
       (SELECT COUNT(*) FROM dbo.ability a
        WHERE a.character_id = c.character_id) AS abilities
FROM dbo.game_character c
JOIN dbo.app_user u ON u.user_id  = c.user_id
JOIN dbo.world    w ON w.world_id = c.world_id;
GO

CREATE OR ALTER VIEW dbo.v_leaderboard AS
SELECT name, world_id, level,
       RANK() OVER (PARTITION BY world_id ORDER BY level DESC) AS world_rank
FROM dbo.game_character;
GO
