from fastapi import FastAPI

import characters
import enemies
import ingest
import loot
import npcs
import quests
import users
import worlds

app = FastAPI(title="RPG World")

for module in (users, characters, worlds, enemies, npcs, quests, loot, ingest):
    app.include_router(module.router)