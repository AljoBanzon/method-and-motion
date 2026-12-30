(() => {
  const launch = document.querySelector('#mm-launch');
  const chat = document.querySelector('#mm-chat');
  const [minimize, close] = chat.querySelectorAll('.mm-bar button');
  const thread = chat.querySelector('.mm-thread');
  const log = chat.querySelector('[role="log"]');
  const form = chat.querySelector('form');
  const input = form.querySelector('input');
  const send = form.querySelector('button');

  function updateSend() {
    send.disabled = !input.value.trim();
  }

  function clearChat() {
    log.replaceChildren();
    input.value = '';
    updateSend();
    thread.scrollTop = 0;
  }

  // Preview only. Keep the renderer separate from any future transport.
  function appendPreview(text) {
    const bubble = document.createElement('div');
    const label = document.createElement('small');
    label.textContent = 'You · Not sent';
    bubble.textContent = text;
    bubble.append(label);
    log.append(bubble);
    thread.scrollTop = thread.scrollHeight;
  }

  launch.hidden = false;
  launch.addEventListener('click', () => chat.showModal());
  minimize.addEventListener('click', () => chat.close());
  close.addEventListener('click', () => {
    clearChat();
    chat.close();
  });
  // Native Escape dismisses the dialog like minimize.
  chat.querySelectorAll('.mm-options button').forEach(option => {
    option.addEventListener('click', () => appendPreview(option.textContent));
  });
  input.addEventListener('input', updateSend);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    appendPreview(text);
    input.value = '';
    updateSend();
    input.focus();
  });
  window.addEventListener('pagehide', clearChat);
})();
