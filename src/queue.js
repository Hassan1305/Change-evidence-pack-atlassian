// Long-running work goes through a Forge async event queue, because UI resolvers must finish in
// 25 seconds while a sweep over many changes can take minutes. The consumer stores the summary
// in Forge storage so the project page can show it when it lands.
import { Queue } from '@forge/events';
import { kvs } from '@forge/kvs';
import { sweepReminders } from './reminders';

const QUEUE_KEY = 'reminder-sweep';
const queue = new Queue({ key: QUEUE_KEY });

const resultKey = (projectKey) => `last-sweep:${projectKey || 'all'}`;

// Called from the project page button. Returns at once with the time the job was queued.
export async function enqueueSweep({ projectKey }) {
  const queuedAt = new Date().toISOString();
  // Store "queued" first, then push. The consumer can start within moments of the push; if it
  // finished before we wrote "queued", our write would overwrite its result and the page would
  // wait for an answer that had already been replaced.
  await kvs.set(resultKey(projectKey), { status: 'queued', queuedAt });
  await queue.push({ body: { projectKey, queuedAt } });
  return { status: 'queued', queuedAt };
}

// Consumer: runs the sweep (reminders plus Teamwork Graph sync) and records the summary.
export async function sweepConsumer(event) {
  const { projectKey, queuedAt } = event.body || {};
  try {
    const summary = await sweepReminders({ projectKey });
    await kvs.set(resultKey(projectKey), { status: 'done', queuedAt, finishedAt: new Date().toISOString(), summary });
  } catch (e) {
    await kvs.set(resultKey(projectKey), { status: 'failed', queuedAt, finishedAt: new Date().toISOString(), error: e.message });
    throw e;
  }
}

export async function getLastSweep({ projectKey }) {
  return (await kvs.get(resultKey(projectKey))) || null;
}
