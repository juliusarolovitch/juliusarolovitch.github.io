import type { CollectionEntry } from 'astro:content';

type Note = CollectionEntry<'notes'>;

export const topicOf = (note: Note) => (note.id.includes('/') ? note.id.split('/')[0] : 'general');

export const topicLabel = (topic: string) =>
  topic === 'reinforcement-learning'
    ? 'Robot Learning'
    : topic.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export const byTopic = (a: string, b: string) => {
  const rank = (t: string) => (t === 'miscellaneous' ? 1 : t === 'topic-notes' ? 2 : 0);
  return rank(a) - rank(b) || a.localeCompare(b);
};

export const byOrder = (a: Note, b: Note) => a.data.order - b.data.order || a.data.title.localeCompare(b.data.title);
