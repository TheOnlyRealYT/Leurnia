import pyodbc
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, Field

from auth import create_token, hash_password, verify_password
from db import insert_returning_id, query

router = APIRouter(tags=["users"])


class Credentials(BaseModel):
    username: str = Field(min_length=3, max_length=30)
    password: str = Field(min_length=8, max_length=128)


@router.post("/register", status_code=201)
def register(body: Credentials):
    try:
        user_id = insert_returning_id(
            "INSERT INTO dbo.app_user (username, password_hash) VALUES (?, ?)",
            body.username,
            hash_password(body.password),
        )
    except pyodbc.IntegrityError:
        raise HTTPException(409, "Username already taken")
    return {"user_id": user_id, "username": body.username}


@router.post("/login")
def login(form: OAuth2PasswordRequestForm = Depends()):
    rows = query(
        "SELECT user_id, password_hash FROM dbo.app_user WHERE username = ?",
        form.username,
    )
    if not rows or not verify_password(form.password, rows[0]["password_hash"]):
        raise HTTPException(401, "Wrong username or password")
    return {"access_token": create_token(rows[0]["user_id"]), "token_type": "bearer"}


@router.get("/users/{user_id}")
def get_user(user_id: int):
    users = query("SELECT user_id, username FROM dbo.app_user WHERE user_id = ?", user_id)
    if not users:
        raise HTTPException(404, "User not found")
    characters = query(
        """
        SELECT c.character_id, c.name, c.race, c.level, c.image_url, w.name AS world
        FROM dbo.game_character c
        JOIN dbo.world w ON w.world_id = c.world_id
        WHERE c.user_id = ?
        ORDER BY c.name
        """,
        user_id,
    )
    return {**users[0], "characters": characters}