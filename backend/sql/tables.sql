USE RPGWorld;
GO

-- =====================================================================
-- Tables, in dependency order (a table must come after every table
-- its foreign keys point to). Safe to rerun: existing tables are skipped.
-- =====================================================================

-- USER ---------------------------------------------------------------
IF OBJECT_ID(N'dbo.app_user', N'U') IS NULL
CREATE TABLE dbo.app_user (
    user_id       INT IDENTITY(1,1) PRIMARY KEY,
    username      VARCHAR(30)  NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL
);
GO

-- WORLD --------------------------------------------------------------
IF OBJECT_ID(N'dbo.world', N'U') IS NULL
CREATE TABLE dbo.world (
    world_id  INT IDENTITY(1,1) PRIMARY KEY,
    name      VARCHAR(50) NOT NULL UNIQUE,
    level_req INT NOT NULL DEFAULT 1 CHECK (level_req >= 1)
);
GO

-- CHARACTER ----------------------------------------------------------
IF OBJECT_ID(N'dbo.game_character', N'U') IS NULL
CREATE TABLE dbo.game_character (
    character_id INT IDENTITY(1,1) PRIMARY KEY,
    user_id      INT NOT NULL REFERENCES dbo.app_user(user_id) ON DELETE CASCADE,
    world_id     INT NOT NULL REFERENCES dbo.world(world_id),  -- no cascade: protects characters
    name         VARCHAR(40) NOT NULL UNIQUE,
    gender       VARCHAR(6)  NOT NULL CHECK (gender IN ('Male', 'Female')),
    race         VARCHAR(30) NOT NULL,
    appearance   NVARCHAR(MAX) NULL,
    image_url    VARCHAR(500)  NULL,
    level        INT NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 100)
);
GO

-- NPC ----------------------------------------------------------------
IF OBJECT_ID(N'dbo.npc', N'U') IS NULL
CREATE TABLE dbo.npc (
    npc_id   INT IDENTITY(1,1) PRIMARY KEY,
    name     VARCHAR(50) NOT NULL,
    location VARCHAR(80) NOT NULL
);
GO

-- QUEST (npc_quest is 1:m, so it needs npc to exist first) -----------
IF OBJECT_ID(N'dbo.quest', N'U') IS NULL
CREATE TABLE dbo.quest (
    quest_id  INT IDENTITY(1,1) PRIMARY KEY,
    npc_id    INT NOT NULL,
    title     VARCHAR(80) NOT NULL,
    exp       INT NOT NULL CHECK (exp >= 0),
    level_req INT NOT NULL DEFAULT 1 CHECK (level_req >= 1),

    FOREIGN KEY (npc_id) REFERENCES dbo.npc(npc_id) ON DELETE CASCADE
);
GO

-- LOOT ---------------------------------------------------------------
IF OBJECT_ID(N'dbo.loot', N'U') IS NULL
CREATE TABLE dbo.loot (
    loot_id   INT IDENTITY(1,1) PRIMARY KEY,
    name      VARCHAR(50) NOT NULL,
    type      VARCHAR(30) NOT NULL,
    level_req INT NOT NULL DEFAULT 1 CHECK (level_req >= 1),
    damage    INT NOT NULL DEFAULT 0 CHECK (damage >= 0),
    buff      VARCHAR(100)
);
GO

-- ENEMY --------------------------------------------------------------
IF OBJECT_ID(N'dbo.enemy', N'U') IS NULL
CREATE TABLE dbo.enemy (
    enemy_id INT IDENTITY(1,1) PRIMARY KEY,
    world_id INT NOT NULL REFERENCES dbo.world(world_id) ON DELETE CASCADE,
    name     VARCHAR(50) NOT NULL,
    type     VARCHAR(30) NOT NULL,
    level    INT NOT NULL CHECK (level >= 1)
);
GO

-- ABILITY (weak entity: key is character_id + name) -------------------
IF OBJECT_ID(N'dbo.ability', N'U') IS NULL
CREATE TABLE dbo.ability (
    character_id INT NOT NULL,
    name         VARCHAR(50) NOT NULL,
    type         VARCHAR(30) NOT NULL,
    healing      INT NOT NULL DEFAULT 0 CHECK (healing >= 0),
    damage       INT NOT NULL DEFAULT 0 CHECK (damage >= 0),

    PRIMARY KEY (character_id, name),

    FOREIGN KEY (character_id)
        REFERENCES dbo.game_character(character_id) ON DELETE CASCADE
);
GO

-- JUNCTION TABLES ----------------------------------------------------
IF OBJECT_ID(N'dbo.character_enemy_kill', N'U') IS NULL
CREATE TABLE dbo.character_enemy_kill (
    kill_id      INT IDENTITY(1,1) PRIMARY KEY,
    character_id INT NOT NULL REFERENCES dbo.game_character(character_id) ON DELETE CASCADE,
    enemy_id     INT NOT NULL REFERENCES dbo.enemy(enemy_id) ON DELETE CASCADE,
    killed_at    DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);
GO

IF OBJECT_ID(N'dbo.character_quest', N'U') IS NULL
CREATE TABLE dbo.character_quest (
    character_id INT NOT NULL,
    quest_id     INT NOT NULL,
    started_at   DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    completed_at DATETIME2,

    PRIMARY KEY (character_id, quest_id),

    FOREIGN KEY (character_id) REFERENCES dbo.game_character(character_id) ON DELETE CASCADE,
    FOREIGN KEY (quest_id)     REFERENCES dbo.quest(quest_id)               ON DELETE CASCADE,

    CHECK (completed_at IS NULL OR completed_at >= started_at)
);
GO

IF OBJECT_ID(N'dbo.character_loot', N'U') IS NULL
CREATE TABLE dbo.character_loot (
    character_id INT NOT NULL,
    loot_id      INT NOT NULL,

    PRIMARY KEY (character_id, loot_id),

    FOREIGN KEY (character_id) REFERENCES dbo.game_character(character_id) ON DELETE CASCADE,
    FOREIGN KEY (loot_id)      REFERENCES dbo.loot(loot_id)                ON DELETE CASCADE
);
GO

IF OBJECT_ID(N'dbo.character_npc', N'U') IS NULL
CREATE TABLE dbo.character_npc (
    character_id   INT NOT NULL,
    npc_id         INT NOT NULL,
    relation_level INT NOT NULL DEFAULT 0 CHECK (relation_level >= 0),

    PRIMARY KEY (character_id, npc_id),

    FOREIGN KEY (character_id) REFERENCES dbo.game_character(character_id) ON DELETE CASCADE,
    FOREIGN KEY (npc_id)       REFERENCES dbo.npc(npc_id)                  ON DELETE CASCADE
);
GO

IF OBJECT_ID(N'dbo.quest_loot', N'U') IS NULL
CREATE TABLE dbo.quest_loot (
    quest_id INT NOT NULL,
    loot_id  INT NOT NULL,

    PRIMARY KEY (quest_id, loot_id),

    FOREIGN KEY (quest_id) REFERENCES dbo.quest(quest_id) ON DELETE CASCADE,
    FOREIGN KEY (loot_id)  REFERENCES dbo.loot(loot_id)   ON DELETE CASCADE
);
GO

-- TRIGGER: a character's level must meet its world's level_req --------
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

-- INDEXES (foreign keys that aren't the first column of a primary key) --
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_character_user' AND object_id = OBJECT_ID(N'dbo.game_character'))
    CREATE INDEX IX_character_user ON dbo.game_character(user_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_character_world' AND object_id = OBJECT_ID(N'dbo.game_character'))
    CREATE INDEX IX_character_world ON dbo.game_character(world_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_enemy_world' AND object_id = OBJECT_ID(N'dbo.enemy'))
    CREATE INDEX IX_enemy_world ON dbo.enemy(world_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_quest_npc' AND object_id = OBJECT_ID(N'dbo.quest'))
    CREATE INDEX IX_quest_npc ON dbo.quest(npc_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_kill_enemy' AND object_id = OBJECT_ID(N'dbo.character_enemy_kill'))
    CREATE INDEX IX_kill_enemy ON dbo.character_enemy_kill(enemy_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_kill_character' AND object_id = OBJECT_ID(N'dbo.character_enemy_kill'))
    CREATE INDEX IX_kill_character ON dbo.character_enemy_kill(character_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_character_loot_loot' AND object_id = OBJECT_ID(N'dbo.character_loot'))
    CREATE INDEX IX_character_loot_loot ON dbo.character_loot(loot_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_character_quest_quest' AND object_id = OBJECT_ID(N'dbo.character_quest'))
    CREATE INDEX IX_character_quest_quest ON dbo.character_quest(quest_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_character_npc_npc' AND object_id = OBJECT_ID(N'dbo.character_npc'))
    CREATE INDEX IX_character_npc_npc ON dbo.character_npc(npc_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_quest_loot_loot' AND object_id = OBJECT_ID(N'dbo.quest_loot'))
    CREATE INDEX IX_quest_loot_loot ON dbo.quest_loot(loot_id);
GO

-- FRIENDSHIP (recursive many-to-many on app_user) -------------------
-- No ON DELETE CASCADE here: SQL Server refuses two cascading keys to the same
-- parent ("multiple cascade paths"). sp_delete_user removes friendships instead.
IF OBJECT_ID(N'dbo.friendship', N'U') IS NULL
CREATE TABLE dbo.friendship (
    user_id   INT NOT NULL REFERENCES dbo.app_user(user_id),  -- sent the request
    friend_id INT NOT NULL REFERENCES dbo.app_user(user_id),  -- received it
    status    VARCHAR(10) NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending', 'accepted', 'blocked')),
    -- the same two users can be linked only once, in either direction
    pair_low  AS (CASE WHEN user_id < friend_id THEN user_id ELSE friend_id END) PERSISTED,
    pair_high AS (CASE WHEN user_id < friend_id THEN friend_id ELSE user_id END) PERSISTED,
    PRIMARY KEY (user_id, friend_id),
    UNIQUE (pair_low, pair_high),
    CHECK (user_id <> friend_id)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_friendship_friend' AND object_id = OBJECT_ID(N'dbo.friendship'))
    CREATE INDEX IX_friendship_friend ON dbo.friendship(friend_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_character_world_level' AND object_id = OBJECT_ID(N'dbo.game_character'))
    CREATE INDEX idx_character_world_level ON dbo.game_character(world_id, level);
GO

-- TRIGGER: a character's level must meet its loot's level_req --------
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

-- TRIGGER: a character's level must meet its quest's level_req -------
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