from typing import Literal, Optional

import pyodbc
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, Field, model_validator

from auth import create_token, get_current_user_id, hash_password, verify_password
from db import execute, insert_returning_id, query, transaction, where

router = APIRouter(tags=["users"])


class Credentials(BaseModel):
    username: str = Field(min_length=3, max_length=30)
    password: str = Field(min_length=8, max_length=128)


class UserUpdate(BaseModel):
    username: Optional[str] = Field(default=None, min_length=3, max_length=30)
    password: Optional[str] = Field(default=None, min_length=8, max_length=128)

    @model_validator(mode="after")
    def _at_least_one(self):
        if self.username is None and self.password is None:
            raise ValueError("Provide at least username or password")
        return self


class FriendshipIn(BaseModel):
    friend_id: int


class FriendshipUpdate(BaseModel):
    status: Literal["pending", "accepted", "blocked"]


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


@router.get("/users")
def list_users(
    q: Optional[str] = Query(None, description="Username search"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    clauses, params = [], []
    if q:
        clauses.append("username LIKE ?")
        params.append(f"%{q}%")
    return query(
        "SELECT user_id, username FROM dbo.app_user"
        + where(clauses)
        + " ORDER BY username OFFSET ? ROWS FETCH NEXT ? ROWS ONLY",
        *params,
        offset,
        limit,
    )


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
    friends = query(
        """
        SELECT u.user_id, u.username, f.status
        FROM dbo.friendship f
        JOIN dbo.app_user u
          ON u.user_id = CASE WHEN f.user_id = ? THEN f.friend_id ELSE f.user_id END
        WHERE (f.user_id = ? OR f.friend_id = ?) AND f.status = 'accepted'
        ORDER BY u.username
        """,
        user_id,
        user_id,
        user_id,
    )
    return {**users[0], "characters": characters, "friends": friends}


@router.put("/users/{user_id}")
def update_user(
    user_id: int,
    body: UserUpdate,
    current_user_id: int = Depends(get_current_user_id),
):
    if current_user_id != user_id:
        raise HTTPException(403, "You can only update your own account")

    sets, params = [], []
    if body.username is not None:
        sets.append("username = ?")
        params.append(body.username)
    if body.password is not None:
        sets.append("password_hash = ?")
        params.append(hash_password(body.password))
    params.append(user_id)

    try:
        changed = execute(
            f"UPDATE dbo.app_user SET {', '.join(sets)} WHERE user_id = ?",
            *params,
        )
    except pyodbc.IntegrityError:
        raise HTTPException(409, "Username already taken")
    if changed == 0:
        raise HTTPException(404, "User not found")
    return query("SELECT user_id, username FROM dbo.app_user WHERE user_id = ?", user_id)[0]


@router.delete("/users/{user_id}", status_code=204)
def delete_user(user_id: int, current_user_id: int = Depends(get_current_user_id)):
    if current_user_id != user_id:
        raise HTTPException(403, "You can only delete your own account")

    with transaction() as conn:
        conn.execute(
            "DELETE FROM dbo.friendship WHERE user_id = ? OR friend_id = ?",
            user_id,
            user_id,
        )
        deleted = conn.execute(
            "DELETE FROM dbo.app_user WHERE user_id = ?",
            user_id,
        ).rowcount
        if deleted == 0:
            raise HTTPException(404, "User not found")


# ---- Friendships (friendship table) ---------------------------------------

@router.get("/users/{user_id}/friends")
def list_user_friends(
    user_id: int,
    status: Optional[Literal["pending", "accepted", "blocked"]] = "accepted",
):
    if not query("SELECT 1 AS found FROM dbo.app_user WHERE user_id = ?", user_id):
        raise HTTPException(404, "User not found")

    clauses = ["(f.user_id = ? OR f.friend_id = ?)"]
    params = [user_id, user_id, user_id, user_id]
    if status is not None:
        clauses.append("f.status = ?")
        params.append(status)

    return query(
        """
        SELECT u.user_id, u.username, f.status,
               CASE WHEN f.user_id = ? THEN 'sent' ELSE 'received' END AS direction
        FROM dbo.friendship f
        JOIN dbo.app_user u
          ON u.user_id = CASE WHEN f.user_id = ? THEN f.friend_id ELSE f.user_id END
        WHERE """
        + " AND ".join(clauses)
        + " ORDER BY u.username",
        *params,
    )


@router.get("/users/{user_id}/friend-network")
def get_friend_network(user_id: int):
    """Recursive CTE returning accepted friends up to 3 hops away."""
    if not query("SELECT 1 AS found FROM dbo.app_user WHERE user_id = ?", user_id):
        raise HTTPException(404, "User not found")

    return query(
        """
        WITH edges AS (
            SELECT user_id AS a, friend_id AS b FROM dbo.friendship WHERE status = 'accepted'
            UNION ALL
            SELECT friend_id, user_id FROM dbo.friendship WHERE status = 'accepted'
        ),
        network AS (
            SELECT b AS user_id, 1 AS depth FROM edges WHERE a = ?
            UNION ALL
            SELECT e.b, n.depth + 1
            FROM network n
            JOIN edges e ON e.a = n.user_id
            WHERE n.depth < 3
        )
        SELECT n.user_id, u.username, MIN(n.depth) AS min_depth
        FROM network n
        JOIN dbo.app_user u ON u.user_id = n.user_id
        WHERE n.user_id <> ?
        GROUP BY n.user_id, u.username
        ORDER BY min_depth, u.username
        """,
        user_id,
        user_id,
    )


@router.post("/friendships", status_code=201)
def send_friend_request(
    body: FriendshipIn,
    current_user_id: int = Depends(get_current_user_id),
):
    if body.friend_id == current_user_id:
        raise HTTPException(400, "Cannot send a friend request to yourself")
    if not query("SELECT 1 AS found FROM dbo.app_user WHERE user_id = ?", body.friend_id):
        raise HTTPException(404, "Target user not found")

    try:
        execute(
            "INSERT INTO dbo.friendship (user_id, friend_id, status) VALUES (?, ?, 'pending')",
            current_user_id,
            body.friend_id,
        )
    except pyodbc.IntegrityError:
        raise HTTPException(409, "Friendship or request already exists between these users")

    return {"user_id": current_user_id, "friend_id": body.friend_id, "status": "pending"}


@router.put("/friendships/{other_user_id}")
def update_friendship(
    other_user_id: int,
    body: FriendshipUpdate,
    current_user_id: int = Depends(get_current_user_id),
):
    rows = query(
        """
        SELECT user_id, friend_id, status
        FROM dbo.friendship
        WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)
        """,
        current_user_id,
        other_user_id,
        other_user_id,
        current_user_id,
    )
    if not rows:
        raise HTTPException(404, "Friendship not found")

    row = rows[0]
    if body.status == "accepted" and row["friend_id"] != current_user_id:
        raise HTTPException(403, "Only the recipient can accept a friend request")

    execute(
        "UPDATE dbo.friendship SET status = ? WHERE user_id = ? AND friend_id = ?",
        body.status,
        row["user_id"],
        row["friend_id"],
    )
    return {"user_id": row["user_id"], "friend_id": row["friend_id"], "status": body.status}


@router.delete("/friendships/{other_user_id}", status_code=204)
def delete_friendship(
    other_user_id: int,
    current_user_id: int = Depends(get_current_user_id),
):
    deleted = execute(
        """
        DELETE FROM dbo.friendship
        WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)
        """,
        current_user_id,
        other_user_id,
        other_user_id,
        current_user_id,
    )
    if deleted == 0:
        raise HTTPException(404, "Friendship not found")