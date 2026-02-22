import asyncio
import json

queue_subscribers = set()


def _to_sse(data, event):
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


def subscribe_queue():
    subscriber = asyncio.Queue(maxsize=20)
    queue_subscribers.add(subscriber)
    return subscriber


def unsubscribe_queue(subscriber):
    queue_subscribers.discard(subscriber)


async def publish_queue_update(data, event="queue_update"):
    payload = _to_sse(data, event=event)
    stale = []
    for subscriber in list(queue_subscribers):
        try:
            subscriber.put_nowait(payload)
        except asyncio.QueueFull:
            stale.append(subscriber)
    for subscriber in stale:
        queue_subscribers.discard(subscriber)
