"""
Home Needs per-user notification scheduler.

Run from the backend folder:
    python notification_scheduler.py

This scheduler deliberately reuses app.py's notification generator so that
expiry, low-stock, AI prediction, product-level overrides, notification
history, and FCM delivery all follow the same per-user rules as the app.

Run this as a separate Render Background Worker (or another always-on worker).
Do not run multiple copies of this scheduler at the same time.
"""

import time
from datetime import datetime

from app import (
    IST,
    _ensure_user_reminder_settings,
    _generate_notifications_for_user,
    get_connection,
)


CHECK_INTERVAL_SECONDS = 30
_last_run_by_user = {}


def run_reminder_check():
    """Run due notifications independently for every registered user."""
    connection = None
    cursor = None
    completed_users = 0

    try:
        connection = get_connection()
        cursor = connection.cursor(dictionary=True)
        now = datetime.now(IST)
        today_key = now.date().isoformat()
        current_time = now.strftime("%H:%M")

        cursor.execute("SELECT id FROM users ORDER BY id")
        users = cursor.fetchall() or []

        for user in users:
            user_id = user.get("id")
            if user_id is None:
                continue

            try:
                settings = _ensure_user_reminder_settings(cursor, user_id)
                reminder_time = settings.get("reminder_time") or "08:00:00"

                # MySQL TIME values may be returned as timedelta or text.
                if hasattr(reminder_time, "total_seconds"):
                    seconds = int(reminder_time.total_seconds())
                    scheduled_time = (
                        f"{seconds // 3600:02d}:{(seconds % 3600) // 60:02d}"
                    )
                else:
                    scheduled_time = str(reminder_time)[:5]

                if current_time < scheduled_time:
                    continue

                if _last_run_by_user.get(user_id) == today_key:
                    continue

                created = _generate_notifications_for_user(cursor, user_id)
                connection.commit()
                _last_run_by_user[user_id] = today_key
                completed_users += 1

                print(
                    f"[NOTIFICATION SCHEDULER] user_id={user_id}: "
                    f"check completed; {created} new notification(s).",
                    flush=True,
                )

            except Exception as user_error:
                connection.rollback()
                print(
                    f"[NOTIFICATION SCHEDULER] user_id={user_id} failed: "
                    f"{user_error}",
                    flush=True,
                )

        return completed_users

    except Exception as error:
        if connection:
            connection.rollback()
        print(f"[NOTIFICATION SCHEDULER] Check failed: {error}", flush=True)
        return 0

    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


if __name__ == "__main__":
    print(
        "Home Needs per-user notification scheduler started "
        f"(timezone: {IST}).",
        flush=True,
    )

    while True:
        run_reminder_check()
        time.sleep(CHECK_INTERVAL_SECONDS)
