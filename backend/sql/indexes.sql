USE RPGWorld;
GO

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
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_friendship_friend' AND object_id = OBJECT_ID(N'dbo.friendship'))
    CREATE INDEX IX_friendship_friend ON dbo.friendship(friend_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_character_world_level' AND object_id = OBJECT_ID(N'dbo.game_character'))
    CREATE INDEX idx_character_world_level ON dbo.game_character(world_id, level);
GO
