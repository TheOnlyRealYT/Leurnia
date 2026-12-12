from contextlib import contextmanager

import pyodbc

from config import DB_DRIVER, DB_NAME, DB_PASSWORD, DB_SERVER, DB_USER


def connect(database=None, autocommit=True):
    auth = (
        f"UID={DB_USER};PWD={{{DB_PASSWORD}}};"
        if DB_USER
        else "Trusted_Connection=yes;"
    )
    return pyodbc.connect(
        f"DRIVER={{{DB_DRIVER}}};"
        f"SERVER={DB_SERVER};DATABASE={database or DB_NAME};"
        f"{auth}TrustServerCertificate=yes;",
        autocommit=autocommit,
    )


def where(clauses):
    """Turn a list of 'col = ?' conditions into a WHERE clause (or nothing)."""
    return (" WHERE " + " AND ".join(clauses)) if clauses else ""


def query(sql, *params):
    """Run a SELECT and return a list of dicts."""
    conn = connect()
    try:
        cursor = conn.execute(sql, *params)
        cols = [c[0] for c in cursor.description]
        return [dict(zip(cols, row)) for row in cursor.fetchall()]
    finally:
        conn.close()


def execute(sql, *params):
    """Run an INSERT/UPDATE/DELETE and return the number of rows affected."""
    conn = connect()
    try:
        return conn.execute(sql, *params).rowcount
    finally:
        conn.close()


def insert_returning_id(sql, *params):
    """Run an INSERT and return the new identity value.

    OUTPUT can't be used on tables with triggers, so we use SCOPE_IDENTITY().
    """
    conn = connect()
    try:
        cursor = conn.execute(
            "SET NOCOUNT ON; " + sql + "; SELECT CAST(SCOPE_IDENTITY() AS INT);",
            *params,
        )
        return cursor.fetchone()[0]
    finally:
        conn.close()


@contextmanager
def transaction():
    """Yield a connection with autocommit=False; commit on success or rollback on error."""
    conn = connect(autocommit=False)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()