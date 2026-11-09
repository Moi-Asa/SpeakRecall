"""Read-only learning activity from completed, owner-scoped saved history."""
import asyncio
from datetime import datetime, timedelta, timezone

JST = timezone(timedelta(hours=9))


def learning_summary(sessions, reviews, now=None):
    now = now or datetime.now(timezone.utc)
    today = now.astimezone(JST).date()
    events = {}
    # Binary sessions take precedence over their mirrored review_history record.
    for rows, id_field, date_field in ((sessions, 'session_id', 'completed_at'), (reviews, 'event_id', 'practiced_at')):
        for row in rows:
            event_id, stamp = row.get(id_field), row.get(date_field)
            if not event_id or not stamp or event_id in events:
                continue
            try:
                moment = datetime.fromisoformat(stamp.replace('Z', '+00:00'))
                if moment.tzinfo is None:
                    continue
                day = moment.astimezone(JST).date()
            except (ValueError, TypeError, AttributeError):
                continue
            if day <= today:
                events[event_id] = day
    daily = {}
    for day in events.values():
        daily[day] = daily.get(day, 0) + 1
    longest = run = 0
    previous = None
    for day in sorted(daily):
        run = run + 1 if previous is not None and day == previous + timedelta(days=1) else 1
        longest = max(longest, run)
        previous = day
    cursor = today if today in daily else today - timedelta(days=1)
    current = 0
    while cursor in daily:
        current += 1
        cursor -= timedelta(days=1)
    return {'today': today.isoformat(), 'today_completed': today in daily,
            'current_streak': current, 'longest_streak': longest,
            'active_days': len(daily), 'total_sessions': len(events),
            'days': [{'day': day.isoformat(), 'sessions': count} for day, count in sorted(daily.items())]}


async def saved_learning_stats(cloud, user):
    async def rows(table, fields, order, filters=''):
        result = []
        while True:
            page = await cloud.rest('GET', f'{table}?select={fields}&{filters}order={order}&limit=500&offset={len(result)}', user=user)
            result.extend(page)
            if len(page) < 500:
                return result
    sessions, reviews = await asyncio.gather(
        rows('review_sessions', 'session_id,completed_at', 'completed_at.asc,session_id.asc', 'completed=eq.true&'),
        rows('review_history', 'event_id,practiced_at', 'practiced_at.asc,event_id.asc'))
    return learning_summary(sessions, reviews)
