USE RPGWorld;
GO

CREATE OR ALTER TRIGGER dbo.trg_character_world_level
ON dbo.game_character
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM inserted i
        JOIN dbo.world w ON w.world_id = i.world_id
        WHERE i.level < w.level_req
    )
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 50001, 'Character level is below the requirement of the world.', 1;
    END
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_character_loot_level
ON dbo.character_loot
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM inserted i
        JOIN dbo.game_character c ON c.character_id = i.character_id
        JOIN dbo.loot l           ON l.loot_id      = i.loot_id
        WHERE c.level < l.level_req
    )
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 50002, 'Character level is below the requirement of the loot item.', 1;
    END
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_character_quest_level
ON dbo.character_quest
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM inserted i
        JOIN dbo.game_character c ON c.character_id = i.character_id
        JOIN dbo.quest q          ON q.quest_id     = i.quest_id
        WHERE c.level < q.level_req
    )
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 50003, 'Character level is below the requirement of the quest.', 1;
    END
END;
GO
