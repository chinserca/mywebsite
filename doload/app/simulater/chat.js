export function setupChat(pilotId, clearControls, runCommand) {
  const panel = document.getElementById('chatPanel');
  const button = document.getElementById('toggleChat');
  const form = document.getElementById('chatForm');
  const input = document.getElementById('chatText');
  const send = document.getElementById('sendChat');
  const log = document.getElementById('chatLog');
  const status = document.getElementById('chatStatus');
  const seen = new Set();
  const messages = [];
  let pending = null;
  let connected = false;
  let currentRoom;
  let unread = 0;

  function signal(message) {
    status.textContent = message;
    updateSendButton();
  }

  function updateSendButton() {
    send.disabled = pending !== null && !input.value.trimStart().startsWith('/');
  }
  input.addEventListener('input', updateSendButton);

  function setOpen(open) {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open) {
      unread = 0;
      button.textContent = 'Chat';
      (input.disabled ? document.getElementById('closeChat') : input).focus();
    } else if (!button.closest('[hidden]')) button.focus();
  }

  button.onclick = () => setOpen(panel.hidden);
  document.getElementById('closeChat').onclick = () => setOpen(false);
  panel.addEventListener('focusin', clearControls);
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
    }
  });
  form.onsubmit = event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    if(text.startsWith('/')){
      runCommand(text);
      input.value='';
      updateSendButton();
      return;
    }
    if(pending)return;
    if(!connected){signal('Chat is offline. Local flight commands still work.');return;}
    pending = {id: crypto.randomUUID(), text};
    input.value = '';
    signal('Sending…');
  };
  signal('Connecting to multiplayer…');

  function show(message) {
    const line = document.createElement('li');
    const author = document.createElement('strong');
    author.textContent = message.bot ? `Beacon ${message.bot} (AI): `
      : message.pilotId === pilotId ? 'You: ' : 'Pilot ' + message.pilotId.slice(-4).toUpperCase() + ': ';
    line.append(author, document.createTextNode(message.text));
    return line;
  }

  return {
    outgoing: () => pending,
    receive(data, room, sent) {
      if (room !== currentRoom) {
        if (currentRoom !== undefined) {
          seen.clear();
          messages.length = 0;
          log.replaceChildren();
          unread = 0;
          button.textContent = 'Chat';
        }
        currentRoom = room;
      }
      connected = true;
      input.placeholder = data.bots > 0 ? '@AI follow me or /follow beacon 1' : 'Message your map or /follow';
      let changed = false;
      for (const message of data.chat ?? []) {
        if (seen.has(message.id)) continue;
        seen.add(message.id);
        messages.push(message);
        changed = true;
        if (panel.hidden && message.pilotId !== pilotId) unread++;
      }
      if (changed) {
        messages.sort((a, b) => a.sentAt - b.sentAt);
        if (messages.length > 60) messages.splice(0, messages.length - 60);
        if (seen.size > 600) {
          seen.clear();
          for (const message of messages) seen.add(message.id);
        }
        log.replaceChildren(...messages.map(show));
        log.scrollTop = log.scrollHeight;
        button.textContent = unread ? 'Chat (' + unread + ')' : 'Chat';
      }
      if (sent && pending?.id === sent.id) {
        if (data.chatAck === sent.id || data.chatError) {
          pending = null;
          if (data.chatError && !input.value) input.value = sent.text;
          signal(data.chatError ?? '');
          return;
        }
      }
      signal(pending ? 'Sending…' : room === 'normal' ? 'Normal mode chat'
        : data.bots > 0 ? 'Type @AI commands to see what a Beacon pilot can do.' : 'Add an AI pilot to give flight orders.');
    },
    disconnect(message) {
      connected = false;
      signal(message);
    },
    hide() {
      panel.hidden = true;
      button.setAttribute('aria-expanded', 'false');
    }
  };
}
