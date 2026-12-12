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

function pilotOrder(text, pilot, pads) {
  const command = text.replace(/^(?:(?:can|could|would|will) you\s+|please\s+)+/, '').replace(/[.!?]+$/, '').trim();
  if (/^(?:follow me|come (?:here|to me)|escort me)(?: please)?$/.test(command)) {
    return {kind: 'follow', text: 'Following you. I’ll stay above and behind your drone.'};
  }
  if (/^(?:hold(?: position)?|wait(?: here)?|hover(?: here)?|stay(?: here)?|stop(?: following me)?)(?: please)?$/.test(command)) {
    return {kind: 'hold', text: 'Holding my position.'};
  }
  if (/^(?:(?:resume |start )?patrol(?:ling)?|return(?: to base)?|go home)(?: please)?$/.test(command)) {
    return {kind: 'patrol', text: 'Returning to my patrol route.'};
  }
  const destination = /^(land|fly|go|move|hover|scout)(?:\s+(?:at|on|over|to))?\s+(?:landing\s+)?pad\s+(\d+)(?: please)?$/.exec(command);
  const land = /^(?:land|touch down)(?: please)?$/.test(command);
  if (!destination && !land) return;
  const pad = destination ? Number(destination[2]) - 1 : pads.reduce((nearest, [x,z], index) => {
    const [px,pz] = pads[nearest];
    return Math.hypot(x-pilot.x,z-pilot.z) < Math.hypot(px-pilot.x,pz-pilot.z) ? index : nearest;
  }, 0);
  if (!pads[pad]) return {text: 'Choose a landing pad from 1 to ' + pads.length + '.'};
  return land || destination[1] === 'land'
    ? {kind: 'land', pad, text: 'Landing at pad ' + (pad + 1) + '.'}
    : {kind: 'scout', pad, text: 'Flying to pad ' + (pad + 1) + ' to scout from above.'};
}

function botReply(message, {botCount, humanCount, pilot, pads, orders, now}) {
  if (!message || !botCount) return;
  const original = message.text.toLowerCase();
  const address = /(?:^|\s)@(?:ai|beacon)(\d+)?(?=[\s,:!?]|$)/.exec(original);
  if (!address && humanCount > 1) return;
  const text = address ? original.replace(address[0], ' ').replace(/^\s*[,!:]?\s*/, '').trim() : original;
  const order = pilotOrder(text, pilot, pads);
  const assigned = Object.entries(orders).find(([number, task]) => Number(number) <= botCount && task.pilotId === pilot.id);
  const available = Array.from({length: botCount}, (_, index) => index + 1).find(number => !orders[number]);
  const requested = address?.[1] ? Number(address[1]) : null;
  const bot = requested ?? (assigned ? Number(assigned[0]) : available ?? 1);

  let reply;
  let task;
  if (bot < 1 || bot > botCount) reply = 'That Beacon isn’t active. Address @AI or choose a pilot from 1 to ' + botCount + '.';
  else if (order) {
    reply = order.text;
    if (order.kind) task = {kind: order.kind, pad: order.pad, pilotId: pilot.id};
  }
  else if (/\b(commands?|orders?|tasks?)\b/.test(text) || /^help[.!?]*$/.test(text)) reply = 'Try @AI follow me, @AI hold position, @AI scout pad 3, @AI land at pad 3, or @AI resume patrol.';
  else if (/\b(relay|signal)\b/.test(text)) reply = 'Lock hover inside each signal ring for five seconds to send the relay.';
  else if (/\b(sprint|race)\b/.test(text)) reply = 'Fly through the first sprint gate when you are ready. That starts the clock.';
  else if (/\brescue\b/.test(text)) reply = 'Land inside the marked rescue circle and stay there for three seconds.';
  else if (/\b(cargo|crate|delivery)\b/.test(text)) reply = 'Fly Sapphire or fit a cargo grapple. Right-click a marked crate within 14 m to pick it up.';
  else if (/\b(battery|charge|power)\b/.test(text)) reply = 'Land somewhere clear to recharge. The battery refills while your drone is down.';
  else if (/\b(team|join|teammate)\b/.test(text)) reply = 'Land in the same circle as your teammate and open Teams to join.';
  else if (/\b(hi|hello|hey)\b/.test(text)) reply = 'Beacon here. Ask me about missions or tell me to follow you.';
  else if (/\b(missions?|help|survey)\b/.test(text)) reply = 'Choose a mission and press Start mission. The HUD shows the heading, distance, and altitude for your next objective.';
  else reply = 'I can follow you, hold position, scout a pad, land, or patrol. Ask for commands or a mission tip.';

  const speaker = bot >= 1 && bot <= botCount ? bot : 1;
  return {message: {id: 'bot:' + message.id, pilotId: 'beacon-' + speaker, bot: speaker, text: reply, sentAt: now + 1}, task};
}

module.exports = {recordChat, messagesFrom, botReply};
