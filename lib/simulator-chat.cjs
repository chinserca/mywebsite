const historyAge = 120_000;
const cooldown = 1_500;

function recordChat(previous, incoming, pilotId, now) {
  const history = (previous ?? []).filter(message => now - message.sentAt < historyAge);
  if (incoming === undefined || incoming === null) return {history};
  const {id, text} = incoming;
  if (typeof id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) || typeof text !== 'string') {
    return {history, error: 'Invalid message.'};
  }
  if (history.some(message => message.id === id)) return {history, ack: id};
  const clean = text.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim();
  if (!clean || clean.length > 160) return {history, error: 'Use 1–160 characters.'};
  if (history.length && now - history.at(-1).sentAt < cooldown) {
    return {history, error: 'Wait a moment before sending again.'};
  }
  const message = {id, pilotId, text: clean, sentAt: now};
  return {history: [...history.slice(-3), message], ack: id, message};
}

function messagesFrom(players, now) {
  return players.flatMap(player => player.chat ?? [])
    .filter(message => now - message.sentAt < historyAge)
    .sort((a, b) => a.sentAt - b.sentAt)
    .slice(-40);
}

function botReply(message, botCount, humanCount, now) {
  if (!message || !botCount) return;
  const text = message.text.toLowerCase();
  const addressed = /(?:^|\s)@(?:ai|beacon)(?:\s|[,:!?]|$)/.test(text);
  if (!addressed && humanCount > 1) return;

  let reply;
  if (/\b(relay|signal)\b/.test(text)) reply = 'Lock hover inside each signal ring for five seconds to send the relay.';
  else if (/\b(sprint|race)\b/.test(text)) reply = 'Fly through the first sprint gate when you are ready. That starts the clock.';
  else if (/\brescue\b/.test(text)) reply = 'Land inside the marked rescue circle and stay there for three seconds.';
  else if (/\b(cargo|crate|delivery)\b/.test(text)) reply = 'Fly Sapphire or fit a cargo grapple. Right-click a marked crate within 14 m to pick it up.';
  else if (/\b(battery|charge|power)\b/.test(text)) reply = 'Land somewhere clear to recharge. The battery refills while your drone is down.';
  else if (/\b(team|join|teammate)\b/.test(text)) reply = 'Land in the same circle as your teammate and open Teams to join.';
  else if (/\b(hi|hello|hey)\b/.test(text)) reply = 'Beacon here. I am on patrol. Ask me about missions, batteries, or teams.';
  else if (/\b(missions?|help|survey)\b/.test(text)) reply = 'Choose a mission and press Start mission. The HUD shows the heading, distance, and altitude for your next objective.';
  else reply = 'Copy that, pilot. Ask me about a mission, a recharge, or how to join a team.';

  const bot = parseInt(message.id.slice(-2), 16) % botCount + 1;
  return {id: 'bot:' + message.id, pilotId: 'beacon-' + bot, bot, text: reply, sentAt: now + 1};
}

module.exports = {recordChat, messagesFrom, botReply};
