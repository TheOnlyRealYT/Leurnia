import datetime as dt
from dataclasses import dataclass
from typing import Any, Callable, Literal, Optional

import pyodbc
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, TypeAdapter, ValidationError, model_validator

from auth import hash_password
from db import transaction

router = APIRouter(prefix="/ingest", tags=["ingest"])


# ---- Pydantic schemas matching every table in the PDF --------------------

class UserIngest(BaseModel):
    user_id: Optional[int] = Field(default=None, ge=1)
    username: str = Field(min_length=3, max_length=30)
    password: Optional[str] = Field(default=None, min_length=1, max_length=128)
    password_hash: Optional[str] = Field(default=None, max_length=255)

    @model_validator(mode="after")
    def _require_password_or_hash(self):
        if not self.password and not self.password_hash:
            raise ValueError("Either password or password_hash must be provided")
        return self


class FriendshipIngest(BaseModel):
    user_id: int
    friend_id: int
    status: Literal["pending", "accepted", "blocked"] = "pending"


class WorldIngest(BaseModel):
    world_id: Optional[int] = Field(default=None, ge=1)
    name: str = Field(min_length=1, max_length=50)
    level_req: int = Field(default=1, ge=1)


class NpcIngest(BaseModel):
    npc_id: Optional[int] = Field(default=None, ge=1)
    name: str = Field(min_length=1, max_length=50)
    location: str = Field(min_length=1, max_length=80)


class LootIngest(BaseModel):
    loot_id: Optional[int] = Field(default=None, ge=1)
    name: str = Field(min_length=1, max_length=50)
    type: str = Field(min_length=1, max_length=30)
    level_req: int = Field(default=1, ge=1)
    damage: int = Field(default=0, ge=0)
    buff: Optional[str] = Field(default=None, max_length=100)


class CharacterIngest(BaseModel):
    character_id: Optional[int] = Field(default=None, ge=1)
    user_id: int
    world_id: int
    name: str = Field(min_length=1, max_length=40)
    gender: Literal["Male", "Female"]
    race: str = Field(min_length=1, max_length=30)
    appearance: Optional[str] = None
    image_url: Optional[str] = Field(default=None, max_length=500)
    level: int = Field(default=1, ge=1, le=100)


class EnemyIngest(BaseModel):
    enemy_id: Optional[int] = Field(default=None, ge=1)
    world_id: int
    name: str = Field(min_length=1, max_length=50)
    type: str = Field(min_length=1, max_length=30)
    level: int = Field(ge=1)


class QuestIngest(BaseModel):
    quest_id: Optional[int] = Field(default=None, ge=1)
    npc_id: int
    title: str = Field(min_length=1, max_length=80)
    exp: int = Field(ge=0)
    level_req: int = Field(default=1, ge=1)


class AbilityIngest(BaseModel):
    character_id: int
    name: str = Field(min_length=1, max_length=50)
    type: str = Field(min_length=1, max_length=30)
    healing: int = Field(default=0, ge=0)
    damage: int = Field(default=0, ge=0)


class KillIngest(BaseModel):
    kill_id: Optional[int] = Field(default=None, ge=1)
    character_id: int
    enemy_id: int
    killed_at: Optional[dt.datetime] = None


class CharacterQuestIngest(BaseModel):
    character_id: int
    quest_id: int
    started_at: Optional[dt.datetime] = None
    completed_at: Optional[dt.datetime] = None


class CharacterLootIngest(BaseModel):
    character_id: int
    loot_id: int


class CharacterNpcIngest(BaseModel):
    character_id: int
    npc_id: int
    relation_level: int = Field(default=0, ge=0)


class QuestLootIngest(BaseModel):
    quest_id: int
    loot_id: int


class IngestPayload(BaseModel):
    app_user: list[UserIngest] = Field(default_factory=list)
    friendship: list[FriendshipIngest] = Field(default_factory=list)
    world: list[WorldIngest] = Field(default_factory=list)
    npc: list[NpcIngest] = Field(default_factory=list)
    loot: list[LootIngest] = Field(default_factory=list)
    game_character: list[CharacterIngest] = Field(default_factory=list)
    enemy: list[EnemyIngest] = Field(default_factory=list)
    quest: list[QuestIngest] = Field(default_factory=list)
    ability: list[AbilityIngest] = Field(default_factory=list)
    character_enemy_kill: list[KillIngest] = Field(default_factory=list)
    character_quest: list[CharacterQuestIngest] = Field(default_factory=list)
    character_loot: list[CharacterLootIngest] = Field(default_factory=list)
    character_npc: list[CharacterNpcIngest] = Field(default_factory=list)
    quest_loot: list[QuestLootIngest] = Field(default_factory=list)


# ---- Table metadata in topological dependency order --------------------

@dataclass(frozen=True)
class _TableSpec:
    table_name: str
    model: type[BaseModel]
    id_field: Optional[str]
    columns: tuple[str, ...]
    placeholders: Optional[tuple[str, ...]]
    extract: Callable[[Any], tuple[Any, ...]]


def _user_values(u: UserIngest) -> tuple[Any, ...]:
    pw_hash = u.password_hash or hash_password(u.password)  # type: ignore[arg-type]
    return (u.username, pw_hash)


TABLE_SPECS: tuple[_TableSpec, ...] = (
    _TableSpec(
        table_name="app_user",
        model=UserIngest,
        id_field="user_id",
        columns=("username", "password_hash"),
        placeholders=None,
        extract=_user_values,
    ),
    _TableSpec(
        table_name="friendship",
        model=FriendshipIngest,
        id_field=None,
        columns=("user_id", "friend_id", "status"),
        placeholders=None,
        extract=lambda r: (r.user_id, r.friend_id, r.status),
    ),
    _TableSpec(
        table_name="world",
        model=WorldIngest,
        id_field="world_id",
        columns=("name", "level_req"),
        placeholders=None,
        extract=lambda r: (r.name, r.level_req),
    ),
    _TableSpec(
        table_name="npc",
        model=NpcIngest,
        id_field="npc_id",
        columns=("name", "location"),
        placeholders=None,
        extract=lambda r: (r.name, r.location),
    ),
    _TableSpec(
        table_name="loot",
        model=LootIngest,
        id_field="loot_id",
        columns=("name", "type", "level_req", "damage", "buff"),
        placeholders=None,
        extract=lambda r: (r.name, r.type, r.level_req, r.damage, r.buff),
    ),
    _TableSpec(
        table_name="game_character",
        model=CharacterIngest,
        id_field="character_id",
        columns=("user_id", "world_id", "name", "gender", "race", "appearance", "image_url", "level"),
        placeholders=None,
        extract=lambda r: (r.user_id, r.world_id, r.name, r.gender, r.race, r.appearance, r.image_url, r.level),
    ),
    _TableSpec(
        table_name="enemy",
        model=EnemyIngest,
        id_field="enemy_id",
        columns=("world_id", "name", "type", "level"),
        placeholders=None,
        extract=lambda r: (r.world_id, r.name, r.type, r.level),
    ),
    _TableSpec(
        table_name="quest",
        model=QuestIngest,
        id_field="quest_id",
        columns=("npc_id", "title", "exp", "level_req"),
        placeholders=None,
        extract=lambda r: (r.npc_id, r.title, r.exp, r.level_req),
    ),
    _TableSpec(
        table_name="ability",
        model=AbilityIngest,
        id_field=None,
        columns=("character_id", "name", "type", "healing", "damage"),
        placeholders=None,
        extract=lambda r: (r.character_id, r.name, r.type, r.healing, r.damage),
    ),
    _TableSpec(
        table_name="character_enemy_kill",
        model=KillIngest,
        id_field="kill_id",
        columns=("character_id", "enemy_id", "killed_at"),
        placeholders=("?", "?", "COALESCE(CAST(? AS DATETIME2), SYSDATETIME())"),
        extract=lambda r: (r.character_id, r.enemy_id, r.killed_at),
    ),
    _TableSpec(
        table_name="character_quest",
        model=CharacterQuestIngest,
        id_field=None,
        columns=("character_id", "quest_id", "started_at", "completed_at"),
        placeholders=("?", "?", "COALESCE(CAST(? AS DATETIME2), SYSDATETIME())", "?"),
        extract=lambda r: (r.character_id, r.quest_id, r.started_at, r.completed_at),
    ),
    _TableSpec(
        table_name="character_loot",
        model=CharacterLootIngest,
        id_field=None,
        columns=("character_id", "loot_id"),
        placeholders=None,
        extract=lambda r: (r.character_id, r.loot_id),
    ),
    _TableSpec(
        table_name="character_npc",
        model=CharacterNpcIngest,
        id_field=None,
        columns=("character_id", "npc_id", "relation_level"),
        placeholders=None,
        extract=lambda r: (r.character_id, r.npc_id, r.relation_level),
    ),
    _TableSpec(
        table_name="quest_loot",
        model=QuestLootIngest,
        id_field=None,
        columns=("quest_id", "loot_id"),
        placeholders=None,
        extract=lambda r: (r.quest_id, r.loot_id),
    ),
)

SPEC_BY_NAME = {spec.table_name: spec for spec in TABLE_SPECS}


def _ingest_table_rows(conn: pyodbc.Connection, spec: _TableSpec, rows: list[BaseModel]) -> list[int]:
    if not rows:
        return []

    full_table = f"dbo.{spec.table_name}"
    val_placeholders = spec.placeholders or tuple("?" for _ in spec.columns)

    explicit_ids = False
    if spec.id_field is not None:
        id_flags = [getattr(row, spec.id_field) is not None for row in rows]
        if any(id_flags) and not all(id_flags):
            raise HTTPException(
                400,
                f"Cannot mix explicit and omitted '{spec.id_field}' values in '{spec.table_name}'",
            )
        explicit_ids = all(id_flags)

    inserted_ids: list[int] = []
    if explicit_ids:
        cols_sql = ", ".join((spec.id_field, *spec.columns))  # type: ignore[arg-type]
        vals_sql = ", ".join(("?", *val_placeholders))
        sql = f"INSERT INTO {full_table} ({cols_sql}) VALUES ({vals_sql})"
        conn.execute(f"SET IDENTITY_INSERT {full_table} ON")
        try:
            for row in rows:
                row_id = getattr(row, spec.id_field)  # type: ignore[arg-type]
                conn.execute(sql, row_id, *spec.extract(row))
                inserted_ids.append(row_id)
        finally:
            try:
                conn.execute(f"SET IDENTITY_INSERT {full_table} OFF")
            except pyodbc.Error:
                pass
    else:
        cols_sql = ", ".join(spec.columns)
        vals_sql = ", ".join(val_placeholders)
        sql = f"INSERT INTO {full_table} ({cols_sql}) VALUES ({vals_sql})"
        if spec.id_field is not None:
            sql_with_id = f"SET NOCOUNT ON; {sql}; SELECT CAST(SCOPE_IDENTITY() AS INT);"
            for row in rows:
                new_id = conn.execute(sql_with_id, *spec.extract(row)).fetchone()[0]
                inserted_ids.append(new_id)
        else:
            for row in rows:
                conn.execute(sql, *spec.extract(row))

    return inserted_ids


def _translate_ingest_error(table_name: str, e: pyodbc.Error) -> HTTPException:
    msg = str(e)
    if "below the requirement" in msg:
        return HTTPException(400, f"Trigger rejected row in '{table_name}': {msg}")
    if isinstance(e, pyodbc.IntegrityError):
        upper = msg.upper()
        if "UNIQUE" in upper or "PRIMARY KEY" in upper:
            return HTTPException(409, f"Duplicate key or unique violation in '{table_name}': {msg}")
        return HTTPException(400, f"Constraint violation in '{table_name}': {msg}")
    return HTTPException(500, f"Database error in '{table_name}': {msg}")


def _run_ingest(batches: list[tuple[_TableSpec, list[BaseModel]]]) -> dict[str, Any]:
    inserted_counts: dict[str, int] = {}
    created_ids: dict[str, list[int]] = {}
    current_table = ""

    try:
        with transaction() as conn:
            for spec, rows in batches:
                if not rows:
                    continue
                current_table = spec.table_name
                ids = _ingest_table_rows(conn, spec, rows)
                inserted_counts[spec.table_name] = len(rows)
                if ids:
                    created_ids[spec.table_name] = ids
    except HTTPException:
        raise
    except pyodbc.Error as e:
        raise _translate_ingest_error(current_table, e)

    return {
        "inserted": inserted_counts,
        "ids": created_ids,
        "total_rows": sum(inserted_counts.values()),
    }


@router.post("", status_code=201)
def ingest_all(payload: IngestPayload):
    """Ingest rows into any or all 14 tables in dependency order within one transaction."""
    batches = [(spec, getattr(payload, spec.table_name)) for spec in TABLE_SPECS]
    if not any(rows for _, rows in batches):
        raise HTTPException(400, "No rows provided in ingestion payload")
    return _run_ingest(batches)


@router.post("/{table_name}", status_code=201)
def ingest_table(table_name: str, rows: list[dict[str, Any]]):
    """Ingest a JSON array of rows into a single specified table within one transaction."""
    spec = SPEC_BY_NAME.get(table_name)
    if spec is None:
        valid = ", ".join(SPEC_BY_NAME)
        raise HTTPException(404, f"Unknown table '{table_name}'. Valid tables: {valid}")
    if not rows:
        raise HTTPException(400, "No rows provided")
    try:
        validated = TypeAdapter(list[spec.model]).validate_python(rows)  # type: ignore[valid-type]
    except ValidationError as e:
        raise HTTPException(422, e.errors())
    return _run_ingest([(spec, validated)])
