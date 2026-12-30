"""Shared family-scope helpers for Home Needs / HomyCare Flask blueprints.

A family ID is always resolved from the authenticated session's active
family_members row. Never accept a family ID from request JSON/query params.
"""

from flask import session


def get_active_family_id(cursor, user_id=None):
    user_id = user_id if user_id is not None else session.get("user_id")
    if not user_id:
        return None
    cursor.execute("""
        SELECT family_id
        FROM family_members
        WHERE user_id = %s AND status = 'active'
        ORDER BY id ASC
        LIMIT 1
    """, (user_id,))
    row = cursor.fetchone()
    if not row:
        return None
    return row.get("family_id") if isinstance(row, dict) else row[0]


def household_scope(cursor, user_id):
    """Return (family_id, owner_user_id) for safe family-or-personal scope."""
    family_id = get_active_family_id(cursor, user_id)
    return family_id, (None if family_id is not None else user_id)


def product_scope_sql(alias, family_id, user_id):
    """SQL predicate and params for products; alias must be a trusted SQL alias."""
    if family_id is not None:
        return f"{alias}.family_id = %s", (family_id,)
    return f"{alias}.user_id = %s", (user_id,)


def parent_scope_sql(alias, family_id, user_id):
    """SQL predicate for rows carrying family_id and legacy user_id."""
    if family_id is not None:
        return f"{alias}.family_id = %s", (family_id,)
    return f"{alias}.user_id = %s", (user_id,)
