USE RPGWorld;
GO

CREATE OR ALTER PROCEDURE dbo.sp_create_character
    @user_id    INT,
    @world_id   INT,
    @name       VARCHAR(40),
    @gender     VARCHAR(6),
    @race       VARCHAR(30),
    @appearance NVARCHAR(MAX) = NULL,
    @image_url  VARCHAR(500)  = NULL,
    @level      INT           = 1
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        INSERT INTO dbo.game_character
            (user_id, world_id, name, gender, race, appearance, image_url, level)
        VALUES
            (@user_id, @world_id, @name, @gender, @race, @appearance, @image_url, @level);

        SELECT CAST(SCOPE_IDENTITY() AS INT) AS character_id;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_send_friend_request
    @user_id   INT,
    @friend_id INT
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        INSERT INTO dbo.friendship (user_id, friend_id, status)
        VALUES (@user_id, @friend_id, 'pending');
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_respond_friend_request
    @responder_id INT,
    @sender_id    INT,
    @new_status   VARCHAR(10)
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        UPDATE dbo.friendship
        SET status = @new_status
        WHERE user_id   = @sender_id
          AND friend_id = @responder_id
          AND status    = 'pending';

        IF @@ROWCOUNT = 0
        BEGIN
            ;THROW 50011, 'Pending friend request not found.', 1;
        END
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_start_quest
    @character_id INT,
    @quest_id     INT
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        INSERT INTO dbo.character_quest (character_id, quest_id)
        VALUES (@character_id, @quest_id);
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_complete_quest
    @character_id INT,
    @quest_id     INT
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        UPDATE dbo.character_quest
        SET completed_at = SYSDATETIME()
        WHERE character_id = @character_id
          AND quest_id     = @quest_id
          AND completed_at IS NULL;

        IF @@ROWCOUNT = 0
        BEGIN
            ;THROW 50010, 'Quest is not active or already completed.', 1;
        END

        INSERT INTO dbo.character_loot (character_id, loot_id)
        SELECT @character_id, ql.loot_id
        FROM dbo.quest_loot ql
        WHERE ql.quest_id = @quest_id
          AND NOT EXISTS (
              SELECT 1
              FROM dbo.character_loot cl
              WHERE cl.character_id = @character_id
                AND cl.loot_id      = ql.loot_id
          );

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_delete_user
    @user_id INT
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DELETE FROM dbo.friendship
        WHERE user_id = @user_id OR friend_id = @user_id;

        DELETE FROM dbo.app_user
        WHERE user_id = @user_id;

        IF @@ROWCOUNT = 0
        BEGIN
            ;THROW 50012, 'User not found.', 1;
        END

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
