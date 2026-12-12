from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import admin
import characters
import enemies
import home
import ingest
import loot
import npcs
import quests
import users
import worlds

app = FastAPI(title="RPG World")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

for module in (home, users, characters, worlds, enemies, npcs, quests, loot, ingest, admin):
    app.include_router(module.router)