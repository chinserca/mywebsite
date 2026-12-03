const historyAge = 120_000;
const cooldown = 1_500;

function recordChat(previous, incoming, pilotId, now) {
  const history = (previous ?? []).filter(message => now - message.sentAt < historyAge);
  if (incoming === undefined || incoming === null) return {history};
  const {id, text} = incoming;
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id) || typeof text !== 'string') {
    return {history, error: 'Invalid message.'};
  }
  if (history.some(message => message.id === id)) return {history, ack: id};
  const clean = text.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim();
  if (!clean || clean.length > 160) return {history, error: 'Use 1–160 characters.'};
  if (history.length && now - history.at(-1).sentAt < cooldown) {
    return {history, error: 'Wait a moment before sending again.'};
  }
  const message = {id, pilotId, text: clean, sentAt: now};
  return {history: [...history.slice(-3), message], ack: id};
}

function messagesFrom(players, now) {
  return players.flatMap(player => player.chat ?? [])
    .filter(message => now - message.sentAt < historyAge)
    .sort((a, b) => a.sentAt - b.sentAt)
    .slice(-40);
}

module.exports = {recordChat, messagesFrom};
